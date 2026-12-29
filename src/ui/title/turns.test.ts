import { describe, expect, it } from 'vitest';
import { HAND_SIZE } from './stage';
import { AUTO, TAP, Turns } from './turns';

const FRAME = 16;
const hand = (name: string) => Array.from({ length: HAND_SIZE }, (_, i) => `${name}${i}`);

/** 14 枚を 1 コマずつ動かし、牌ごとの回転と、表に出ている絵を追う */
class Row {
  readonly turns = new Turns<string>();
  now = 0;
  turned = Array.from({ length: HAND_SIZE }, () => 0);
  shown = hand('前');
  /** 牌ごとに、表に出た絵の順 */
  history = this.shown.map((f) => [f]);

  frame(): void {
    this.now += FRAME;
    this.turned = this.turns.step(this.now, (i, face) => {
      if (this.shown[i] !== face) this.history[i]!.push(face);
      this.shown[i] = face;
    });
  }
  run(ms: number): void {
    for (const end = this.now + ms; this.now < end;) this.frame();
  }
}

describe('役満を替える牌の回転', () => {
  it('手前から替えると、手前の牌から順に回り始める', () => {
    const row = new Row();
    row.turns.start(hand('次'), 0, AUTO, row.now);
    row.run(500);
    for (let i = 1; i < HAND_SIZE; i++) expect(row.turned[i]).toBeLessThanOrEqual(row.turned[i - 1]!);
    expect(row.turned[0]).toBeGreaterThan(0);
    expect(row.turned[HAND_SIZE - 1]).toBe(0);
  });

  it('押した牌から両側へ同じように広がる', () => {
    const row = new Row();
    row.turns.start(hand('次'), 5, TAP, row.now);
    row.run(300);
    expect(row.turned[5]).toBeGreaterThan(row.turned[4]!);
    expect(row.turned[4]).toBeGreaterThan(row.turned[3]!);
    expect(row.turned[6]).toBe(row.turned[4]);
  });

  it('表の絵は、牌が裏を向くまで替わらない', () => {
    const row = new Row();
    row.turns.start(hand('次'), 0, TAP, row.now);
    while (row.now < row.turns.end) {
      row.frame();
      row.shown.forEach((face, i) => {
        if (row.turned[i]! > 0) expect(face).toBe(`${row.turned[i]! < 0.5 ? '前' : '次'}${i}`);
      });
    }
  });

  it('end の時刻に全部が回り終え、新しい役満で止まる', () => {
    const row = new Row();
    row.turns.start(hand('次'), 3, TAP, row.now);
    row.run(row.turns.end - 2 * FRAME);
    expect(Math.max(...row.turned)).toBeGreaterThan(0);
    row.run(3 * FRAME);
    expect(row.turned.every((t) => t === 0)).toBe(true);
    expect(row.shown).toEqual(hand('次'));
  });

  it('回っている途中でもう一度替えても、牌の向きは飛ばない', () => {
    const row = new Row();
    row.turns.start(hand('一'), 2, TAP, row.now);
    row.run(320);
    row.turns.start(hand('二'), 9, TAP, row.now);
    while (row.now < row.turns.end) {
      const before = row.turned;
      row.frame();
      row.turned.forEach((t, i) => {
        // 1 回転したところで 1 から 0 に戻るのは、同じ向き
        const step = (t - before[i]! + 1) % 1;
        expect(step).toBeLessThan(0.08);
      });
    }
    expect(row.shown).toEqual(hand('二'));
  });

  it('続けて替えると、まだ回っていない牌は途中の役満を飛ばす', () => {
    const row = new Row();
    row.turns.start(hand('一'), 0, TAP, row.now);
    row.run(100);
    row.turns.start(hand('二'), 0, TAP, row.now);
    row.run(100);
    row.turns.start(hand('三'), 0, TAP, row.now);
    row.run(row.turns.end);
    expect(row.shown).toEqual(hand('三'));
    // 手前の牌は「一」に回り始めていたので 2 回転、いちばん奥の牌は 1 回転
    expect(row.history[0]).toEqual(['前0', '一0', '三0']);
    expect(row.history[HAND_SIZE - 1]).toEqual([`前${HAND_SIZE - 1}`, `三${HAND_SIZE - 1}`]);
  });

  it('これから出す絵を挙げられる（使い終わった絵だけを捨てるため）', () => {
    const row = new Row();
    expect([...row.turns.pending()]).toEqual([]);
    row.turns.start(hand('次'), 0, TAP, row.now);
    expect(new Set(row.turns.pending())).toEqual(new Set(hand('次')));
    row.run(row.turns.end + FRAME);
    expect([...row.turns.pending()]).toEqual([]);
  });
});
