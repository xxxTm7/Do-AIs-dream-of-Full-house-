/** 表示・演出・音の設定の保存。画面で使う今の値は ui/display.svelte.ts が持つ */
import { isPlainObject } from '../rules/validate';
import { fillJson, mergeJson, readJson } from './store';

/** 3 つのデザイン（三元牌の白・發・中）。中身は ui/theme/themes.ts */
export const THEME_IDS = ['haku', 'hatsu', 'chun'] as const;
export type ThemeId = (typeof THEME_IDS)[number];
/** 設定で選ぶ値。random はページを開くたびに 3 つから選ぶ */
export type ThemeChoice = 'random' | ThemeId;
export const THEME_CHOICES: readonly ThemeChoice[] = ['random', ...THEME_IDS];

export type EffectLevel = 'off' | 'subtle' | 'standard';
export type MotionLevel = 'normal' | 'short' | 'off';
export type AiSpeed = 'slow' | 'normal' | 'fast';
export type TableView = 'flat' | 'tilt';

export interface DisplaySettings {
  /** 画面全体のデザイン */
  theme: ThemeChoice;
  /** 光・粒子などのエフェクト（立直・和了・役満のみ） */
  effects: EffectLevel;
  /** 牌の動きのアニメーション */
  motion: MotionLevel;
  sound: boolean;
  /** 0〜1 */
  volume: number;
  aiSpeed: AiSpeed;
  /** 待ち・フリテンの表示 */
  showWaits: boolean;
  /** 手牌を自動で並べ替える（オフのときは、残した牌の並びを保ち、新しく入った牌を右端に置く） */
  autoSort: boolean;
  /** 対局の卓: 真上から見る平面か、奥に傾けた立体か */
  table: TableView;
}

const KEY = 'daidfh.display.v1';

export const DEFAULT_DISPLAY: DisplaySettings = {
  theme: 'random',
  effects: 'standard',
  motion: 'normal',
  sound: true,
  volume: 0.6,
  aiSpeed: 'slow',
  showWaits: true,
  autoSort: true,
  table: 'tilt',
};

/** 読める項目だけを使い、足りない項目と使えない値は初期値にする */
export function loadDisplay(): DisplaySettings {
  const saved = readJson(KEY);
  const x = (isPlainObject(saved) ? saved : {}) as Partial<Record<keyof DisplaySettings, unknown>>;
  const d = DEFAULT_DISPLAY;
  const pick = <T>(v: unknown, allowed: readonly T[], init: T): T => allowed.find((a) => a === v) ?? init;
  const flag = (v: unknown, init: boolean): boolean => (typeof v === 'boolean' ? v : init);
  return {
    theme: pick(x.theme, THEME_CHOICES, d.theme),
    effects: pick(x.effects, ['off', 'subtle', 'standard'], d.effects),
    motion: pick(x.motion, ['normal', 'short', 'off'], d.motion),
    sound: flag(x.sound, d.sound),
    volume:
      typeof x.volume === 'number' && Number.isFinite(x.volume)
        ? Math.min(1, Math.max(0, x.volume))
        : d.volume,
    aiSpeed: pick(x.aiSpeed, ['slow', 'normal', 'fast'], d.aiSpeed),
    showWaits: flag(x.showWaits, d.showWaits),
    autoSort: flag(x.autoSort, d.autoSort),
    table: pick(x.table, ['flat', 'tilt'], d.table),
  };
}

export function storeDisplay(d: DisplaySettings): void {
  mergeJson(KEY, d);
}

/** 対局を始めたときに、まだ保存していない項目を残す。後の更新で初期値が変わっても、使っていた設定は変わらない */
export function pinDisplay(d: DisplaySettings): void {
  fillJson(KEY, d);
}
