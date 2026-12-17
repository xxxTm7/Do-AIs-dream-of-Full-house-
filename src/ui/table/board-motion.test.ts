import { describe, expect, it } from 'vitest';
import { computeMotions, easeOut, roundKey, sameRound, type MotionTiming } from './board-motion';
import type { TileSpec } from './gl/collect';
import { screenToLogical } from './hand-origins';

const T: MotionTiming = { move: 300, draw: 200, stagger: 20, blur: true };

function tile(over: Partial<TileSpec>): TileSpec {
  return {
    x: 0,
    y: 0,
    w: 21,
    rot: 0,
    face: 'back',
    down: false,
    upper: false,
    standing: false,
    dim: false,
    dora: false,
    last: false,
    key: null,
    seat: 0,
    zone: 'hand',
    drawn: false,
    dead: false,
    ...over,
  };
}

/** 相手（席 1）の立てた手牌 13 枚＋ツモ牌 */
function aiHand(count = 13, drawn = true): TileSpec[] {
  const out = Array.from({ length: count }, (_, i) =>
    tile({ key: `h1:${i}`, seat: 1, standing: true, x: 670, y: 150 + i * 22 }),
  );
  if (drawn) out.push(tile({ key: 'd1', seat: 1, standing: true, x: 670, y: 450, drawn: true }));
  return out;
}

describe('牌の動きを前後の盤面から決める', () => {
  it('自分の打牌は、手牌（HTML）の同じ牌の位置から河へ', () => {
    const river = tile({ key: 't40', seat: 0, zone: 'river', x: 270, y: 500, w: 33, face: 'man5' });
    const from = tile({ key: 't40', seat: 0, zone: 'hand', x: 300, y: 820, w: 30, face: 'man5' });
    const m = computeMotions([tile({ key: 'x' })], [river], 0, new Map([[40, from]]), T);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ key: 't40', kind: 'discard', duration: 300, blur: true });
    expect(m[0]!.from).toBe(from);
  });

  it('相手のツモ切りはツモ牌の位置から、手出しは手牌のどこかから', () => {
    const prev = aiHand();
    const next = [
      ...aiHand(13, false),
      tile({ key: 't7', seat: 1, zone: 'river', x: 500, y: 300, dim: true, face: 'pin1' }),
    ];
    const m = computeMotions(prev, next, 0, new Map(), T);
    expect(m.find((x) => x.key === 't7')!.from.key).toBe('d1');

    const next2 = [
      ...aiHand(13, false),
      tile({ key: 't8', seat: 1, zone: 'river', x: 500, y: 300, face: 'pin2' }),
    ];
    const m2 = computeMotions(prev, next2, 0, new Map(), T, () => 0.5);
    expect(m2.find((x) => x.key === 't8')!.from.key).toMatch(/^h1:/);
  });

  it('ポン: 鳴いた牌は河から、残りは相手の手牌の無くなった位置から', () => {
    const called = tile({ key: 't20', seat: 2, zone: 'river', x: 300, y: 200, face: 'sou3' });
    const prev = [...aiHand(13, false), called];
    const next = [
      ...aiHand(11, false),
      tile({ key: 't20', seat: 1, zone: 'meld', x: 650, y: 600, rot: 0, face: 'sou3' }),
      tile({ key: 't21', seat: 1, zone: 'meld', x: 650, y: 630, face: 'sou3' }),
      tile({ key: 't22', seat: 1, zone: 'meld', x: 650, y: 660, face: 'sou3' }),
    ];
    const m = computeMotions(prev, next, 0, new Map(), T);
    expect(m.map((x) => x.key).sort()).toEqual(['t20', 't21', 't22']);
    expect(m.find((x) => x.key === 't20')!.from).toBe(called);
    expect(new Set(m.filter((x) => x.key !== 't20').map((x) => x.from.key))).toEqual(
      new Set(['h1:11', 'h1:12']),
    );
    expect(m.every((x) => x.kind === 'call')).toBe(true);
  });

  it('倒牌: 立てていた手牌を同じ並びの位置から倒し、1 枚ずつずらす', () => {
    const prev = aiHand();
    const next = [
      ...Array.from({ length: 13 }, (_, i) =>
        tile({ key: `t${100 + i}`, seat: 1, zone: 'hand', x: 670, y: 150 + i * 22, face: 'man1' }),
      ),
      tile({ key: 't200', seat: 1, zone: 'hand', x: 670, y: 450, face: 'man2', drawn: true }),
    ];
    const m = computeMotions(prev, next, 0, new Map(), T);
    expect(m).toHaveLength(14);
    expect(m.every((x) => x.kind === 'reveal' && x.from.standing)).toBe(true);
    expect(m[0]!.from.key).toBe('h1:0');
    expect(m[12]!.from.key).toBe('h1:12');
    expect(m[13]!.from.key).toBe('d1');
    expect(m[1]!.delay - m[0]!.delay).toBe(20);
  });

  it('相手のツモは 0.2 秒で、ぼかさない', () => {
    const m = computeMotions(aiHand(13, false), aiHand(), 0, new Map(), T);
    expect(m).toEqual([expect.objectContaining({ key: 'd1', kind: 'draw', duration: 200, blur: false })]);
  });

  it('動きなしの設定、最初の盤面、動いていない牌では何も動かさない', () => {
    const a = aiHand();
    expect(computeMotions(a, a, 0, new Map(), T)).toEqual([]);
    expect(computeMotions([], a, 0, new Map(), T)).toEqual([]);
    expect(computeMotions(aiHand(13, false), a, 0, new Map(), { ...T, move: 0 })).toEqual([]);
  });

  it('壁牌は動かさない', () => {
    const w = tile({ key: 't3', zone: 'wall', face: 'man3' });
    expect(computeMotions([tile({ key: 'x' })], [w], 0, new Map(), T)).toEqual([]);
  });
});

