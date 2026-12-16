import { cubicOut, quintOut } from 'svelte/easing';
import { effectLevel, motionMs } from './display.svelte';
import type { MotionTiming } from './table/board-motion';

/** 祖先要素の拡大率（卓は transform: scale で縮めているため、移動量を補正する） */
function scaleOf(node: Element): number {
  const el = node as HTMLElement;
  const w = el.offsetWidth;
  return w > 0 ? node.getBoundingClientRect().width / w : 1;
}

/**
 * 尺は起きる頻度で決める。ツモ・打牌・理牌は 1 局に何十回も起きるので、150ms 未満の目立たない動きにする。
 * 曲線は出だしの速い ease-out（quintOut。CSS 側の --ease-out = cubic-bezier(0.23, 1, 0.32, 1) に近い）。
 */
const FREQUENT_MS = 140;

/**
 * FLIP: 並びが変わった牌を、元の位置から新しい位置へなめらかに動かす。
 * Svelte の animate: 指令から使う（Web Animations で動くので CSP の style-src 'self' に収まる）。
 */
export function flipMove(node: Element, { from, to }: { from: DOMRect; to: DOMRect }) {
  const s = scaleOf(node) || 1;
  const dx = (from.left - to.left) / s;
  const dy = (from.top - to.top) / s;
  const duration = dx === 0 && dy === 0 ? 0 : motionMs(FREQUENT_MS);
  return {
    duration,
    easing: quintOut,
    css: (_t: number, u: number) => `transform: translate(${u * dx}px, ${u * dy}px);`,
  };
}

/**
 * 卓の牌の動き（board-motion.ts）の尺。打牌・鳴き・倒牌は 0.3 秒、ツモは 0.2 秒（作成者の指定）。
 * 牌の動きの設定（標準・短く・なし）と OS の動きを減らす設定に従い、モーションブラーは演出のエフェクトがオフなら掛けない
 */
export const TILE_MOVE_MS = 300;
export const TILE_DRAW_MS = 200;
export function boardTiming(): MotionTiming {
  const move = motionMs(TILE_MOVE_MS);
  return {
    move,
    draw: motionMs(TILE_DRAW_MS),
    stagger: motionMs(22),
    blur: move > 0 && effectLevel() !== 'off',
  };
}

/** ツモ牌: 上からフェードインする（0.2 秒） */
export function drawIn(_node: Element, { distance = -26 }: { distance?: number } = {}) {
  return {
    duration: motionMs(TILE_DRAW_MS),
    easing: cubicOut,
    css: (t: number, u: number) => `transform: translateY(${u * distance}px); opacity: ${t};`,
  };
}
