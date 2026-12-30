import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_DISPLAY, loadDisplay, pinDisplay, storeDisplay, type DisplaySettings } from './display';
import { fakeStorage } from './testing/fake-storage';

const KEY = 'daidfh.display.v1';
const store = new Map<string, string>();
const put = (value: unknown) => store.set(KEY, JSON.stringify(value));
const stored = () => JSON.parse(store.get(KEY) ?? 'null') as Record<string, unknown>;

beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', fakeStorage(store));
});
afterEach(() => vi.unstubAllGlobals());

const mine: DisplaySettings = {
  theme: 'chun',
  effects: 'off',
  motion: 'short',
  sound: false,
  volume: 0.25,
  aiSpeed: 'fast',
  showWaits: false,
  autoSort: false,
  table: 'flat',
};

describe('表示の設定を更新の後も残す', () => {
  it('保存して読み戻すと同じになる', () => {
    storeDisplay(mine);
    expect(loadDisplay()).toEqual(mine);
  });

  it('足りない項目と使えない値だけ初期値にする', () => {
    put({ ...mine, theme: 'removed', volume: 'loud', table: undefined });
    expect(loadDisplay()).toEqual({
      ...mine,
      theme: DEFAULT_DISPLAY.theme,
      volume: DEFAULT_DISPLAY.volume,
      table: DEFAULT_DISPLAY.table,
    });
  });

  it('音量は 0〜1 に収める', () => {
    put({ ...mine, volume: 3 });
    expect(loadDisplay().volume).toBe(1);
  });

  it('読めないものは初期値にする', () => {
    expect(loadDisplay()).toEqual(DEFAULT_DISPLAY);
    for (const x of ['x', null, []]) {
      put(x);
      expect(loadDisplay()).toEqual(DEFAULT_DISPLAY);
    }
  });

  it('この版が知らない項目は、保存し直しても消さない', () => {
    put({ ...mine, added: 1 });
    storeDisplay({ ...loadDisplay(), sound: true });
    expect(stored()).toEqual({ ...mine, sound: true, added: 1 });
  });

  it('対局を始めたときに、保存していない項目だけを足す', () => {
    pinDisplay(DEFAULT_DISPLAY);
    expect(stored()).toEqual(DEFAULT_DISPLAY);
    put({ volume: 0.25 });
    pinDisplay({ ...DEFAULT_DISPLAY, volume: 0.6 });
    expect(stored()).toEqual({ ...DEFAULT_DISPLAY, volume: 0.25 });
  });
});
