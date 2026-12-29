/**
 * 牌の形（立体の卓とタイトル画面で共用）。
 *
 * 牌は裏の色の層と象牙色の表の層を、合わせ目で背中合わせにした 2 つの殻で作る。どちらも、角の丸い輪郭を
 * 面の縁の丸みに沿って積み上げた形で、合わせ目の側は見えないので面を張らない。寸法は牌の幅を 1 とする。
 */
import { BufferGeometry, Float32BufferAttribute } from 'three';

/** 牌の寸法（幅 1 に対して）。高さ 4/3、厚み 0.78（裏の層 0.32＋表の層 0.46） */
export const TILE_H = 4 / 3;
export const BACK_T = 0.32;
export const FRONT_T = 0.46;
export const TILE_T = BACK_T + FRONT_T;
/** 牌の中心を原点にしたときの、合わせ目の高さ */
export const SEAM_Z = BACK_T - TILE_T / 2;

export interface SlabOptions {
  /** 層の厚み */
  t: number;
  /** 1 は合わせ目から +z へ、-1 は -z へ伸ばす */
  dir: 1 | -1;
  /** 輪郭の角の半径と、面の縁の丸みの半径 */
  corner?: number;
  bevel?: number;
  /** 角と縁の丸みの分割の数 */
  cornerSegments?: number;
  bevelSegments?: number;
  /** 合わせ目を引っ込める量（2 色の境に細い溝を作る） */
  seam?: number;
}

/** 1 つの層。グループ 0 が側面、グループ 1 が面と縁の丸み（絵柄の UV は面いっぱいに 0〜1） */
export function slabGeometry(o: SlabOptions): BufferGeometry {
  const { t, dir, corner = 0.105, bevel = 0.06, cornerSegments = 4, bevelSegments = 3, seam = 0.012 } = o;
  // 輪郭: 角の円の中心と、外向きの単位ベクトル。輪郭の点は「中心＋向き×半径」
  const ring: [cx: number, cy: number, nx: number, ny: number][] = [];
  const mx = 0.5 - corner;
  const my = TILE_H / 2 - corner;
  const centers = [
    [mx, my],
    [-mx, my],
    [-mx, -my],
    [mx, -my],
  ] as const;
  centers.forEach(([cx, cy], q) => {
    for (let i = 0; i <= cornerSegments; i++) {
      const a = ((q + i / cornerSegments) * Math.PI) / 2;
      ring.push([cx, cy, Math.cos(a), Math.sin(a)]);
    }
  });
  const n = ring.length;

  // 断面: 引っ込み・高さ・法線の仰角
  const profile: [inset: number, z: number, tilt: number][] = [
    [seam, 0, 0],
    [0, seam, 0],
  ];
  for (let i = 0; i <= bevelSegments; i++) {
    const a = ((i / bevelSegments) * Math.PI) / 2;
    profile.push([bevel * (1 - Math.cos(a)), t - bevel + bevel * Math.sin(a), a]);
  }

  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const pushRing = ([inset, z, tilt]: [number, number, number]) => {
    for (const [cx, cy, nx, ny] of ring) {
      const x = cx + nx * (corner - inset);
      const y = cy + ny * (corner - inset);
      position.push(x, y, z * dir);
      normal.push(nx * Math.cos(tilt), ny * Math.cos(tilt), Math.sin(tilt) * dir);
      uv.push(x + 0.5, y / TILE_H + 0.5);
    }
  };
  const tri = (a: number, b: number, c: number) => (dir > 0 ? index.push(a, b, c) : index.push(a, c, b));

  profile.forEach(pushRing);
  for (let j = 0; j < profile.length - 1; j++) {
    for (let i = 0; i < n; i++) {
      const a = j * n + i;
      const b = j * n + ((i + 1) % n);
      tri(a, b, b + n);
      tri(a, b + n, a + n);
    }
  }
  const top = position.length / 3;
  pushRing([bevel, t, Math.PI / 2]);
  const center = position.length / 3;
  position.push(0, 0, t * dir);
  normal.push(0, 0, dir);
  uv.push(0.5, 0.5);
  for (let i = 0; i < n; i++) tri(center, top + i, top + ((i + 1) % n));

  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const side = 2 * n * 6;
  g.addGroup(0, side, 0);
  g.addGroup(side, index.length - side, 1);
  return g;
}
