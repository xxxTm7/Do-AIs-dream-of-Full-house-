/**
 * 表示・演出・音の設定。画面全体で共有する今の値を持つ。保存の形と初期値は storage/display.ts
 */
import { loadDisplay, storeDisplay, type DisplaySettings, type EffectLevel } from '../storage/display';

export type { AiSpeed, EffectLevel, MotionLevel, TableView } from '../storage/display';

export const display: DisplaySettings = $state(loadDisplay());

/** どの画面で変えても、変わるたびに保存する。main.ts から 1 回呼ぶ */
export function keepDisplaySaved(): void {
  let opened = false;
  $effect.root(() => {
    $effect(() => {
      const now = $state.snapshot(display);
      if (opened) storeDisplay(now);
      opened = true;
    });
  });
}

const prefersReduced = (): boolean =>
  typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** 牌の動きの尺（ms）。OS の「視差効果を減らす」が有効なら短縮し、エフェクトは切る */
export function motionMs(base = 220): number {
  const m = prefersReduced() && display.motion === 'normal' ? 'short' : display.motion;
  return m === 'off' ? 0 : m === 'short' ? Math.round(base * 0.45) : base;
}

export function effectLevel(): EffectLevel {
  return prefersReduced() ? 'off' : display.effects;
}

/** AI の行動後の待ち時間の倍率 */
export function aiPaceFactor(): number {
  return display.aiSpeed === 'slow' ? 1.6 : display.aiSpeed === 'fast' ? 0.5 : 1;
}
