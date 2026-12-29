import { describe, expect, it } from 'vitest';
import { arcStrip, flatStrip, frameGeometry } from './frame-geometry';

describe('四角い枠の形', () => {
  it('内側の半辺から断面の幅だけ外へ広がり、四辺が揃う', () => {
    const g = frameGeometry(
      10,
      flatStrip(0, [
        [0, 0],
        [0, 2],
        [3, 2],
        [3, 0],
      ]),
    );
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    expect([min.x, min.y, max.x, max.y].map((v) => Math.round(v * 1e6) / 1e6)).toEqual([-13, -13, 13, 13]);
    expect([min.z, max.z]).toEqual([0, 2]);
  });

  it('平らな断面の法線は、内側の壁が内向き、上面が上向き、外の壁が外向き', () => {
    const normals = flatStrip(0, [
      [0, 0],
      [0, 2],
      [3, 2],
      [3, 0],
    ]).map((s) => s.points[0]!.slice(2));
    const clean = normals.map((n) => n.map((v) => v + 0));
    expect(clean).toEqual([
      [-1, 0],
      [0, 1],
      [1, 0],
    ]);
  });

  it('角の丸みは、始めと終わりの角度の点を通る', () => {
    const { points } = arcStrip(1, 5, 5, 2, 90, 0);
    expect(points[0]![1]).toBeCloseTo(7);
    expect(points.at(-1)![0]).toBeCloseTo(7);
  });
});
