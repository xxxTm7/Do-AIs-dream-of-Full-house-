import { describe, expect, it } from 'vitest';
import { tiltFit, tiltShape } from './tilt';

describe('立体の卓の大きさ', () => {
  it('手前の辺は奥の辺より広く、傾けると低く見える', () => {
    const s = tiltShape();
    expect(s.nearWidth).toBeGreaterThan(1);
    expect(s.farWidth).toBeLessThan(s.nearWidth);
    expect(s.height).toBeLessThan(s.nearWidth);
  });
  it('傾けない卓は手前と奥が同じ幅', () => {
    const s = tiltShape(0, 2.4, 0);
    expect(s.nearWidth).toBeCloseTo(1);
    expect(s.farWidth).toBeCloseTo(1);
  });
  it('縁の分だけ広く見える', () => {
    expect(tiltShape(0, 2.4, 0.05).nearWidth).toBeCloseTo(1.1);
  });
  it('幅と高さの両方に収まる', () => {
    const s = tiltShape();
    for (const [w, h] of [
      [1400, 700],
      [380, 600],
      [830, 300],
    ] as const) {
      const size = tiltFit(w, h, s);
      expect(size * s.nearWidth).toBeLessThanOrEqual(w + 1e-9);
      expect(size * s.height).toBeLessThanOrEqual(h + 1e-9);
    }
  });
});
