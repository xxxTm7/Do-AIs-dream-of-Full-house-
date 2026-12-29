import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setPath } from '../rules/fields';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import type { RuleConfig } from '../rules/types';
import { loadPrefs, loadRules, pinPrefs, pinRules, storePrefs, storeRules } from './settings';
import { fakeStorage } from './testing/fake-storage';

const RULES_4P = 'daidfh.rules.v1.4';
const PREFS = 'daidfh.prefs.v1';
const store = new Map<string, string>();
const put = (key: string, value: unknown) => store.set(key, JSON.stringify(value));
const stored = (key: string) => JSON.parse(store.get(key) ?? 'null') as Record<string, unknown>;

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', fakeStorage(store));
});
afterEach(() => vi.unstubAllGlobals());

/** 標準から 3 項目を変えたルール */
const mine: RuleConfig = {
  ...setPath(setPath(STANDARD_4P, 'minHan', 2), 'extension.targetPoints', 35000),
  timeLimit: { perTurnSec: 10, bankSec: 60 },
};
const without = (x: object, key: string) => Object.fromEntries(Object.entries(x).filter(([k]) => k !== key));

describe('ルールの設定を更新の後も残す', () => {
  it('保存した後に項目が増えたら、増えた項目だけ標準の値にする', () => {
    // 「喰いタン」という項目ができる前に保存したデータに見立てる
    put(RULES_4P, without(mine, 'kuitan'));
    expect(loadRules(4)).toEqual(mine);
  });

  it('入れ子の中の項目が増えたときも同じ', () => {
    put(RULES_4P, { ...mine, extension: without(mine.extension, 'enabled') });
    expect(loadRules(4)).toEqual(mine);
  });

  it('項目がなくなっても、残りの項目は引き継ぐ', () => {
    put(RULES_4P, { ...mine, removed: true });
    expect(loadRules(4)).toEqual(mine);
  });

  it('値の範囲や選択肢が変わって使えなくなった項目だけ標準の値に戻す', () => {
    put(RULES_4P, { ...mine, honbaPoints: 250, openKanDoraTiming: 'removed' });
    expect(loadRules(4)).toEqual(mine);
  });

  it('この版が知らない項目は、設定を変えて保存し直しても消さない', () => {
    put(RULES_4P, { ...mine, added: 1, extension: { ...mine.extension, added: 2 } });
    storeRules(setPath(loadRules(4), 'minHan', 3));
    expect(stored(RULES_4P)).toMatchObject({ minHan: 3, added: 1 });
    expect(stored(RULES_4P)['extension']).toEqual({ ...mine.extension, added: 2 });
  });

  it('持ち時間を「なし」に戻したら、なしのまま残る', () => {
    storeRules(mine);
    storeRules({ ...mine, timeLimit: null });
    expect(loadRules(4).timeLimit).toBeNull();
  });

  it('ルールとして読めないものは標準にする', () => {
    for (const x of ['x', 1, null, [], {}, { players: 5 }, STANDARD_3P]) {
      put(RULES_4P, x);
      expect(loadRules(4)).toEqual(STANDARD_4P);
    }
    store.set(RULES_4P, '{broken');
    expect(loadRules(4)).toEqual(STANDARD_4P);
  });
});

describe('人数と AI の強さを更新の後も残す', () => {
  it('なくなった強さを選んでいた席だけ初期値にする', () => {
    put(PREFS, { players: 3, levels: ['intro', 'removed', 'beginner'] });
    expect(loadPrefs()).toEqual({ players: 3, levels: ['intro', 'advanced', 'beginner'] });
  });

  it('この版が知らない項目は消さない', () => {
    put(PREFS, { players: 3, levels: ['intro', 'intro', 'intro'], added: 1 });
    storePrefs({ players: 4, levels: ['beginner', 'intro', 'intro'] });
    expect(stored(PREFS)).toEqual({ players: 4, levels: ['beginner', 'intro', 'intro'], added: 1 });
  });
});

describe('対局を始めたときの設定を残す', () => {
  it('一度も変えていない設定も保存し、後の更新で初期値が変わっても変わらないようにする', () => {
    pinRules(STANDARD_4P);
    pinPrefs({ players: 4, levels: ['beginner', 'beginner', 'beginner'] });
    expect(stored(RULES_4P)).toEqual(STANDARD_4P);
    expect(loadPrefs().levels).toEqual(['beginner', 'beginner', 'beginner']);
  });

  it('保存してある値は書き換えず、足りない項目だけを足す', () => {
    // ほかのタブで変えた設定を、古い値を持ったままのタブが戻さない
    put(RULES_4P, without(mine, 'kuitan'));
    pinRules({ ...STANDARD_4P, kuitan: false });
    expect(loadRules(4)).toEqual({ ...mine, kuitan: false });
  });
});
