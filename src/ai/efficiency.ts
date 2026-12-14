import { shanten } from '../engine/hand/shanten';
import { NUM_KINDS } from '../engine/tile';

/** 思考量の上限。シャンテン数を1回計算するごとに1つ使う */
export class Budget {
  used = 0;
  constructor(readonly limit: number) {}
  get exhausted(): boolean {
    return this.used >= this.limit;
  }
  shanten(counts: readonly number[], meldCount: number): number {
    this.used++;
    return shanten(counts, meldCount);
  }
}

/**
 * 受け入れ枚数。counts は 3n+1 枚の手。シャンテン数が下がる牌の、見えていない枚数の合計。
 * 上限に達したら、そこまでの合計を返す。
 */
export function ukeire(
  counts: number[],
  meldCount: number,
  unseen: readonly number[],
  budget: Budget,
  base = budget.shanten(counts, meldCount),
): { shanten: number; count: number; kinds: number[] } {
  let count = 0;
  const kinds: number[] = [];
  for (let k = 0; k < NUM_KINDS; k++) {
    const u = unseen[k] ?? 0;
    if (u === 0 || counts[k]! >= 4) continue;
    if (budget.exhausted) break;
    counts[k]!++;
    const s = budget.shanten(counts, meldCount);
    counts[k]!--;
    if (s < base) {
      count += u;
      kinds.push(k);
    }
  }
  return { shanten: base, count, kinds };
}
