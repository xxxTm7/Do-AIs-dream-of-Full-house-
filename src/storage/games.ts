/**
 * 終わった対局の牌譜（検討用）。新しい順に GAMES_MAX 局まで localStorage に残す。
 * 牌譜はシードと行動の列なので、再生すれば全員の手牌を含めて局面を作り直せる。
 */
import type { AiLevel } from '../ai/types';
import type { Paifu } from '../engine/paifu';
import type { Seat } from '../engine/state';
import { isPlainObject } from '../rules/validate';
import { parseSaved, type SavedGame } from './save';

const KEY = 'daidfh.games.v1';
/** 残す対局の数 */
export const GAMES_MAX = 20;
/** これより大きい保存データは読まない */
const MAX_BYTES = 4_000_000;
/**
 * 牌譜を記録した engine の版。engine の進行（山の作り方・合法手）を変えて古い牌譜が同じ局面にならなくなったら上げる。
 * 違う版の牌譜は一覧に出すが開けない
 */
export const ENGINE_VERSION = 1;

export interface FinishedGame {
  id: string;
  /** 終局の時刻（ms） */
  finishedAt: number;
  engine: number;
  paifu: Paifu;
  humanSeat: Seat;
  levels: (AiLevel | null)[];
  /** 席ごとの最終の点数と順位（一覧の表示用。再生しなくても並べられる） */
  scores: number[];
  ranks: number[];
}

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function parseEntry(x: unknown): FinishedGame | null {
  if (!isPlainObject(x)) return null;
  const { id, finishedAt, engine, scores, ranks } = x;
  if (typeof id !== 'string' || id.length === 0 || id.length > 64) return null;
  if (typeof finishedAt !== 'number' || typeof engine !== 'number') return null;
  const saved = parseSaved({
    version: 1,
    paifu: x['paifu'],
    humanSeat: x['humanSeat'],
    levels: x['levels'],
    savedAt: finishedAt,
  });
  if (!saved) return null;
  const n = saved.paifu.rules.players;
  const nums = (v: unknown): v is number[] =>
    Array.isArray(v) && v.length === n && v.every((s) => typeof s === 'number' && Number.isFinite(s));
  if (!nums(scores) || !nums(ranks)) return null;
  return {
    id,
    finishedAt,
    engine,
    paifu: saved.paifu,
    humanSeat: saved.humanSeat,
    levels: saved.levels,
    scores,
    ranks,
  };
}

/** 残っている対局（新しい順）。壊れた項目は飛ばす */
export function listGames(): FinishedGame[] {
  let raw: string | null;
  try {
    raw = storage()?.getItem(KEY) ?? null;
  } catch {
    return [];
  }
  if (raw === null || raw.length > MAX_BYTES) return [];
  try {
    const list = JSON.parse(raw) as unknown;
    if (!Array.isArray(list)) return [];
    return list
      .map(parseEntry)
      .filter((g): g is FinishedGame => g !== null)
      .sort((a, b) => b.finishedAt - a.finishedAt);
  } catch {
    return [];
  }
}

export function findGame(id: string): FinishedGame | null {
  return listGames().find((g) => g.id === id) ?? null;
}

function write(list: FinishedGame[]): boolean {
  const s = storage();
  if (!s) return false;
  if (list.length === 0) {
    try {
      s.removeItem(KEY);
    } catch {
      /* 無視 */
    }
    return true;
  }
  // 入りきらなければ古いものから減らす
  for (let n = list.length; n > 0; n--) {
    try {
      s.setItem(KEY, JSON.stringify(list.slice(0, n)));
      return true;
    } catch {
      /* 容量超過。1 つ減らして試す */
    }
  }
  return false;
}

/** 終局した対局を残す。同じ id があれば置き換える。残せなければ null */
export function storeFinishedGame(
  saved: Pick<SavedGame, 'paifu' | 'humanSeat' | 'levels'>,
  standings: readonly { seat: number; score: number; rank: number }[],
  now: number,
  id: string = newId(now),
): FinishedGame | null {
  const n = saved.paifu.rules.players;
  const scores = new Array<number>(n).fill(0);
  const ranks = new Array<number>(n).fill(0);
  for (const st of standings) {
    scores[st.seat] = st.score;
    ranks[st.seat] = st.rank;
  }
  const game: FinishedGame = {
    id,
    finishedAt: now,
    engine: ENGINE_VERSION,
    paifu: saved.paifu,
    humanSeat: saved.humanSeat,
    levels: saved.levels,
    scores,
    ranks,
  };
  const list = [game, ...listGames().filter((g) => g.id !== id)].slice(0, GAMES_MAX);
  return write(list) ? game : null;
}

export function removeGame(id: string): void {
  write(listGames().filter((g) => g.id !== id));
}

function newId(now: number): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.floor(Math.random() * 0xffffffff).toString(16);
  return `${now.toString(36)}-${rand}`;
}
