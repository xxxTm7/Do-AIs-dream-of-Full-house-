import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import { parseRules } from '../rules/validate';
import { LocalAiPlayer } from '../runner/local-ai';
import { GameRunner } from '../runner/runner';
import { aiSeatSeed } from '../runner/seed';
import { newGame } from '../engine/game';
import { clearSave, loadGame, parseSaved, saveGame, type SavedGame } from './save';

describe('ルールの検査', () => {
  it('プリセットはそのまま通る', () => {
    expect(parseRules(structuredClone(STANDARD_4P))).toEqual(STANDARD_4P);
    expect(parseRules(structuredClone(STANDARD_3P))).toEqual(STANDARD_3P);
  });
  it('知らないキー・型違い・__proto__ を拒否する', () => {
    expect(parseRules({ ...STANDARD_4P, extra: 1 })).toBeNull();
    expect(parseRules({ ...STANDARD_4P, minHan: '1' })).toBeNull();
    expect(parseRules({ ...STANDARD_4P, startingPoints: Infinity })).toBeNull();
    expect(parseRules(JSON.parse(`{"__proto__":{"x":1},${JSON.stringify(STANDARD_4P).slice(1)}`))).toBeNull();
    expect(parseRules({ ...STANDARD_4P, players: 5 })).toBeNull();
  });
  it('持ち時間あり（null でない）も通る', () => {
    expect(parseRules({ ...STANDARD_4P, timeLimit: { perTurnSec: 5, bankSec: 20 } })).not.toBeNull();
  });
});

describe('保存と再開', () => {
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

  async function partialGame(): Promise<SavedGame> {
    const players = [0, 1, 2, 3].map((s) => new LocalAiPlayer('beginner', aiSeatSeed('save', s)));
    const runner = new GameRunner(newGame(STANDARD_4P, 'save'), { players });
    while (runner.actions.length < 120) await runner.step();
    return {
      version: 1,
      paifu: runner.paifu(),
      humanSeat: 2,
      levels: ['beginner', 'beginner', null, 'beginner'],
      savedAt: 1,
    };
  }

  it('保存した対局を復元できる', async () => {
    const data = await partialGame();
    expect(saveGame(data)).toBe(true);
    const loaded = loadGame();
    expect(loaded?.saved.humanSeat).toBe(2);
    expect(loaded?.state.roundSeq).toBeGreaterThan(0);
    clearSave();
    expect(loadGame()).toBeNull();
  });

  it('改ざんされた行動列は読み込まない', async () => {
    const data = await partialGame();
    data.paifu.actions[10] = { by: 0, act: { type: 'tsumo' } };
    saveGame(data);
    expect(loadGame()).toBeNull();
  });

  it('形の違うデータは拒否する', async () => {
    const data = await partialGame();
    expect(parseSaved({ ...data, humanSeat: 7 })).toBeNull();
    expect(parseSaved({ ...data, levels: ['beginner', 'beginner', 'beginner', 'beginner'] })).toBeNull();
    expect(parseSaved({ ...data, paifu: { ...data.paifu, seed: 'x'.repeat(500) } })).toBeNull();
    store.set('daidfh.save.v1', '{not json');
    expect(loadGame()).toBeNull();
  });

  it('ルールの項目が増える前・AI の強さが変わる前に中断した対局も再開できる', async () => {
    const data = await partialGame();
    const rules: Record<string, unknown> = { ...data.paifu.rules };
    delete rules['kuitan'];
    const old = {
      ...data,
      paifu: { ...data.paifu, rules },
      levels: ['removed', 'beginner', null, 'beginner'],
    };
    store.set('daidfh.save.v1', JSON.stringify(old));
    const loaded = loadGame();
    expect(loaded?.saved.paifu.rules).toEqual(STANDARD_4P);
    expect(loaded?.saved.levels).toEqual(['advanced', 'beginner', null, 'beginner']);
  });
});
