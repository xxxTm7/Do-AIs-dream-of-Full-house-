import { NUM_KINDS, YAOCHU_KINDS } from '../tile';

/**
 * シャンテン数。和了形は -1、テンパイは 0。
 * counts は種類ごとの枚数（長さ34）、meldCount は副露（暗槓含む）の数。
 * 手牌枚数は 3n+1 または 3n+2（n = 4 - meldCount）を想定する。
 */
export function shanten(counts: readonly number[], meldCount = 0): number {
  let best = shantenNormal(counts, meldCount);
  if (meldCount === 0) {
    best = Math.min(best, shantenChiitoi(counts), shantenKokushi(counts));
  }
  return best;
}

export function shantenChiitoi(counts: readonly number[]): number {
  let pairs = 0;
  let kinds = 0;
  for (let k = 0; k < NUM_KINDS; k++) {
    const c = counts[k] ?? 0;
    if (c >= 1) kinds++;
    if (c >= 2) pairs++;
  }
  // 同じ牌4枚は2対子と数えない。種類が7未満なら不足分だけ余計にかかる
  return 6 - pairs + Math.max(0, 7 - kinds);
}

export function shantenKokushi(counts: readonly number[]): number {
  let kinds = 0;
  let hasPair = false;
  for (const k of YAOCHU_KINDS) {
    const c = counts[k] ?? 0;
    if (c >= 1) kinds++;
    if (c >= 2) hasPair = true;
  }
  return 13 - kinds - (hasPair ? 1 : 0);
}

/**
 * 4面子1雀頭の形に対するシャンテン数。
 * 色（萬・筒・索・字）ごとに「面子数 m・雀頭の有無 p → 取れる塔子数の最大」を求めてキャッシュし、
 * 4色を合成する。塔子数が多いほどシャンテン数は小さくなる（単調）ので、各色で最大を取れば十分。
 */
export function shantenNormal(counts: readonly number[], meldCount = 0): number {
  // acc[p * 5 + m] = 合計の塔子数の最大（-1 は不可能）
  let acc = new Int8Array(10).fill(-1);
  acc[0] = 0;
  for (let g = 0; g < 4; g++) {
    const table = groupTable(counts, g);
    const next = new Int8Array(10).fill(-1);
    for (let p1 = 0; p1 < 2; p1++) {
      for (let m1 = 0; m1 <= 4; m1++) {
        const a = acc[p1 * 5 + m1]!;
        if (a < 0) continue;
        for (let p2 = 0; p1 + p2 < 2; p2++) {
          for (let m2 = 0; m1 + m2 <= 4; m2++) {
            const b = table[p2 * 5 + m2]!;
            if (b < 0) continue;
            const idx = (p1 + p2) * 5 + m1 + m2;
            const t = Math.min(a + b, 8);
            if (t > next[idx]!) next[idx] = t;
          }
        }
      }
    }
    acc = next;
  }
  let best = 8;
  for (let p = 0; p < 2; p++) {
    for (let m = 0; m + meldCount <= 4; m++) {
      const t = acc[p * 5 + m]!;
      if (t < 0) continue;
      const mentsu = m + meldCount;
      const s = 8 - 2 * mentsu - Math.min(t, 4 - mentsu) - p;
      if (s < best) best = s;
    }
  }
  return best;
}

const GROUP_CACHE_LIMIT = 200_000;
const groupCache = new Map<number, Int8Array>();

/** 色 g（0..2 が数牌、3 が字牌）の枚数パターンに対する表 */
function groupTable(counts: readonly number[], g: number): Int8Array {
  const start = g * 9;
  const len = g === 3 ? 7 : 9;
  let key = 0;
  for (let i = 0; i < len; i++) key = key * 5 + (counts[start + i] ?? 0);
  if (g === 3) key += 1953125; // 5^9。数牌のキーと重ならないようにずらす
  let table = groupCache.get(key);
  if (!table) {
    table = computeGroup(counts.slice(start, start + len), g < 3);
    // メモリを使いすぎないよう、上限を超えたら捨てる（結果は変わらない）
    if (groupCache.size >= GROUP_CACHE_LIMIT) groupCache.clear();
    groupCache.set(key, table);
  }
  return table;
}

function computeGroup(c: number[], isSuit: boolean): Int8Array {
  const out = new Int8Array(10).fill(-1);
  const n = c.length;
  const search = (i: number, m: number, t: number, p: number): void => {
    while (i < n && c[i] === 0) i++;
    if (i >= n) {
      if (m <= 4) {
        const idx = p * 5 + m;
        if (t > out[idx]!) out[idx] = t;
      }
      return;
    }
    const ci = c[i]!;
    if (ci >= 3) {
      c[i] = ci - 3;
      search(i, m + 1, t, p);
      c[i] = ci;
    }
    if (isSuit && i + 2 < n && c[i + 1]! > 0 && c[i + 2]! > 0) {
      c[i]!--;
      c[i + 1]!--;
      c[i + 2]!--;
      search(i, m + 1, t, p);
      c[i]!++;
      c[i + 1]!++;
      c[i + 2]!++;
    }
    if (ci >= 2) {
      c[i] = ci - 2;
      if (p === 0) search(i, m, t, 1);
      search(i, m, t + 1, p);
      c[i] = ci;
    }
    if (isSuit && i + 1 < n && c[i + 1]! > 0) {
      c[i]!--;
      c[i + 1]!--;
      search(i, m, t + 1, p);
      c[i]!++;
      c[i + 1]!++;
    }
    if (isSuit && i + 2 < n && c[i + 2]! > 0) {
      c[i]!--;
      c[i + 2]!--;
      search(i, m, t + 1, p);
      c[i]!++;
      c[i + 2]!++;
    }
    c[i] = 0;
    search(i + 1, m, t, p);
    c[i] = ci;
  };
  search(0, 0, 0, 0);
  return out;
}
