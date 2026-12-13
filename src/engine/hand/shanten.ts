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

/** 4面子1雀頭の形に対するシャンテン数 */
export function shantenNormal(counts: readonly number[], meldCount = 0): number {
  const c = [...counts];
  let best = 8;

  const search = (start: number, mentsu: number, taatsu: number, hasPair: boolean): void => {
    let i = start;
    while (i < NUM_KINDS && (c[i] ?? 0) === 0) i++;
    if (i >= NUM_KINDS) {
      const usable = Math.min(taatsu, 4 - mentsu);
      const s = 8 - 2 * mentsu - usable - (hasPair ? 1 : 0);
      if (s < best) best = s;
      return;
    }
    const ci = c[i] ?? 0;
    const isSuit = i < 27;
    const pos = i % 9;

    // 面子
    if (ci >= 3) {
      c[i] = ci - 3;
      search(i, mentsu + 1, taatsu, hasPair);
      c[i] = ci;
    }
    if (isSuit && pos <= 6 && (c[i + 1] ?? 0) > 0 && (c[i + 2] ?? 0) > 0) {
      c[i]!--;
      c[i + 1]!--;
      c[i + 2]!--;
      search(i, mentsu + 1, taatsu, hasPair);
      c[i]!++;
      c[i + 1]!++;
      c[i + 2]!++;
    }
    // 塔子（面子＋塔子が4を超える分は数えないので、それ以上は探索しない）
    if (mentsu + taatsu < 4) {
      if (ci >= 2) {
        c[i] = ci - 2;
        search(i, mentsu, taatsu + 1, hasPair);
        c[i] = ci;
      }
      if (isSuit && pos <= 7 && (c[i + 1] ?? 0) > 0) {
        c[i]!--;
        c[i + 1]!--;
        search(i, mentsu, taatsu + 1, hasPair);
        c[i]!++;
        c[i + 1]!++;
      }
      if (isSuit && pos <= 6 && (c[i + 2] ?? 0) > 0) {
        c[i]!--;
        c[i + 2]!--;
        search(i, mentsu, taatsu + 1, hasPair);
        c[i]!++;
        c[i + 2]!++;
      }
    }
    // この牌を孤立牌として捨てる
    c[i] = 0;
    search(i + 1, mentsu, taatsu, hasPair);
    c[i] = ci;
  };

  // 雀頭なし
  search(0, meldCount, 0, false);
  // 各種類を雀頭として固定
  for (let k = 0; k < NUM_KINDS; k++) {
    if ((c[k] ?? 0) >= 2) {
      c[k]! -= 2;
      search(0, meldCount, 0, true);
      c[k]! += 2;
    }
  }
  return best;
}
