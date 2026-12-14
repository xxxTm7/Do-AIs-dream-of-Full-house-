import { motionMs } from '../display.svelte';

/** タイトル画面で動き続ける表示（網・牌の帯・背景の波）を、まとめて止めるための状態 */
export const titleMotion = $state({ paused: false });

const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 動きを減らす設定（OS か、このゲームの「牌の動き: なし」）なら止めるボタンも出さない */
export function titleMotionAllowed(): boolean {
  return !reduced && motionMs() !== 0;
}

export function titleStill(): boolean {
  return titleMotion.paused || !titleMotionAllowed();
}
