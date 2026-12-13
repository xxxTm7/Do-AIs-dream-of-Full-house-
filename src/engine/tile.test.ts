import { describe, expect, it } from 'vitest';
import {
  countsOfKinds,
  formatKinds,
  formatTiles,
  isRed,
  isYaochu,
  kindOf,
  parseKinds,
  parseTiles,
  asKind,
  type TileId,
} from './tile';

describe('tile', () => {
  it('種類番号と表記を相互変換できる', () => {
    expect(parseKinds('19m19p19s1234567z')).toEqual([0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33]);
    expect(formatKinds(parseKinds('321m11z'))).toBe('123m11z');
    expect(parseKinds('0p')).toEqual([13]);
  });

  it('不正な表記は拒否する', () => {
    expect(() => parseKinds('8z')).toThrow();
    expect(() => parseKinds('123')).toThrow();
    expect(() => parseTiles('11111m')).toThrow();
  });

  it('parseTiles は赤5を copy 0、通常の5を copy 1 以降に割り当てる', () => {
    const ids = parseTiles('055m');
    expect(ids.map(kindOf)).toEqual([4, 4, 4]);
    const red = { m: 1, p: 1, s: 1 };
    expect(ids.map((id) => isRed(id, red))).toEqual([true, false, false]);
    expect(formatTiles(ids)).toBe('555m');
  });

  it('赤ドラの枚数はルールで変えられる', () => {
    const fives = [0, 1, 2, 3].map((c) => (13 * 4 + c) as TileId);
    expect(fives.filter((id) => isRed(id, { m: 1, p: 2, s: 1 }))).toHaveLength(2);
    expect(fives.filter((id) => isRed(id, { m: 1, p: 0, s: 1 }))).toHaveLength(0);
  });

  it('幺九牌の判定', () => {
    expect(parseKinds('19m19p19s1234567z').every(isYaochu)).toBe(true);
    expect(parseKinds('2345678m').some(isYaochu)).toBe(false);
    expect(isYaochu(asKind(27))).toBe(true);
  });

  it('countsOfKinds は長さ34', () => {
    const c = countsOfKinds(parseKinds('111m'));
    expect(c).toHaveLength(34);
    expect(c[0]).toBe(3);
  });
});
