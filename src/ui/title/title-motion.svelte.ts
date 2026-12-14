import { motionMs } from '../display.svelte';

const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** タイトル画面で動き続ける表示（見出し・牌の札・背景）を止めるか。動きを減らす設定（OS か、このゲームの「牌の動き: なし」）のときだけ止める */
export function titleStill(): boolean {
  return reduced || motionMs() === 0;
}
