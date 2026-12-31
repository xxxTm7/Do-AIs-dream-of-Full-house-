import { describe, expect, it } from 'vitest';
import { loadingProgress, openTiles, type LoadingSteps } from './loading-progress';

const at = (s: Partial<LoadingSteps>) =>
  loadingProgress({ model: 0, engine: false, sent: 0, events: 0, done: false, ...s });

describe('対局を始める前の進み具合', () => {
  it('新しい対局: モデルが届き終えると 13 枚、始められるようになると 14 枚めくれる', () => {
    expect(openTiles(at({ model: 0 }))).toBe(0);
    expect(openTiles(at({ model: 0.5 }))).toBe(6);
    expect(openTiles(at({ model: 1 }))).toBe(13);
    expect(at({ model: 1, engine: true, done: true })).toBe(1);
    expect(openTiles(1)).toBe(14);
  });

  it('Miai の用意ができても、卓を描き終えて始められるようになるまでは 99% で、14 枚目はめくれない', () => {
    const p = at({ model: 1, engine: true });
    expect(p).toBe(0.99);
    expect(openTiles(p)).toBe(13);
  });

  it('再開で、途中の局を伝え終えられなかった席があっても、始められるなら 100% になる', () => {
    expect(at({ model: 1, engine: true, sent: 40, events: 60, done: true })).toBe(1);
  });

  it('再開: 途中の局を伝え終えるまで 14 枚目はめくれない', () => {
    const loaded = { model: 1, engine: true, events: 60 };
    expect(openTiles(at({ ...loaded, sent: 59 }))).toBe(13);
    expect(at({ ...loaded, sent: 60, done: true })).toBe(1);
  });

  it('再開: 伝える数が多いほど、その割合を大きくとる', () => {
    const loaded = (events: number) => at({ model: 1, engine: true, sent: 0, events });
    expect(loaded(5)).toBeGreaterThan(0.6);
    expect(loaded(90)).toBeLessThan(0.15);
  });

  it('途中で戻らない', () => {
    const steps = [
      ...[0, 0.3, 0.7, 1].map((model) => at({ model, events: 30 })),
      ...[0, 10, 20, 30].map((sent) => at({ model: 1, engine: true, sent, events: 30 })),
      at({ model: 1, engine: true, sent: 30, events: 30, done: true }),
    ];
    expect(steps).toEqual([...steps].sort((a, b) => a - b));
  });
});
