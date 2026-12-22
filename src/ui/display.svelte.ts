/**
 * 表示・演出・音の設定。localStorage に保存し、画面全体で共有する。
 */
import { THEME_CHOICES, type ThemeChoice } from './theme/themes';

export type EffectLevel = 'off' | 'subtle' | 'standard';
export type MotionLevel = 'normal' | 'short' | 'off';
export type AiSpeed = 'slow' | 'normal' | 'fast';
export type TableView = 'flat' | 'tilt';

export interface DisplaySettings {
  /** 画面全体のデザイン（白・發・中）。random はページを開くたびに選ぶ */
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

function load(): DisplaySettings {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (!raw || raw.length > 10_000) return { ...DEFAULT_DISPLAY };
    const x = JSON.parse(raw) as Partial<Record<keyof DisplaySettings, unknown>>;
    const pick = <T>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
    return {
      theme: pick(x.theme, THEME_CHOICES, DEFAULT_DISPLAY.theme),
      effects: pick(x.effects, ['off', 'subtle', 'standard'] as const, DEFAULT_DISPLAY.effects),
      motion: pick(x.motion, ['normal', 'short', 'off'] as const, DEFAULT_DISPLAY.motion),
      sound: typeof x.sound === 'boolean' ? x.sound : DEFAULT_DISPLAY.sound,
      volume:
        typeof x.volume === 'number' && Number.isFinite(x.volume)
          ? Math.min(1, Math.max(0, x.volume))
          : DEFAULT_DISPLAY.volume,
      aiSpeed: pick(x.aiSpeed, ['slow', 'normal', 'fast'] as const, DEFAULT_DISPLAY.aiSpeed),
      showWaits: typeof x.showWaits === 'boolean' ? x.showWaits : DEFAULT_DISPLAY.showWaits,
      autoSort: typeof x.autoSort === 'boolean' ? x.autoSort : DEFAULT_DISPLAY.autoSort,
      table: pick(x.table, ['flat', 'tilt'] as const, DEFAULT_DISPLAY.table),
    };
  } catch {
    return { ...DEFAULT_DISPLAY };
  }
}

export const display: DisplaySettings = $state(load());

export function saveDisplay(): void {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(display));
  } catch {
    /* 保存できなくても続ける */
  }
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
