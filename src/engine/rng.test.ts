import { describe, expect, it } from 'vitest';
import { createRng, randomSeed } from './rng';

describe('rng', () => {
  it('同じシードなら同じ列', () => {
    const a = createRng('seed-1');
    const b = createRng('seed-1');
    const xs = Array.from({ length: 100 }, () => a.nextU32());
    const ys = Array.from({ length: 100 }, () => b.nextU32());
    expect(xs).toEqual(ys);
  });

  it('違うシードなら違う列', () => {
    const a = createRng('seed-1');
    const b = createRng('seed-2');
    expect(Array.from({ length: 8 }, () => a.nextU32())).not.toEqual(
      Array.from({ length: 8 }, () => b.nextU32()),
    );
  });

  it('nextInt は範囲内で、各値がほぼ均等に出る', () => {
    const r = createRng('uniform');
    const hist = new Array<number>(6).fill(0);
    for (let i = 0; i < 60000; i++) {
      const x = r.nextInt(6);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(6);
      hist[x]!++;
    }
    for (const h of hist) expect(Math.abs(h - 10000)).toBeLessThan(500);
  });

  it('nextInt は不正な範囲を拒否する', () => {
    const r = createRng('x');
    expect(() => r.nextInt(0)).toThrow(RangeError);
    expect(() => r.nextInt(1.5)).toThrow(RangeError);
  });

  it('shuffle は元配列を変えず、要素の集合を保つ', () => {
    const src = Array.from({ length: 50 }, (_, i) => i);
    const out = createRng('s').shuffle(src);
    expect(src).toEqual(Array.from({ length: 50 }, (_, i) => i));
    expect([...out].sort((a, b) => a - b)).toEqual(src);
    expect(out).not.toEqual(src);
  });

  it('randomSeed は毎回異なる32桁の16進文字列', () => {
    const a = randomSeed();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(randomSeed()).not.toBe(a);
  });
});
