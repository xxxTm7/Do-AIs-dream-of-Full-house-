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
});
