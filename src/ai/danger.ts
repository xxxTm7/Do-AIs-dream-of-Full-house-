import { isOpenMeld } from '../engine/meld';
import { kindOf, NUM_KINDS } from '../engine/tile';
import type { PlayerView } from '../engine/view';

/** 他家1人あたりの脅威の重み。立直 1、3副露以上 0.5、それ以外 0 */
export function threats(view: PlayerView): { seat: number; weight: number }[] {
  const r = view.round!;
  return r.players.flatMap((p, seat) => {
    if (seat === view.seat) return [];
    if (p.riichi) return [{ seat, weight: 1 }];
    if (p.melds.filter(isOpenMeld).length >= 3) return [{ seat, weight: 0.5 }];
    return [];
  });
}

/**
 * 牌の種類ごとの危険度（目安。0 が安全、大きいほど危険）。
 * 見えている情報だけから、現物・筋・壁・字牌の見え枚数で見積もる（model が full のとき）。
 */
export function dangerMap(
  view: PlayerView,
  unseen: readonly number[],
  model: 'genbutsu' | 'full' = 'full',
): number[] {
  const r = view.round!;
  const out = new Array<number>(NUM_KINDS).fill(0);
  for (const { seat, weight } of threats(view)) {
    const discarded = new Set(r.players[seat]!.discards.map((d) => kindOf(d.tile) as number));
    for (let k = 0; k < NUM_KINDS; k++) {
      // 現物だけを見るモデルでは、現物以外はすべて同じ危険度とみなす
      const d = model === 'full' ? tileDanger(k, discarded, unseen) : discarded.has(k) ? 0 : 8;
      out[k]! += weight * d;
    }
  }
  return out;
}

function tileDanger(k: number, genbutsu: ReadonlySet<number>, unseen: readonly number[]): number {
  if (genbutsu.has(k)) return 0;
  if (k >= 27) {
    // 字牌: 残り枚数が少ないほど単騎・シャンポン以外で当たらない
    const left = unseen[k] ?? 0;
    return left === 0 ? 0 : left === 1 ? 1.5 : left === 2 ? 3 : 4.5;
  }
  const n = k % 9; // 0..8
  const base = k - n;
  const has = (m: number) => m >= 0 && m <= 8 && genbutsu.has(base + m);
  // 筋: n の両面待ちは (n-3,n) と (n,n+3) の2通り。両方とも現物の筋で消えていれば安全寄り
  const lowSafe = n - 3 < 0 || has(n - 3);
  const highSafe = n + 3 > 8 || has(n + 3);
  const both = lowSafe && highSafe;
  const one = lowSafe || highSafe;
  // 壁: 隣の牌が見えていなければ（残り0）その側の両面はない
  const noChanceLow = n >= 1 && (unseen[k - 1] ?? 0) === 0;
  const noChanceHigh = n <= 7 && (unseen[k + 1] ?? 0) === 0;
  const terminalish = n === 0 || n === 8;
  if (both || (noChanceLow && noChanceHigh)) return terminalish ? 1 : 2.5;
  if (one || noChanceLow || noChanceHigh) return terminalish ? 3 : 6;
  if (terminalish) return 5;
  if (n === 1 || n === 7) return 8;
  return 10;
}