describe('画面の点を卓の座標に直す', () => {
  it('平面: 卓の左上が 0、一辺が 720', () => {
    const g = { left: 100, top: 50, size: 360, tilt: null };
    expect(screenToLogical(100, 50, g)).toMatchObject({ x: 0, y: 0, k: 1 });
    expect(screenToLogical(280, 230, g)).toMatchObject({ x: 360, y: 360 });
  });
  it('立体: 中心はそのまま、手前は大きく見える分だけ縮めて戻す', () => {
    const g = { left: 0, top: 0, size: 720, tilt: { deg: 34, perspective: 720 * 2.4 } };
    const c = screenToLogical(360, 360, g);
    expect(c.x).toBeCloseTo(360);
    expect(c.y).toBeCloseTo(360);
    // 卓の手前の辺（論理 y=720）が画面に映る位置から戻すと 720 になる
    const t = (34 * Math.PI) / 180;
    const p = 720 * 2.4;
    const k = p / (p - 360 * Math.sin(t));
    const near = screenToLogical(360 + 100 * k, 360 + 360 * Math.cos(t) * k, g);
    expect(near.y).toBeCloseTo(720);
    expect(near.x).toBeCloseTo(460);
    expect(near.k).toBeCloseTo(k);
  });
});

describe('動きの曲線', () => {
  it('0 で始まり 1 で終わり、範囲の外は止める', () => {
    expect(easeOut(0)).toBe(0);
    expect(easeOut(1)).toBe(1);
    expect(easeOut(-1)).toBe(0);
    expect(easeOut(2)).toBe(1);
    expect(easeOut(0.5)).toBeGreaterThan(0.5);
  });
});

describe('相手の伏せた手牌', () => {
  it('ツモ牌が無くなって並びが少しずれても動かさない', () => {
    const prev = aiHand();
    const next = aiHand(13, false).map((t) => ({ ...t, x: t.x + 2 }));
    expect(computeMotions(prev, next, 0, new Map(), T)).toEqual([]);
  });
});

describe('王牌', () => {
  const deadTile = (over: Partial<TileSpec>) =>
    tile({ zone: 'wall', dead: true, down: true, seat: 2, ...over });

  it('新ドラ: 伏せていた上段が表になったらめくる', () => {
    const prev = [deadTile({ key: 'w40t', x: 300, y: 40 })];
    const next = [deadTile({ key: 'w40t', x: 300, y: 40, down: false, face: 'sou7' })];
    expect(computeMotions(prev, next, 0, new Map(), T)).toEqual([
      expect.objectContaining({ key: 'w40t', kind: 'flip', duration: 300 }),
    ]);
  });

  it('相手の嶺上牌のツモは、王牌から無くなった牌の位置から手元へ', () => {
    const rinshan = deadTile({ key: 'w38t', x: 250, y: 40 });
    const prev = [...aiHand(13, false), rinshan, deadTile({ key: 'w38b', x: 250, y: 40 })];
    const next = [...aiHand(13, true), deadTile({ key: 'w38b', x: 250, y: 40 })];
    const m = computeMotions(prev, next, 0, new Map(), T);
    expect(m).toEqual([expect.objectContaining({ key: 'd1', kind: 'rinshan', blur: true })]);
    expect(m[0]!.from).toBe(rinshan);
  });

  it('自分が取った嶺上牌は、卓の上で持ち上げて消す', () => {
    const rinshan = deadTile({ key: 'w38t', x: 250, y: 40 });
    const m = computeMotions([rinshan], [], 0, new Map(), T);
    expect(m).toEqual([expect.objectContaining({ key: 'w38t', kind: 'exit' })]);
  });

  it('局が変わったときは動かさない（山の位置が変わる）', () => {
    const prev = [deadTile({ key: 'w40t' })];
    const next = [deadTile({ key: 'w40t', down: false, face: 'man1' })];
    expect(computeMotions(prev, next, 0, new Map(), T, Math.random, false)).toEqual([]);
  });
});

describe('roundKey / sameRound', () => {
  const view = (kind: string, honba: number) => ({
    extension: false,
    table: { roundWind: 0, roundNumber: 3, honba },
    pending: { kind },
  });
  it('局の途中から終わり（場はもう次の局）へは同じ局として動かす', () => {
    expect(sameRound(roundKey(view('turn', 0)), roundKey(view('roundEnd', 1)))).toBe(true);
  });
  it('局の終わりから次の局へは動かさない', () => {
    expect(sameRound(roundKey(view('roundEnd', 1)), roundKey(view('turn', 1)))).toBe(false);
    expect(sameRound(roundKey(view('yame', 1)), roundKey(view('roundEnd', 1)))).toBe(true);
  });
  it('局が変わったら動かさない', () => {
    expect(sameRound(roundKey(view('turn', 0)), roundKey(view('turn', 1)))).toBe(false);
    expect(sameRound('', roundKey(view('roundEnd', 0)))).toBe(false);
  });
});
