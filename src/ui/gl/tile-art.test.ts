import { describe, expect, it } from 'vitest';
import { liftSymbol } from './tile-art';

const GROUND = [245, 240, 235];
const lift = (...px: number[]) => {
  const d = new Uint8ClampedArray(px);
  liftSymbol(d);
  return [...d];
};

describe('牌の画像から絵柄を取り出す', () => {
  it('地と淡い光沢は透明に、絵の具は元の色のまま不透明にする', () => {
    expect(lift(245, 240, 235, 255)[3]).toBe(0);
    expect(lift(255, 255, 255, 255)[3]).toBe(0);
    expect(lift(222, 216, 208, 255)[3]).toBe(0);
    expect(lift(200, 30, 40, 255)).toEqual([200, 30, 40, 255]);
    expect(lift(10, 20, 90, 255)).toEqual([10, 20, 90, 255]);
  });

  it('輪郭のぼけた画素は、地に重ねると元の色に戻る', () => {
    const before = [150, 140, 145];
    const [r, g, b, a] = lift(...before, 255) as [number, number, number, number];
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(255);
    [r, g, b].forEach((v, k) => {
      const back = (v * a + GROUND[k]! * (255 - a)) / 255;
      expect(Math.abs(back - before[k]!)).toBeLessThanOrEqual(2);
    });
  });
});
