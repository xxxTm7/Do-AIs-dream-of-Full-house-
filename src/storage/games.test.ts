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

  it('読めない牌譜も、次の対局を残すときに消さない（読める版に直せば戻る）', () => {
    storeFinishedGame({ ...saved, levels: [...saved.levels] }, standings, 1000, 'old');
    const [entry] = JSON.parse(store.get('daidfh.games.v1')!) as [{ paifu: object }];
    const unreadable = { ...entry, paifu: { ...entry.paifu, version: 2 } };
    store.set('daidfh.games.v1', JSON.stringify([unreadable]));
    expect(listGames()).toEqual([]);

    storeFinishedGame({ ...saved, levels: [...saved.levels] }, standings, 2000, 'new');
    removeGame('other');
    expect(JSON.parse(store.get('daidfh.games.v1')!)).toEqual([
      expect.objectContaining({ id: 'new' }),
      unreadable,
    ]);
  });

  it('読めない牌譜も数に入れ、古いものから捨てる', () => {
    const unreadable = (at: number) => ({ id: `u${at}`, finishedAt: at, paifu: null });
    store.set('daidfh.games.v1', JSON.stringify([unreadable(5000), unreadable(1)]));
    for (let i = 0; i < GAMES_MAX - 1; i++) {
      storeFinishedGame({ ...saved, levels: [...saved.levels] }, standings, 1000 + i, `g${i}`);
    }
    const ids = (JSON.parse(store.get('daidfh.games.v1')!) as { id: string }[]).map((g) => g.id);
    expect(ids).toHaveLength(GAMES_MAX);
    expect(ids).toContain('u5000');
    expect(ids).not.toContain('u1');
  });

  it('ルールの項目が増える前・AI の強さが変わる前の牌譜も一覧に出す', () => {
    storeFinishedGame({ ...saved, levels: [...saved.levels] }, standings, 1000, 'old');
    const [entry] = JSON.parse(store.get('daidfh.games.v1')!) as [
      { paifu: { rules: Record<string, unknown> } },
    ];
    delete entry.paifu.rules['kuitan'];
    store.set(
      'daidfh.games.v1',
      JSON.stringify([{ ...entry, levels: ['removed', null, 'beginner', 'beginner'] }]),
    );
    const back = findGame('old');
    expect(back?.paifu.rules).toEqual(STANDARD_4P);
    expect(back?.levels).toEqual(['advanced', null, 'beginner', 'beginner']);
  });
});
