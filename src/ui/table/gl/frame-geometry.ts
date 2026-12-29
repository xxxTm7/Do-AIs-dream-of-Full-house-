/**
 * 四角い枠の形: 断面を正方形の辺に沿って回し、角を 45° で突き合わせる（額縁と同じ留め継ぎ）。
 * 卓の縁と、中央の台を囲む細い線に使う。
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';

/** 断面の点。d は内側の辺から外へ、z は上へ。nd・nz はその点の法線 */
export type ProfilePoint = [d: number, z: number, nd: number, nz: number];

/** 断面のひと続きの帯。material は BufferGeometry のグループの番号 */
export interface Strip {
  material: number;
  points: ProfilePoint[];
}

/** 折れ線の断面を、区間ごとに平らな面として帯にする */
export function flatStrip(material: number, line: readonly (readonly [d: number, z: number])[]): Strip[] {
  const out: Strip[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const [d0, z0] = line[i]!;
    const [d1, z1] = line[i + 1]!;
    const l = Math.hypot(d1 - d0, z1 - z0) || 1;
    // 進む向きの左側が外（内側の壁を上り、上面を外へ、外の壁を下る順に並べる）
    const nd = -(z1 - z0) / l;
    const nz = (d1 - d0) / l;
    out.push({
      material,
      points: [
        [d0, z0, nd, nz],
        [d1, z1, nd, nz],
      ],
    });
  }
  return out;
}

/** 角の丸み: 中心 (d, z)・半径 r の円弧。角度は度で、90 が真上、0 が外、180 が内 */
export function arcStrip(
  material: number,
  d: number,
  z: number,
  r: number,
  from: number,
  to: number,
  segments = 4,
): Strip {
  const points: ProfilePoint[] = [];
  for (let i = 0; i <= segments; i++) {
    const a = ((from + ((to - from) * i) / segments) * Math.PI) / 180;
    points.push([d + r * Math.cos(a), z + r * Math.sin(a), Math.cos(a), Math.sin(a)]);
  }
  return { material, points };
}

/** 帯の終わりの点。次の帯をここから始めると、つなぎ目に隙間ができない */
export function endOf(strip: Strip): readonly [d: number, z: number] {
  const [d, z] = strip.points.at(-1)!;
  return [d, z];
}

/** 内側の半辺 inner の正方形に沿って、断面 strips を 1 周させる */
export function frameGeometry(inner: number, strips: readonly Strip[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const g = new BufferGeometry();
  const index: number[] = [];
  const materials = [...new Set(strips.map((s) => s.material))].sort((a, b) => a - b);
  for (const m of materials) {
    const start = index.length;
    for (const strip of strips) {
      if (strip.material !== m) continue;
      for (let side = 0; side < 4; side++) {
        const c = Math.round(Math.cos((side * Math.PI) / 2));
        const s = Math.round(Math.sin((side * Math.PI) / 2));
        const base = position.length / 3;
        let run = 0;
        strip.points.forEach(([d, z, nd, nz], i) => {
          const prev = strip.points[i - 1];
          if (prev) run += Math.hypot(d - prev[0], z - prev[1]);
          // 手前の辺（-y の側）で作ってから、卓の中心のまわりに回す
          for (const end of [-1, 1]) {
            const x = end * (inner + d);
            const y = -(inner + d);
            position.push(x * c - y * s, x * s + y * c, z);
            normal.push(nd * s, -nd * c, nz);
            uv.push(x, run);
          }
        });
        for (let i = 0; i < strip.points.length - 1; i++) {
          const a = base + i * 2;
          index.push(a + 2, a + 3, a + 1, a + 2, a + 1, a);
        }
      }
    }
    g.addGroup(start, index.length - start, m);
  }
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  return g;
}
