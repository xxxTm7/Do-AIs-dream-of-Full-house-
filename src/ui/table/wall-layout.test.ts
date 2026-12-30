import { describe, expect, it } from 'vitest';
import { newGame } from '../../engine/game';
import { apply } from '../../engine/reducer';
import { toPlayerView } from '../../engine/view';
import { STANDARD_3P, STANDARD_4P } from '../../rules/presets';
import { deadWallStacks, wallLayout } from './wall-layout';

const count = (sides: ReturnType<typeof wallLayout>) =>
  sides.flat().reduce((a, s) => a + (s.top ? 1 : 0) + (s.bottom ? 1 : 0), 0);

describe('牌山の表示', () => {
  it.each([
    ['四麻', STANDARD_4P, 17],
    ['三麻', STANDARD_3P, 18],
  ])('%s: 配牌後の残り枚数と王牌・ドラ表示牌が合う', (_, rules, perSide) => {
    const s = apply(newGame(rules, 'wall'), { by: 'system', act: { type: 'startRound' } }).state;
    const v = toPlayerView(s, 0);
    const sides = wallLayout(v);
    expect(sides).toHaveLength(rules.players);
    expect(sides[0]).toHaveLength(perSide);
    const deadTiles = rules.rinshanCount + 10;
    expect(count(sides)).toBe(v.round!.wallRemaining + deadTiles);
    expect(sides.flat().filter((x) => x.dead)).toHaveLength(deadTiles / 2);
    expect(
      sides
        .flat()
        .filter((x) => x.indicator !== null)
        .map((x) => x.indicator),
    ).toEqual(v.round!.doraIndicators);
  });

  it.each([
    ['四麻', STANDARD_4P],
    ['三麻', STANDARD_3P],
  ])('%s: 王牌は嶺上牌の幢から順に並び、ドラ表示牌はその次', (_, rules) => {
    const s = apply(newGame(rules, 'wall'), { by: 'system', act: { type: 'startRound' } }).state;
    const v = toPlayerView(s, 0);
    const dead = deadWallStacks(v);
    expect(dead).toHaveLength((rules.rinshanCount + 10) / 2);
    expect(dead.every((x) => x.dead && x.top && x.bottom)).toBe(true);
    const first = rules.rinshanCount / 2;
    expect(dead.findIndex((x) => x.indicator !== null)).toBe(first);
    expect(dead[first]!.indicator).toBe(v.round!.doraIndicators[0]);
  });

  it('嶺上牌を取ると王牌の端の幢から上段・下段の順に減り、山の最後の牌は卓に残る', () => {
    const s = apply(newGame(STANDARD_4P, 'wall'), { by: 'system', act: { type: 'startRound' } }).state;
    const v = toPlayerView(s, 0);
    const before = count(wallLayout(v));
    // 槓 1 回: 嶺上牌を 1 枚取り、海底が王牌に回る（山の残りは 1 枚減る）
    const r = v.round!;
    const kan = { ...v, round: { ...r, kanCount: 1, wallRemaining: r.wallRemaining - 1 } };
    const dead = deadWallStacks(kan);
    expect(dead[0]).toMatchObject({ top: false, bottom: true });
    expect(dead.slice(1).every((x) => x.top && x.bottom)).toBe(true);
    expect(count(wallLayout(kan))).toBe(before - 1);
    const kan2 = { ...v, round: { ...r, kanCount: 2, wallRemaining: r.wallRemaining - 2 } };
    expect(deadWallStacks(kan2)[0]).toMatchObject({ top: false, bottom: false });
  });

  it.each([
    ['四麻', STANDARD_4P],
    ['三麻', STANDARD_3P],
  ])('%s: 嶺上牌の幢は切れ目（配牌を取り始めた側）に接し、反対の端は山の最後に接する', (_, rules) => {
    const s = apply(newGame(rules, 'wall'), { by: 'system', act: { type: 'startRound' } }).state;
    const v = toPlayerView(s, 0);
    const byRing = new Map(wallLayout(v).flat().map((x) => [x.ring, x]));
    const ringSize = byRing.size;
    const dead = deadWallStacks(v);
    const next = (ring: number, d: number) => byRing.get((((ring + d) % ringSize) + ringSize) % ringSize)!;
    // 切れ目の先は配牌で取られて空、王牌の反対の端の隣は山の最後（まだ残っている）
    expect(next(dead[0]!.ring, 1)).toMatchObject({ top: false, bottom: false, dead: false });
    expect(next(dead.at(-1)!.ring, -1)).toMatchObject({ top: true, bottom: true, dead: false });
    // 王牌は輪の上で切れ目から逆向きに続く
    dead.forEach((x, j) => expect(x.ring).toBe(next(dead[0]!.ring, -j).ring));
  });

  it('幢ごとに輪の通し番号が付き、重ならない', () => {
    const s = apply(newGame(STANDARD_4P, 'wall'), { by: 'system', act: { type: 'startRound' } }).state;
    const rings = wallLayout(toPlayerView(s, 0))
      .flat()
      .map((x) => x.ring);
    expect(new Set(rings).size).toBe(68);
  });
});
