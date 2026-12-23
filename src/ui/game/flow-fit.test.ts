import { describe, expect, it } from 'vitest';
import { flowFit } from './flow-fit';

describe('flowFit', () => {
  const areas: [string, number, number][] = [
    ['PC', 1296, 700],
    ['スマホ横', 780, 300],
    ['スマホ縦', 354, 560],
    ['背の低いスマホ縦', 339, 420],
    ['4K', 1536, 1900],
  ];

  it.each(areas)('%s: 場所からはみ出さず、左右・上下の席の箱が重ならない', (_, w, h) => {
    const f = flowFit(w, h);
    expect(f.w * f.unit).toBeLessThanOrEqual(w + 1e-6);
    expect(f.h * f.unit).toBeLessThanOrEqual(h + 1e-6);
    // 左右の箱の間に矢印と金額の札が入る
    expect(f.w - 4 * f.nodeW).toBeGreaterThanOrEqual(80);
    expect(f.h - 4 * f.nodeH).toBeGreaterThanOrEqual(80);
    // 隅に置く供託の札と、上下の席の箱の間に短い矢印が入る
    expect(f.w / 2 - f.nodeW - 2 * f.potW).toBeGreaterThanOrEqual(24);
  });

  it('縦長では高さ、横長では幅を余らせずに伸ばす', () => {
    const tall = flowFit(354, 500);
    expect(tall.h).toBeGreaterThan(tall.w);
    const wide = flowFit(1200, 640);
    expect(wide.w * wide.unit).toBeCloseTo(1200);
    expect(wide.h * wide.unit).toBeCloseTo(640);
  });
});
