import { describe, expect, it } from 'vitest';
import { riichiSticks, rotateAboutCenter, seatPos, SLOT_OFFSET, slotAt, stickLayout } from './collect';

describe('席のレイヤーの座標を卓の座標に回す', () => {
  it('回さなければそのまま', () => {
    expect(rotateAboutCenter(100, 600, 0)).toEqual({ x: 100, y: 600 });
  });
  it('下の席の手前（中央の下）は、-90° で右へ、180° で上へ、90° で左へ', () => {
    const near = { x: 360, y: 700 };
    const r1 = rotateAboutCenter(near.x, near.y, -90);
    expect(r1.x).toBeCloseTo(700);
    expect(r1.y).toBeCloseTo(360);
    const r2 = rotateAboutCenter(near.x, near.y, 180);
    expect(r2.x).toBeCloseTo(360);
    expect(r2.y).toBeCloseTo(20);
    const r3 = rotateAboutCenter(near.x, near.y, 90);
    expect(r3.x).toBeCloseTo(20);
    expect(r3.y).toBeCloseTo(360);
  });
});

describe('点棒の置き場所', () => {
  it('親が自分（下）なら、卓の右下寄りに千点棒、その手前に百点棒', () => {
    const s = stickLayout(1, 2, 0);
    expect(s.map((x) => x.kind)).toEqual(['k1000', 'k100', 'k100']);
    for (const x of s) {
      expect(x.x).toBeGreaterThan(500);
      expect(x.y).toBeGreaterThan(480);
      expect(x.y).toBeLessThan(632);
    }
    expect(s[1]!.y).toBeGreaterThan(s[0]!.y);
  });
  it('5 本目からは上に積む', () => {
    const s = stickLayout(0, 6, 0);
    expect(s.map((x) => x.level)).toEqual([0, 0, 0, 0, 1, 1]);
    expect(s[4]!.y).toBeCloseTo(s[0]!.y);
  });
  it('親が対面なら、卓の左上寄り（対面から見て手前右）', () => {
    const s = stickLayout(1, 0, 2);
    expect(s[0]!.x).toBeLessThan(220);
    expect(s[0]!.y).toBeLessThan(240);
  });
  it('三麻は上の席を空ける', () => {
    expect(seatPos(2, 0, 3)).toBe(3);
    expect(seatPos(1, 0, 3)).toBe(1);
    expect(seatPos(3, 1, 4)).toBe(2);
  });
});

describe('リー棒置き場', () => {
  it('自分の置き場は中央の下側、対面は上側', () => {
    expect(slotAt(0).y).toBeCloseTo(360 + SLOT_OFFSET);
    expect(slotAt(2).y).toBeCloseTo(360 - SLOT_OFFSET);
    expect(slotAt(1).x).toBeCloseTo(360 + SLOT_OFFSET);
    expect(slotAt(3).x).toBeCloseTo(360 - SLOT_OFFSET);
  });
  it('供託の本数までしか置かない', () => {
    expect(riichiSticks([0, 2], 1).length).toBe(1);
    expect(riichiSticks([0, 2], 3).length).toBe(2);
    expect(riichiSticks([1], 0)).toEqual([]);
  });
});
