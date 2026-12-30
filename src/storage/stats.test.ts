import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { GameState } from '../engine/state';
import { loadStats, RECENT_MAX, recordGame } from './stats';

const KEY = 'daidfh.stats.v1';
let store: Map<string, string>;

beforeEach(() => {
  store = new Map();
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
});
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

const old = (players: number) => ({
  games: 2,
  ranks: new Array<number>(players).fill(0).map((_, i) => (i === 0 ? 2 : 0)),
  points: 80,
  rounds: 10,
  wins: 3,
  dealIns: 1,
  riichi: 2,
  bestWin: 8000,
});

/** 終局した状態の最小限の形（recordGame が読む部分だけ） */
const ended = (rank: number, points: number) =>
  ({
    rules: { players: 4 },
    pending: { kind: 'gameEnd', result: { standings: [{ seat: 0, rank, points, score: 30000 }] } },
    history: [],
  }) as unknown as GameState;

describe('戦績の対局ごとの記録', () => {
  it('記録を始める前の形式（recent なし）は空の履歴として読む', () => {
    store.set(KEY, JSON.stringify({ version: 1, p4: old(4), p3: old(3) }));
    const s = loadStats();
    expect(s.p4.games).toBe(2);
    expect(s.p4.recent).toEqual([]);
    expect(s.p3.recent).toEqual([]);
  });

  it('壊れた項目は捨てる', () => {
    const p4 = { ...old(4), recent: [{ rank: 1, points: 5, at: 1 }, { rank: 9, points: 0, at: 2 }, 'x'] };
    store.set(KEY, JSON.stringify({ version: 1, p4, p3: old(3) }));
    expect(loadStats().p4.recent).toEqual([{ rank: 1, points: 5, at: 1 }]);
  });

  it('終局ごとに順位を追加し、古いものから RECENT_MAX 件を超えた分を捨てる', () => {
    for (let i = 0; i < RECENT_MAX + 5; i++) recordGame(ended(i % 4, 10), [], 0, i);
    const r = loadStats().p4.recent;
    expect(r).toHaveLength(RECENT_MAX);
    expect(r[0]!.at).toBe(5);
    expect(r.at(-1)).toEqual({ rank: (RECENT_MAX + 4) % 4, points: 10, at: RECENT_MAX + 4 });
    expect(loadStats().p4.games).toBe(RECENT_MAX + 5);
  });
});

describe('戦績を更新の後も残す', () => {
  it('足りない項目と読めない項目だけ 0 から始め、残りは引き継ぐ', () => {
    const p4: Record<string, unknown> = { ...old(4) };
    delete p4['bestWin'];
    store.set(KEY, JSON.stringify({ version: 1, p4, p3: { ...old(3), riichi: 'x' } }));
    expect(loadStats().p4).toEqual({ ...old(4), bestWin: 0, recent: [] });
    expect(loadStats().p3).toEqual({ ...old(3), riichi: 0, recent: [] });
  });

  it('片方の人数の記録が読めなくても、もう片方は残る', () => {
    store.set(KEY, JSON.stringify({ version: 1, p4: old(4) }));
    expect(loadStats().p4.games).toBe(2);
    expect(loadStats().p3.games).toBe(0);
  });

  it('この版が知らない項目は、対局を加えて保存しても消さない', () => {
    store.set(KEY, JSON.stringify({ version: 1, p4: { ...old(4), added: 5 }, p3: old(3), added: 6 }));
    recordGame(ended(0, 10), [], 0, 1);
    const raw = JSON.parse(store.get(KEY)!) as { p4: object };
    expect(raw).toMatchObject({ added: 6, p4: { added: 5, games: 3 }, p3: { games: 2 } });
  });

  it('大きくなった記録も読み捨てない', () => {
    const recent = Array.from({ length: 100 }, (_, at) => ({
      rank: 0,
      points: 1,
      at,
      note: 'x'.repeat(1000),
    }));
    store.set(KEY, JSON.stringify({ version: 1, p4: { ...old(4), recent }, p3: old(3) }));
    expect(loadStats().p4.recent).toHaveLength(100);
  });
});
