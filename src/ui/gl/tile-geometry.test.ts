import { type BufferGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { coveGeometry } from '../title/gl/ground-shadow';
import { slabGeometry } from './tile-geometry';
import { BACK_T, FRONT_T, TILE_H } from './tile-size';

/** すべての三角形の表が、頂点の法線と同じ側を向いているか */
function facesOut(g: BufferGeometry): boolean {
  const index = g.getIndex()!;
  const at = (name: string, i: number) =>
    new Vector3().fromBufferAttribute(g.getAttribute(name), index.getX(i));
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [at('position', i), at('position', i + 1), at('position', i + 2)];
    const n = b.sub(a).cross(c.sub(a));
    if (n.length() < 1e-9) continue;
    const m = at('normal', i)
      .add(at('normal', i + 1))
      .add(at('normal', i + 2));
    if (n.dot(m) <= 0) return false;
  }
  return true;
}

describe('立体の牌の形', () => {
  it.each([
    ['表の層', FRONT_T, 1],
    ['裏の層', BACK_T, -1],
  ] as const)('%s は幅 1・高さ 4/3 で、面がすべて外を向く', (_, t, dir) => {
    const g = slabGeometry({ t, dir });
    g.computeBoundingBox();
    const { min, max } = g.boundingBox!;
    expect(max.x - min.x).toBeCloseTo(1);
    expect(max.y - min.y).toBeCloseTo(TILE_H);
    expect(dir > 0 ? max.z : -min.z).toBeCloseTo(t);
    expect(dir > 0 ? min.z : max.z).toBeCloseTo(0);
    expect(facesOut(g)).toBe(true);
    // 絵柄を貼る面（グループ 1）の UV は 0〜1 に収まる
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      for (const v of [uv.getX(i), uv.getY(i)]) expect(v >= -1e-6 && v <= 1 + 1e-6).toBe(true);
    }
  });

  it('床と壁の面は、床が高さ 0、壁が決めた奥行きで、どちらも手前と上を向く', () => {
    const g = coveGeometry(-15, 1.6, 4);
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    expect([p.getZ(0), n.getZ(0)]).toEqual([-15, 1]);
    expect([p.getY(p.count - 1), n.getY(n.count - 1)]).toEqual([0, 1]);
    expect(facesOut(g)).toBe(true);
  });
});
