import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { playGame } from '../engine/testing/play';
import { STANDARD_4P } from '../rules/presets';
import { findGame, GAMES_MAX, listGames, removeGame, storeFinishedGame } from './games';

describe('終わった対局の牌譜', () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const { state, actions } = playGame(STANDARD_4P, 'games', 'simple', { check: false });
  const paifu = { version: 1 as const, rules: STANDARD_4P, seed: 'games', actions };
  const standings = state.pending.kind === 'gameEnd' ? state.pending.result.standings : [];
  const saved = { paifu, humanSeat: 1 as const, levels: ['beginner', null, 'beginner', 'beginner'] as const };

  it('残して読み戻せる（順位と点数は席ごと）', () => {
    const g = storeFinishedGame({ ...saved, levels: [...saved.levels] }, standings, 1000, 'a');
    expect(g).not.toBeNull();
    const back = findGame('a');
    expect(back?.paifu.actions).toEqual(actions);
    expect(back?.humanSeat).toBe(1);
    for (const st of standings) {
      expect(back?.ranks[st.seat]).toBe(st.rank);
      expect(back?.scores[st.seat]).toBe(st.score);
    }
  });

  it(`新しい順に ${GAMES_MAX} 局まで残す`, () => {
    for (let i = 0; i < GAMES_MAX + 3; i++) {
      storeFinishedGame({ ...saved, levels: [...saved.levels] }, standings, 1000 + i, `g${i}`);
    }
    const list = listGames();
    expect(list).toHaveLength(GAMES_MAX);
    expect(list[0]!.id).toBe(`g${GAMES_MAX + 2}`);
    expect(findGame('g0')).toBeNull();
  });

  it('壊れた項目は飛ばし、消せる', () => {
    storeFinishedGame({ ...saved, levels: [...saved.levels] }, standings, 1000, 'ok');
    const raw = JSON.parse(store.get('daidfh.games.v1')!) as unknown[];
    store.set('daidfh.games.v1', JSON.stringify([...raw, { id: 'bad', paifu: 1 }]));
    expect(listGames().map((g) => g.id)).toEqual(['ok']);
    removeGame('ok');
    expect(listGames()).toEqual([]);
  });
});
