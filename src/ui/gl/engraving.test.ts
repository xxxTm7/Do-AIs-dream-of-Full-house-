import { describe, expect, it } from 'vitest';
import { deepen, engravedPixels } from './engraving';

const IVORY = [241, 235, 223] as const;

describe('彫った牌の表の絵', () => {
  it('絵柄のない所は象牙色で高さが 255、絵柄のある所は絵の具の色で高さが 0', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 0, 20, 30, 110, 255]);
    expect([...engravedPixels(data, 2, 1, IVORY)]).toEqual([...IVORY, 255, 20, 30, 110, 0]);
  });

  it('下の行から並べる', () => {
    const data = new Uint8ClampedArray([20, 30, 110, 255, 0, 0, 0, 0]);
    expect([...engravedPixels(data, 1, 2, IVORY)]).toEqual([...IVORY, 255, 20, 30, 110, 0]);
  });

  it('赤と緑だけを深くし、黒と青は変えない', () => {
    const [r, g, b] = deepen(210, 60, 60);
    expect([r > 190, g < 30, b < 30]).toEqual([true, true, true]);
    expect(deepen(30, 120, 40)[0]).toBeLessThan(20);
    expect(deepen(20, 20, 24)).toEqual([20, 20, 24]);
    expect(deepen(30, 40, 150)).toEqual([30, 40, 150]);
  });
});
