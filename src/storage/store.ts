/**
 * localStorage の読み書き。使えないとき・容量が足りないときも例外は出さない（保存できなくても対局は続けられる）。
 *
 * 保存データは更新（デプロイ）のあとも、次の版が同じ鍵で読む。形を変えるときの決まりは docs/design.md の「保存データ」。
 */
import { isPlainObject, overlay } from '../rules/validate';

/** 保存データの鍵。足したら testing/sample.ts でも保存する（見本があることを samples.test.ts が確かめる） */
export const KEYS = [
  'daidfh.rules.v1.4',
  'daidfh.rules.v1.3',
  'daidfh.prefs.v1',
  'daidfh.display.v1',
  'daidfh.stats.v1',
  'daidfh.games.v1',
  'daidfh.save.v1',
] as const;
export type StoredKey = (typeof KEYS)[number];

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** 保存した値。ない・読めないときは null */
export function readJson(key: StoredKey): unknown {
  try {
    return JSON.parse(storage()?.getItem(key) ?? 'null') as unknown;
  } catch {
    return null;
  }
}

/** 丸ごと書き換える。書けなければ false */
export function writeJson(key: StoredKey, value: unknown): boolean {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

/** 保存してある項目に重ねて書く。この版が知らない項目（より新しい版が足したもの）は残す */
export function mergeJson(key: StoredKey, value: object): boolean {
  return writeJson(key, overlay(readJson(key), value));
}

/** まだ保存していない項目だけを書き足す */
export function fillJson(key: StoredKey, value: object): boolean {
  const saved = readJson(key);
  return writeJson(key, isPlainObject(saved) ? overlay(value, saved) : value);
}

export function removeKey(key: StoredKey): void {
  try {
    storage()?.removeItem(key);
  } catch {
    /* 消せなくても続ける */
  }
}
