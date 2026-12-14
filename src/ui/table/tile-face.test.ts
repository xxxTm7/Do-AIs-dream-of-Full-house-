import { describe, expect, it } from 'vitest';
import { asKind, NUM_KINDS } from '../../engine/tile';
import { tileImageName, tileLabel } from './tile-face';
import { TILE_IMAGE_NAMES, tileImageUrl } from './tile-images';

describe('牌の画像', () => {
  it('34 種と赤五 3 種と裏面の画像がそろっている', () => {
    const names = new Set<string>(['back']);
    for (let k = 0; k < NUM_KINDS; k++) names.add(tileImageName(asKind(k)));
    for (const k of [4, 13, 22]) names.add(tileImageName(asKind(k), true));
    expect(names.size).toBe(38);
    expect(new Set(TILE_IMAGE_NAMES)).toEqual(names);
    for (const n of names) expect(tileImageUrl(n)).toBeTruthy();
  });

  it('種類から画像名を決める', () => {
    expect(tileImageName(asKind(0))).toBe('man1');
    expect(tileImageName(asKind(13), true)).toBe('pin5-dora');
    expect(tileImageName(asKind(22))).toBe('sou5');
    expect(tileImageName(asKind(26))).toBe('sou9');
    expect(tileImageName(asKind(29))).toBe('shaa');
    expect(tileImageName(asKind(33))).toBe('chun');
    // 赤は五だけ
    expect(tileImageName(asKind(3), true)).toBe('man4');
    expect(tileImageName(asKind(27), true)).toBe('ton');
  });

  it('読み上げ用の名前', () => {
    expect(tileLabel(asKind(4), true)).toBe('赤五萬');
    expect(tileLabel(asKind(31))).toBe('白');
  });
});
