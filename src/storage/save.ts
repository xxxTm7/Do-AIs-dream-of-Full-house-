import type { AiLevel } from '../ai/types';
import { AI_LEVELS } from '../ai/types';
import type { Action } from '../engine/actions';
import type { Paifu } from '../engine/paifu';
import { replay } from '../engine/paifu';
import type { GameState, Seat } from '../engine/state';
import { isPlainObject, parseRules } from '../rules/validate';
import type { RunnerNote } from '../runner/runner';

const KEY = 'daidfh.save.v1';
/** 保存データの上限（これより大きいものは読まない） */
const MAX_BYTES = 2_000_000;

export interface SavedGame {
  version: 1;
  paifu: Paifu;
  humanSeat: Seat;
  /** 席ごとの AI の難易度（人間の席は null） */
  levels: (AiLevel | null)[];
  savedAt: number;
}

export interface LoadedGame {
  saved: SavedGame;
  state: GameState;
  notes: RunnerNote[];
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function saveGame(data: SavedGame): boolean {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(KEY, JSON.stringify(data));
    return true;
  } catch {
    // 容量超過・プライベートモードなど。対局は続けられる
    return false;
  }
}

export function clearSave(): void {
  try {
    storage()?.removeItem(KEY);
  } catch {
    /* 無視 */
  }
}

export function hasSave(): boolean {
  try {
    return storage()?.getItem(KEY) != null;
  } catch {
    return false;
  }
}

/** 保存データを読み、検査し、牌譜を再生して局面を復元する。壊れていれば null */
export function loadGame(): LoadedGame | null {
  let raw: string | null;
  try {
    raw = storage()?.getItem(KEY) ?? null;
  } catch {
    return null;
  }
  if (raw === null || raw.length > MAX_BYTES) return null;
  try {
    const saved = parseSaved(JSON.parse(raw) as unknown);
    if (!saved) return null;
    const state = replay(saved.paifu);
    const notes: RunnerNote[] = (saved.paifu.notes ?? []).map((n) => ({
      index: n.index,
      seat: n.seat as Seat,
      text: n.text,
    }));
    return { saved, state, notes };
  } catch {
    return null;
  }
}

/** 形の検査。actions の中身の正しさは replay（engine の合法手検査）が確かめる */
export function parseSaved(x: unknown): SavedGame | null {
  if (!isPlainObject(x) || x['version'] !== 1) return null;
  const p = x['paifu'];
  if (!isPlainObject(p) || p['version'] !== 1) return null;
  const rules = parseRules(p['rules']);
  if (!rules) return null;
  const seed = p['seed'];
  if (typeof seed !== 'string' || seed.length > 200) return null;
  const actions = p['actions'];
  if (!Array.isArray(actions) || actions.length > 100_000 || !actions.every(isActionShape)) return null;
  const notesRaw = p['notes'];
  const notes = Array.isArray(notesRaw)
    ? notesRaw
        .filter(
          (n): n is { index: number; seat: number; text: string } =>
            isPlainObject(n) &&
            typeof n['index'] === 'number' &&
            typeof n['seat'] === 'number' &&
            typeof n['text'] === 'string',
        )
        .slice(0, 1000)
        .map((n) => ({ index: n.index, seat: n.seat, text: n.text.slice(0, 300) }))
    : [];
  const humanSeat = x['humanSeat'];
  if (
    typeof humanSeat !== 'number' ||
    !Number.isInteger(humanSeat) ||
    humanSeat < 0 ||
    humanSeat >= rules.players
  )
    return null;
  const levels = x['levels'];
  if (
    !Array.isArray(levels) ||
    levels.length !== rules.players ||
    !levels.every((l, i) => (i === humanSeat ? l === null : AI_LEVELS.includes(l as AiLevel)))
  )
    return null;
  const savedAt = typeof x['savedAt'] === 'number' ? x['savedAt'] : 0;
  return {
    version: 1,
    paifu: { version: 1, rules, seed, actions: actions as Action[], ...(notes.length > 0 ? { notes } : {}) },
    humanSeat: humanSeat as Seat,
    levels: levels as (AiLevel | null)[],
    savedAt,
  };
}

function isActionShape(a: unknown): boolean {
  if (!isPlainObject(a)) return false;
  const by = a['by'];
  if (!(by === 'system' || (typeof by === 'number' && Number.isInteger(by) && by >= 0 && by < 4)))
    return false;
  const act = a['act'];
  return isPlainObject(act) && typeof act['type'] === 'string';
}
