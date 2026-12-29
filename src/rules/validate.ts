import { STANDARD_3P, STANDARD_4P } from './presets';
import { getPath, rangeErrors, setPath } from './fields';
import type { RuleConfig } from './types';

/**
 * 外部から来たルール（保存データ・JSON 読み込み）の構造を検査する。
 * 既定のプリセットと同じキー・同じ型であることと、値の範囲（fields.ts）を確かめる。知らないキーは拒否する。
 */
export function parseRules(x: unknown): RuleConfig | null {
  return checkRules(x).rules;
}

/** 形と値の範囲を検査し、問題があれば理由を返す */
export function checkRules(
  x: unknown,
): { rules: RuleConfig; errors: [] } | { rules: null; errors: string[] } {
  if (!isPlainObject(x)) return { rules: null, errors: ['ルールの形式が正しくありません'] };
  const players = x['players'];
  if (players !== 3 && players !== 4) return { rules: null, errors: ['人数は3か4にしてください'] };
  const template = players === 3 ? STANDARD_3P : STANDARD_4P;
  if (!sameShape(x, template, NULLABLE)) {
    return { rules: null, errors: ['項目の名前か型が正しくありません（知らない項目・足りない項目を含む）'] };
  }
  const rules = structuredClone(x) as unknown as RuleConfig;
  const errors = rangeErrors(rules);
  return errors.length === 0 ? { rules, errors: [] } : { rules: null, errors };
}

/**
 * 保存してあるルール（設定・牌譜）を今の形に直す。更新で項目が増減したり値の範囲が変わったりしても全体は捨てず、
 * 1 項目ずつ確かめて、足りない項目と使えない値だけを標準の値にする。人数が分からなければ null
 */
export function restoreRules(x: unknown): RuleConfig | null {
  const whole = parseRules(x);
  if (whole || !isPlainObject(x)) return whole;
  const players = x['players'];
  if (players !== 3 && players !== 4) return null;
  let rules: RuleConfig = structuredClone(players === 3 ? STANDARD_3P : STANDARD_4P);
  const take = (path: string, value: unknown): void => {
    rules = parseRules(setPath(rules, path, value)) ?? rules;
  };
  const restore = (path: string, value: unknown): void => {
    const now = getPath(rules, path);
    if (now === undefined) return; // この版にない項目
    const form = now ?? NULLABLE[path];
    if (!isPlainObject(form) || !isPlainObject(value)) return take(path, value);
    if (now === null) take(path, form);
    for (const [k, v] of Object.entries(value)) restore(`${path}.${k}`, v);
  };
  for (const [k, v] of Object.entries(x)) restore(k, v);
  return rules;
}

/** null を取りうるキー（その場合の形の見本） */
const NULLABLE: Record<string, unknown> = {
  sanma: STANDARD_3P.sanma,
  timeLimit: { perTurnSec: 5, bankSec: 20 },
};

export function isPlainObject(x: unknown): x is Record<string, unknown> {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
  const proto = Object.getPrototypeOf(x) as unknown;
  return proto === Object.prototype || proto === null;
}

/** base に over を重ねる。両方にある項目は over の値にし、入れ子の中も 1 項目ずつ重ねる */
export function overlay(base: unknown, over: unknown): unknown {
  if (!isPlainObject(base) || !isPlainObject(over)) return over;
  const merged = Object.entries(over).map(([k, v]) => [k, Object.hasOwn(base, k) ? overlay(base[k], v) : v]);
  return { ...base, ...(Object.fromEntries(merged) as object) };
}

function sameShape(x: unknown, t: unknown, nullable: Record<string, unknown>): boolean {
  if (t === null) return x === null;
  if (Array.isArray(t)) {
    return (
      Array.isArray(x) && x.length <= 8 && x.every((v) => typeof v === typeof t[0] && isFiniteIfNumber(v))
    );
  }
  if (typeof t === 'object') {
    if (!isPlainObject(x)) return false;
    const tKeys = Object.keys(t);
    const xKeys = Object.keys(x);
    if (xKeys.length !== tKeys.length || xKeys.some((k) => !Object.hasOwn(t, k))) return false;
    return tKeys.every((k) => {
      const tv = (t as Record<string, unknown>)[k];
      const xv = x[k];
      if (xv === null && k in nullable) return true;
      if (tv === null && k in nullable) return sameShape(xv, nullable[k], {});
      return sameShape(xv, tv, nullable);
    });
  }
  return typeof x === typeof t && isFiniteIfNumber(x);
}

const isFiniteIfNumber = (v: unknown): boolean => typeof v !== 'number' || Number.isFinite(v);
