import { asKind, NUM_KINDS, type TileKind } from '../tile';
import { isAgari } from './agari';

/**
 * 待ちの種類（3n+1 枚の手牌に対して）。
 * 自分の手牌で4枚使い切っている種類は物理的に引けないので含めない（純カラの扱いは M2b で決める）。
 */
export function waits(counts: readonly number[], meldCount = 0): TileKind[] {
  const c = [...counts];
  const out: TileKind[] = [];
  for (let k = 0; k < NUM_KINDS; k++) {
    if ((c[k] ?? 0) >= 4) continue;
    c[k]!++;
    if (isAgari(c, meldCount)) out.push(asKind(k));
    c[k]!--;
  }
  return out;
}
