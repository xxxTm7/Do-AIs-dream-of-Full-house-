import type { PlayerAction } from '../engine/actions';
import type { PlayerView } from '../engine/view';

/** 入門・初級・中級・上級 */
export type AiLevel = 'intro' | 'beginner' | 'intermediate' | 'advanced';

export const AI_LEVELS: readonly AiLevel[] = ['intro', 'beginner', 'intermediate', 'advanced'];

/** 保存してある強さ。この版にない名前なら初期値の上級にする */
export function restoreLevel(x: unknown): AiLevel {
  return AI_LEVELS.find((l) => l === x) ?? 'advanced';
}

/** 画面に出す名前（2026-12-21 Tm）。上級は Miai が打つので名前もそのまま */
export const AI_LEVEL_NAMES: Record<AiLevel, string> = {
  intro: 'Low',
  beginner: 'Middle',
  intermediate: 'High',
  advanced: 'Miai',
};

/** 行動を決めるのに渡す情報。AI と人間の両方に同じものを渡す */
export interface DecisionRequest {
  view: PlayerView;
  legal: PlayerAction[];
}

/** AI への依頼。seed は判断ごとに変わる（席・判断番号から決まる）ので、AI 自身は状態を持たない */
export interface AiRequest extends DecisionRequest {
  level: AiLevel;
  seed: string;
  /** 思考の上限（シャンテン数の評価回数） */
  budget: number;
}

export interface AiDecision {
  action: PlayerAction;
  /** 上限に達して打ち切った */
  cutoff: boolean;
}
