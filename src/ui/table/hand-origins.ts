/**
 * 自分の手牌（HTML の HandBar）の牌の位置を覚えておき、卓の論理座標に直す。
 * 打牌・鳴きで手牌から卓へ牌が動くとき、動き始めの位置に使う。
 *
 * HandBar は盤面が変わる直前（$effect.pre）に位置を写し、卓の側は盤面が変わった後にそれを読む。
 */
import type { TileSpec } from './gl/collect';
import { PERSPECTIVE_RATIO, TILT_DEG } from './tilt';

const LOGICAL = 720;
let rects = new Map<number, { x: number; y: number; w: number; face: string }>();

/** 手牌の牌の画面上の位置を写す（牌の番号ごと） */
export function snapshotHand(root: HTMLElement | null | undefined): void {
  const next = new Map<number, { x: number; y: number; w: number; face: string }>();
  for (const el of root?.querySelectorAll<HTMLElement>('.tile[data-tile]') ?? []) {
    const r = el.getBoundingClientRect();
    if (r.width === 0) continue;
    next.set(Number(el.dataset.tile), {
      x: r.left + r.width / 2,
      y: r.top + r.height / 2,
      w: r.width,
      face: el.dataset.face ?? 'back',
    });
  }
  rects = next;
}

export interface StageGeometry {
  /** 卓の土台（傾ける前の正方形）の画面上の左上と一辺 */
  left: number;
  top: number;
  size: number;
  /** 立体の卓の傾き（度）と視点の距離（px）。平面なら null */
  tilt: { deg: number; perspective: number } | null;
}

/** 卓の土台（Board.svelte の .stage。傾ける前の正方形で、中心が視点の正面）の位置 */
export function stageGeometry(stage: HTMLElement, size: number, tilt: boolean): StageGeometry {
  const r = stage.getBoundingClientRect();
  return {
    left: r.left + r.width / 2 - size / 2,
    top: r.top + r.height / 2 - size / 2,
    size,
    tilt: tilt ? { deg: TILT_DEG, perspective: size * PERSPECTIVE_RATIO } : null,
  };
}

/**
 * 画面上の点を卓の論理座標に直す。立体の卓では、視点から卓の面（を延ばした平面）へ線を引いて交わる点。
 * k はその場所での見かけの拡大率（遠近）
 */
export function screenToLogical(
  sx: number,
  sy: number,
  g: StageGeometry,
): { x: number; y: number; k: number } {
  const s = g.size / LOGICAL;
  if (!g.tilt) return { x: (sx - g.left) / s, y: (sy - g.top) / s, k: 1 };
  const t = (g.tilt.deg * Math.PI) / 180;
  const p = g.tilt.perspective;
  const dx = sx - (g.left + g.size / 2);
  const dy = sy - (g.top + g.size / 2);
  const Y = (dy * p) / (p * Math.cos(t) + dy * Math.sin(t));
  const k = p / (p - Y * Math.sin(t));
  const X = dx / k;
  return { x: X / s + LOGICAL / 2, y: Y / s + LOGICAL / 2, k };
}

/** 写しておいた手牌の位置を、卓の論理座標の牌にする */
export function handOrigins(g: StageGeometry, seat: number): Map<number, TileSpec> {
  const s = g.size / LOGICAL;
  const out = new Map<number, TileSpec>();
  for (const [id, r] of rects) {
    const at = screenToLogical(r.x, r.y, g);
    out.set(id, {
      x: at.x,
      y: at.y,
      w: r.w / (at.k * s),
      rot: 0,
      face: r.face,
      down: false,
      upper: false,
      standing: false,
      dim: false,
      dora: false,
      last: false,
      key: `t${id}`,
      seat,
      zone: 'hand',
      drawn: false,
      dead: false,
    });
  }
  return out;
}
