import type { DrawReason, TableState } from '../engine/state';
import type { Limit } from '../engine/hand/score';
import type { RuleConfig } from '../rules/types';

export const WIND_CHARS = ['東', '南', '西', '北'];

export function roundLabel(t: TableState, extension: boolean): string {
  const base = `${WIND_CHARS[t.roundWind]}${t.roundNumber + 1}局`;
  return extension ? `${base} 延長` : base;
}

export function lengthLabel(length: RuleConfig['length']): string {
  return length === 'tonpuu' ? '東風戦' : '半荘戦';
}

export const DRAW_REASON_NAMES: Record<DrawReason, string> = {
  exhaustive: '流局',
  kyuushu: '九種九牌',
  suufon: '四風連打',
  suukaikan: '四槓散了',
  suuchaRiichi: '四家立直',
  sanchahou: '三家和',
};

export const LIMIT_NAMES: Record<Limit, string> = {
  none: '',
  mangan: '満貫',
  haneman: '跳満',
  baiman: '倍満',
  sanbaiman: '三倍満',
  kazoeYakuman: '数え役満',
  yakuman: '役満',
};

export const formatPoints = (n: number): string => n.toLocaleString('ja-JP');
export const formatDelta = (n: number): string =>
  n > 0 ? `+${formatPoints(n)}` : n < 0 ? `−${formatPoints(-n)}` : '±0';
