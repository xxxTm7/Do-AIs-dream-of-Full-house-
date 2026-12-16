import { describe, expect, it } from 'vitest';
import { rotateAboutCenter } from './collect';

describe('席のレイヤーの座標を卓の座標に回す', () => {
  it('回さなければそのまま', () => {
    expect(rotateAboutCenter(100, 600, 0)).toEqual({ x: 100, y: 600 });
  });
  it('下の席の手前（中央の下）は、-90° で右へ、180° で上へ、90° で左へ', () => {
    const near = { x: 360, y: 700 };
    const r1 = rotateAboutCenter(near.x, near.y, -90);
    expect(r1.x).toBeCloseTo(700);
    expect(r1.y).toBeCloseTo(360);
    const r2 = rotateAboutCenter(near.x, near.y, 180);
    expect(r2.x).toBeCloseTo(360);
    expect(r2.y).toBeCloseTo(20);
    const r3 = rotateAboutCenter(near.x, near.y, 90);
    expect(r3.x).toBeCloseTo(20);
    expect(r3.y).toBeCloseTo(360);
  });
});
