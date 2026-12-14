import { quintOut } from 'svelte/easing';
import { motionMs } from './display.svelte';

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

/** 河に置かれる牌: 手元の方向（席のレイヤーの下方向）から滑り込む */
export function discardIn(_node: Element, { distance = 70 }: { distance?: number } = {}) {
  return {
    duration: motionMs(FREQUENT_MS),
    easing: quintOut,
    css: (t: number, u: number) =>
      `transform: translateY(${u * distance}px); opacity: ${Math.min(1, t * 1.6)};`,
  };
}

/** ツモ牌・副露: 少し上から降りてくる */
export function dropIn(_node: Element, { distance = -18 }: { distance?: number } = {}) {
  return {
    duration: motionMs(FREQUENT_MS),
    easing: quintOut,
    css: (t: number, u: number) => `transform: translateY(${u * distance}px); opacity: ${t};`,
  };
}
