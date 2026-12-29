/**
 * 過去の版が保存したデータ（samples/）を、いまの版が失わずに読めることを確かめる。
 *
 * 見本は、その版のコードに保存させたもの。プレイヤーのブラウザに残っているデータの写しなので、消したり書き換えたりしない。
 * 落ちたら、見本ではなく読み込みを直す。項目や選択肢を意図してなくしたときは、期待する値の側をその読み替えに合わせる。
 * 決まりは docs/design.md の「保存データ」。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { replay } from '../engine/paifu';
import { playGame } from '../engine/testing/play';
import { fieldsFor, getPath } from '../rules/fields';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import { isPlainObject } from '../rules/validate';
import { DEFAULT_DISPLAY, loadDisplay, storeDisplay } from './display';
import { ENGINE_VERSION, listGames, storeFinishedGame, type FinishedGame } from './games';
import { loadGame, parseSaved } from './save';
import { loadPrefs, loadRules, storePrefs, storeRules } from './settings';
import { loadStats, recordGame, type AllStats } from './stats';
import { KEYS } from './store';
import { fakeStorage } from './testing/fake-storage';
import { sampleData, type Sample } from './testing/sample';

const SAMPLES = Object.entries(
  import.meta.glob<Sample>('./samples/*.json', { eager: true, import: 'default' }),
);

describe.each(SAMPLES)('%s を読む', (_, { engine, data }) => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    for (const [k, v] of Object.entries(data)) store.set(k, JSON.stringify(v));
    vi.stubGlobal('localStorage', fakeStorage(store));
  });
  afterEach(() => vi.unstubAllGlobals());

  const old = <T extends object>(key: (typeof KEYS)[number]) => data[key] as T;
  const next = playGame(STANDARD_4P, 'next', 'simple', { check: false });
  const standings = next.state.pending.kind === 'gameEnd' ? next.state.pending.result.standings : [];

  // toMatchObject: 見本の項目はすべて同じ値で残っていること。いまの版で増えた項目は、あってよい
  it('設定を引き継ぐ', () => {
    expect(loadRules(4)).toMatchObject(old('daidfh.rules.v1.4'));
    expect(loadRules(3)).toMatchObject(old('daidfh.rules.v1.3'));
    expect(loadPrefs()).toMatchObject(old('daidfh.prefs.v1'));
    expect(loadDisplay()).toMatchObject(old('daidfh.display.v1'));
  });

  it('いまの版で設定を保存し直しても失わない', () => {
    storeRules(loadRules(4));
    storeRules(loadRules(3));
    storePrefs(loadPrefs());
    storeDisplay(loadDisplay());
    for (const [k, v] of Object.entries(data)) expect(JSON.parse(store.get(k)!)).toMatchObject(v as object);
  });

  it('戦績を引き継ぎ、次の対局をその続きに数える', () => {
    const before = old<AllStats>('daidfh.stats.v1');
    expect(loadStats()).toMatchObject(before);
    recordGame(next.state, next.actions, 0);
    const after = loadStats();
    expect(after.p4.games).toBe(before.p4.games + 1);
    expect(after.p3).toMatchObject(before.p3);
  });

  it('牌譜を引き継ぎ、同じ結果に再生できる', () => {
    const before = (data['daidfh.games.v1'] ?? []) as FinishedGame[];
    expect(listGames()).toMatchObject(before);
    for (const g of listGames().filter((x) => x.engine === ENGINE_VERSION)) {
      const p = replay(g.paifu).pending;
      const scores = p.kind === 'gameEnd' ? p.result.standings : [];
      // 違ったら engine の進行が変わっている。games.ts の ENGINE_VERSION を上げる
      expect([...scores].sort((a, b) => a.seat - b.seat).map((s) => s.score)).toEqual(g.scores);
    }
    const paifu = { version: 1 as const, rules: STANDARD_4P, seed: 'next', actions: next.actions };
    storeFinishedGame(
      { paifu, humanSeat: 0, levels: [null, 'intro', 'intro', 'intro'] },
      standings,
      2e12,
      'next',
    );
    expect(listGames().map((g) => g.id)).toEqual(['next', ...before.map((g) => g.id)]);
  });

  it('途中の対局を引き継ぐ', () => {
    expect(parseSaved(data['daidfh.save.v1'])).toMatchObject(old('daidfh.save.v1'));
    if (engine === ENGINE_VERSION) expect(loadGame()).not.toBeNull();
  });
});

describe('見本', () => {
  /** 項目の名前と型の一覧（例: 'daidfh.stats.v1.p4.games: number'）。配列は中身をまとめて [] と書く */
  function shape(x: unknown, path: string): string[] {
    if (Array.isArray(x)) return x.flatMap((v) => shape(v, `${path}[]`));
    if (isPlainObject(x)) return Object.entries(x).flatMap(([k, v]) => shape(v, path ? `${path}.${k}` : k));
    return [`${path}: ${x === null ? 'null' : typeof x}`];
  }
  const known = new Set(SAMPLES.flatMap(([, s]) => shape(s.data, '')));

  it('いまの版が保存する項目は、どれも見本に入っている', () => {
    const added = [...new Set(shape(sampleData().data, ''))].filter((p) => !known.has(p));
    expect(
      added,
      '保存する項目が増えた。次の更新で失わないよう、`npm run storage:sample -- pr<番号>` でこの版の見本を足す',
    ).toEqual([]);
    const keys = SAMPLES.flatMap(([, s]) => Object.keys(s.data));
    expect(KEYS.filter((k) => !keys.includes(k))).toEqual([]);
  });

  it('見本の値は、どの項目も初期値と違う（読み落としに気付けるように）', () => {
    const { data } = sampleData();
    for (const standard of [STANDARD_4P, STANDARD_3P]) {
      const rules = data[`daidfh.rules.v1.${standard.players}`];
      for (const f of fieldsFor(standard.players).flatMap((s) => s.fields)) {
        expect(getPath(rules, f.path), f.path).not.toEqual(getPath(standard, f.path));
      }
    }
    for (const [k, v] of Object.entries(DEFAULT_DISPLAY)) {
      expect(getPath(data['daidfh.display.v1'], k), k).not.toEqual(v);
    }
    const { p4, p3 } = data['daidfh.stats.v1'] as AllStats;
    for (const [k, v] of [...Object.entries(p4), ...Object.entries(p3)]) expect(v, k).not.toBe(0);
  });
});
