/**
 * いまの版のコードに保存させて、保存データの見本を作る。samples/ に置く見本はこれで書き出し（scripts/storage-sample.ts）、
 * samples.test.ts は、過去の見本がいまの版で読めることと、いまの版が書く項目に見本があることを確かめる。
 * 読み落としが分かるように、どの項目も初期値と違う値にする。
 */
import type { AiLevel } from '../../ai/types';
import { playGame } from '../../engine/testing/play';
import type { Seat } from '../../engine/state';
import { fieldsFor, getPath, setPath } from '../../rules/fields';
import { STANDARD_3P, STANDARD_4P } from '../../rules/presets';
import type { RuleConfig } from '../../rules/types';
import { storeDisplay } from '../display';
import { ENGINE_VERSION, storeFinishedGame } from '../games';
import { saveGame } from '../save';
import { storePrefs, storeRules } from '../settings';
import { recordGame } from '../stats';
import { fakeStorage } from './fake-storage';

export interface Sample {
  /** 牌譜を記録した engine の版（games.ts の ENGINE_VERSION） */
  engine: number;
  /** localStorage の鍵ごとの中身 */
  data: Record<string, unknown>;
}

/** 設定画面の全項目を標準と違う値にしたルール */
export function changedRules(standard: RuleConfig): RuleConfig {
  let rules: RuleConfig = { ...standard, timeLimit: { perTurnSec: 12, bankSec: 90 } };
  for (const f of fieldsFor(standard.players).flatMap((s) => s.fields)) {
    const v = getPath(rules, f.path);
    let next: unknown;
    if (f.kind === 'bool') next = !v;
    else if (f.kind === 'select') next = f.options.find((o) => o.value !== v)?.value;
    else if (f.kind === 'uma') next = (v as number[]).map((x) => x + 5);
    else next = (v as number) + ((v as number) + f.step <= f.max ? f.step : -f.step);
    rules = setPath(rules, f.path, next);
  }
  return rules;
}

/** 短く終わり、鳴き・槓・立直・北抜き・ツモ・ロンがひととおり出て、自分の和了・放銃・立直もある対局 */
const GAMES: { standard: RuleConfig; seed: string; seat: Seat }[] = [
  { standard: STANDARD_4P, seed: 'sample-548', seat: 2 },
  { standard: STANDARD_3P, seed: 'sample-83', seat: 1 },
];

const levelsFor = (players: number, seat: number): (AiLevel | null)[] =>
  Array.from({ length: players }, (_, i) =>
    i === seat ? null : (['intro', 'beginner', 'intermediate'] as const)[i % 3]!,
  );

export function sampleData(): Sample {
  const store = new Map<string, string>();
  const real = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { value: fakeStorage(store), configurable: true });
  try {
    storeRules(changedRules(STANDARD_4P));
    storeRules(changedRules(STANDARD_3P));
    storePrefs({ players: 3, levels: ['intro', 'beginner', 'intermediate'] });
    storeDisplay({
      theme: 'hatsu',
      effects: 'off',
      motion: 'short',
      sound: false,
      volume: 0.35,
      aiSpeed: 'fast',
      showWaits: false,
      autoSort: false,
      table: 'flat',
    });
    GAMES.forEach(({ standard, seed, seat }, i) => {
      const rules = { ...standard, startingPoints: 8000, returnPoints: 8000, kiriageMangan: true };
      const { state, actions } = playGame(rules, seed, 'chaos', { check: false });
      if (state.pending.kind !== 'gameEnd') throw new Error('対局が終わっていない');
      const paifu = {
        version: 1 as const,
        rules,
        seed,
        actions,
        notes: [{ index: 3, seat: 0, text: '見本' }],
      };
      const levels = levelsFor(rules.players, seat);
      const at = 1_797_000_000_000 + i;
      recordGame(state, actions, seat, at);
      storeFinishedGame(
        { paifu, humanSeat: seat, levels },
        state.pending.result.standings,
        at,
        `sample-${i}`,
      );
      if (i === 0) {
        // 途中まで打った対局
        const half = { ...paifu, actions: actions.slice(0, 40) };
        saveGame({ version: 1, paifu: half, humanSeat: seat, levels, savedAt: at });
      }
    });
  } finally {
    if (real) Object.defineProperty(globalThis, 'localStorage', real);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
  const data = Object.fromEntries([...store].map(([k, v]) => [k, JSON.parse(v) as unknown]));
  return { engine: ENGINE_VERSION, data };
}
