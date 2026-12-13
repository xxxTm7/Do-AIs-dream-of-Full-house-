import { STANDARD_3P, STANDARD_4P } from './presets';
import type { RuleConfig } from './types';

/**
 * 外部から来たルール（保存データ・JSON 読み込み）の構造を検査する。
 * 既定のプリセットと同じキー・同じ型であることだけを確かめ、知らないキーは拒否する。
 * 値の範囲の検査は M6 で追加する。
 */
export function parseRules(x: unknown): RuleConfig | null {
  if (!isPlainObject(x)) return null;
  const players = x['players'];
  if (players !== 3 && players !== 4) return null;
  const template = players === 3 ? STANDARD_3P : STANDARD_4P;
  return sameShape(x, template, NULLABLE) ? (structuredClone(x) as unknown as RuleConfig) : null;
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
