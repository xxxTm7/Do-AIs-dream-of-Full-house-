import { restoreLevel, type AiLevel } from '../ai/types';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import type { RuleConfig } from '../rules/types';
import { isPlainObject, restoreRules } from '../rules/validate';
import { fillJson, mergeJson, readJson } from './store';

const RULES_KEY = (players: 3 | 4) => `daidfh.rules.v1.${players}` as const;
const PREFS_KEY = 'daidfh.prefs.v1';

/** 最後に使ったルール（人数ごと）。なければ標準 */
export function loadRules(players: 3 | 4): RuleConfig {
  const r = restoreRules(readJson(RULES_KEY(players)));
  return r && r.players === players ? r : structuredClone(players === 4 ? STANDARD_4P : STANDARD_3P);
}

export function storeRules(rules: RuleConfig): void {
  mergeJson(RULES_KEY(rules.players), rules);
}

/** 対局を始めたときに、まだ保存していない項目を残す。後の更新で初期値が変わっても、使っていたルールは変わらない */
export function pinRules(rules: RuleConfig): void {
  fillJson(RULES_KEY(rules.players), rules);
}

export interface Prefs {
  players: 3 | 4;
  /** 自分から見た下家・対面・上家 */
  levels: AiLevel[];
}

export function loadPrefs(): Prefs {
  const x = readJson(PREFS_KEY);
  const saved = isPlainObject(x) ? x : {};
  const levels: unknown[] = Array.isArray(saved['levels']) ? saved['levels'] : [];
  return {
    players: saved['players'] === 3 ? 3 : 4,
    levels: [0, 1, 2].map((i) => restoreLevel(levels[i])),
  };
}

export function storePrefs(p: Prefs): void {
  mergeJson(PREFS_KEY, p);
}

/** 対局を始めたときに、まだ保存していない項目を残す（pinRules と同じ） */
export function pinPrefs(p: Prefs): void {
  fillJson(PREFS_KEY, p);
}
