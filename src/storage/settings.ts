import type { AiLevel } from '../ai/types';
import { AI_LEVELS } from '../ai/types';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import type { RuleConfig } from '../rules/types';
import { parseRules } from '../rules/validate';

const RULES_KEY = (players: 3 | 4) => `daidfh.rules.v1.${players}`;
const PREFS_KEY = 'daidfh.prefs.v1';

function read(key: string): unknown {
  try {
    const raw = globalThis.localStorage?.getItem(key);
    if (raw == null || raw.length > 100_000) return null;
    return JSON.parse(raw) as unknown;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    globalThis.localStorage?.setItem(key, JSON.stringify(value));
  } catch {
    /* 保存できなくても続ける */
  }
}

/** 最後に使ったルール（人数ごと）。なければ標準 */
export function loadRules(players: 3 | 4): RuleConfig {
  const r = parseRules(read(RULES_KEY(players)));
  return r && r.players === players ? r : structuredClone(players === 4 ? STANDARD_4P : STANDARD_3P);
}

export function storeRules(rules: RuleConfig): void {
  write(RULES_KEY(rules.players), rules);
}

export interface Prefs {
  players: 3 | 4;
  /** 自分から見た下家・対面・上家 */
  levels: AiLevel[];
}

export function loadPrefs(): Prefs {
  const x = read(PREFS_KEY) as Partial<Prefs> | null;
  const players = x?.players === 3 ? 3 : 4;
  const levels =
    Array.isArray(x?.levels) && x.levels.length === 3 && x.levels.every((l) => AI_LEVELS.includes(l))
      ? [...x.levels]
      : (['beginner', 'beginner', 'beginner'] as AiLevel[]);
  return { players, levels };
}

export function storePrefs(p: Prefs): void {
  write(PREFS_KEY, p);
}
