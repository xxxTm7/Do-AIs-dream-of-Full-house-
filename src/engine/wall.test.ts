import { describe, expect, it } from 'vitest';
import { STANDARD_4P } from '../rules/presets';
import { buildTileSet, createWall, deadWallSize } from './wall';

const all = (w: ReturnType<typeof createWall>) => [
  ...w.live,
  ...w.dead.rinshan,
  ...w.dead.indicators,
  ...w.dead.uraIndicators,
];

describe('wall', () => {
  it('四麻は136枚、王牌14枚', () => {
    const w = createWall('abc', STANDARD_4P);
    expect(new Set(all(w)).size).toBe(136);
    expect(deadWallSize(STANDARD_4P)).toBe(14);
    expect(w.live).toHaveLength(122);
    expect(w.dead.rinshan).toHaveLength(4);
    expect(w.dead.indicators).toHaveLength(5);
    expect(w.dead.uraIndicators).toHaveLength(5);
  });

  it('三麻の牌セットは2萬〜8萬を除いた108枚', () => {
    const set = buildTileSet({ players: 3 });
    expect(set).toHaveLength(108);
    expect(set.some((id) => id >> 2 >= 1 && id >> 2 <= 7)).toBe(false);
  });

  it('同じシードなら同じ山、違うシードなら違う山', () => {
    expect(createWall('s1', STANDARD_4P)).toEqual(createWall('s1', STANDARD_4P));
    expect(createWall('s1', STANDARD_4P).live).not.toEqual(createWall('s2', STANDARD_4P).live);
  });
});
