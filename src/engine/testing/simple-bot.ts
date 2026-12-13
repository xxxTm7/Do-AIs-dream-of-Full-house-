import type { PlayerAction } from '../actions';
import { shanten } from '../hand/shanten';
import { legalActions } from '../legal';
import type { GameState, Seat } from '../state';
import { countsOfIds } from '../tile';

/**
 * テスト用の単純ボット: ツモ和了できればする。そうでなければシャンテン数が最小になる牌を捨てる。
 * M3 の初級 AI とは別物（engine のテスト専用）。
 */
export function simpleBotAction(state: GameState, seat: Seat): PlayerAction {
  const legal = legalActions(state, seat);
  const tsumo = legal.find((a) => a.type === 'tsumo');
  if (tsumo) return tsumo;
  const p = state.round!.players[seat]!;
  const all = p.drawn === null ? p.hand : [...p.hand, p.drawn];
  let best: PlayerAction | undefined;
  let bestShanten = Infinity;
  const tried = new Set<number>();
  for (const a of legal) {
    if (a.type !== 'discard') continue;
    // 同じ種類の牌は結果が同じなので1回だけ評価する
    if (tried.has(a.tile >> 2)) continue;
    tried.add(a.tile >> 2);
    const s = shanten(countsOfIds(all.filter((t) => t !== a.tile)));
    if (s < bestShanten) {
      bestShanten = s;
      best = a;
    }
  }
  if (!best) throw new Error('打牌候補がない');
  return best;
}
