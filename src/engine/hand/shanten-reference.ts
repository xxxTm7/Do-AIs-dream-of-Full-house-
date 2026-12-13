import { NUM_KINDS } from '../tile';

/** 高速化前の素朴な実装。テストで突き合わせるためだけに残す */
export function shantenNormalReference(counts: readonly number[], meldCount = 0): number {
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
