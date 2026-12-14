import type { Action } from '../engine/actions';
import type { GameState, Seat } from '../engine/state';

const KEY = 'daidfh.stats.v1';

export interface PlayerStats {
  games: number;
  /** 順位ごとの回数（1位から） */
  ranks: number[];
  /** 最終ポイントの合計 */
  points: number;
  rounds: number;
  wins: number;
  dealIns: number;
  riichi: number;
  /** 最高の和了点 */
  bestWin: number;
}

export interface AllStats {
  version: 1;
  p4: PlayerStats;
  p3: PlayerStats;
}

const empty = (players: 3 | 4): PlayerStats => ({
  games: 0,
  ranks: new Array<number>(players).fill(0),
  points: 0,
  rounds: 0,
  wins: 0,
  dealIns: 0,
  riichi: 0,
  bestWin: 0,
});

const isStats = (x: unknown, players: number): x is PlayerStats => {
  if (typeof x !== 'object' || x === null) return false;
  const s = x as Record<string, unknown>;
  const nums = ['games', 'points', 'rounds', 'wins', 'dealIns', 'riichi', 'bestWin'];
  return (
    nums.every((k) => typeof s[k] === 'number' && Number.isFinite(s[k])) &&
    Array.isArray(s['ranks']) &&
    s['ranks'].length === players &&
    s['ranks'].every((v) => typeof v === 'number' && Number.isFinite(v))
  );
};

export function loadStats(): AllStats {
  try {
    const raw = globalThis.localStorage?.getItem(KEY);
    if (raw && raw.length < 20_000) {
      const x = JSON.parse(raw) as Record<string, unknown>;
      if (x['version'] === 1 && isStats(x['p4'], 4) && isStats(x['p3'], 3)) return x as unknown as AllStats;
    }
  } catch {
    /* 読めなければ空から */
  }
  return { version: 1, p4: empty(4), p3: empty(3) };
}

export function clearStats(): void {
  try {
    globalThis.localStorage?.removeItem(KEY);
  } catch {
    /* 無視 */
  }
}

/** 終局した対局を戦績に加える */
export function recordGame(state: GameState, actions: readonly Action[], seat: Seat): AllStats {
  const all = loadStats();
  if (state.pending.kind !== 'gameEnd') return all;
  const s = state.rules.players === 4 ? all.p4 : all.p3;
  const st = state.pending.result.standings.find((x) => x.seat === seat);
  if (!st) return all;
  s.games += 1;
  s.ranks[st.rank]! += 1;
  s.points = Math.round((s.points + st.points) * 10) / 10;
  for (const h of state.history) {
    s.rounds += 1;
    if (h.result.type !== 'win') continue;
    for (const w of h.result.wins) {
      if (w.winner === seat) {
        s.wins += 1;
        const gained = h.result.deltas[seat] ?? 0;
        s.bestWin = Math.max(s.bestWin, gained);
      }
      if (w.loser === seat) s.dealIns += 1;
    }
  }
  s.riichi += actions.filter(
    (a) => a.by === seat && a.act.type === 'discard' && a.act.riichi === true,
  ).length;
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(all));
  } catch {
    /* 保存できなくても続ける */
  }
  return all;
}
