import type { PlayerAction } from '../actions';
import { allHandTiles } from '../analysis';
import { shanten } from '../hand/shanten';
import { legalActions } from '../legal';
import type { Rng } from '../rng';
import type { GameState, Seat } from '../state';
import { countsOfIds } from '../tile';

/**
 * テスト用の単純ボット（engine のテスト専用。AI は src/ai）。
 * 和了できればする。鳴かない。シャンテン数が最小になる牌を捨てる。
 */
export function simpleBotAction(state: GameState, seat: Seat): PlayerAction {
  const legal = legalActions(state, seat);
  const win = legal.find((a) => a.type === 'tsumo' || a.type === 'ron');
  if (win) return win;
  if (legal.some((a) => a.type === 'yame')) return { type: 'yame' };
  if (legal.some((a) => a.type === 'pass')) return { type: 'pass' };
  return bestDiscard(state, seat, legal);
}

function bestDiscard(state: GameState, seat: Seat, legal: PlayerAction[]): PlayerAction {
  const p = state.round!.players[seat]!;
  const all = allHandTiles(p);
  let best: PlayerAction | undefined;
  let bestShanten = Infinity;
  const tried = new Set<number>();
  for (const a of legal) {
    if (a.type !== 'discard' || a.riichi) continue;
    if (tried.has(a.tile >> 2)) continue;
    tried.add(a.tile >> 2);
    const s = shanten(countsOfIds(all.filter((t) => t !== a.tile)), p.melds.length);
    if (s < bestShanten) {
      bestShanten = s;
      best = a;
    }
  }
  if (!best) throw new Error(`打牌候補がない: ${JSON.stringify(legal)}`);
  return best;
}

/**
 * いろいろな経路を通すためのボット。和了・立直・北抜きは必ず、鳴きと槓は確率で選ぶ。
 */
export function chaosBotAction(state: GameState, seat: Seat, rng: Rng): PlayerAction {
  const legal = legalActions(state, seat);
  const pick = (type: PlayerAction['type']) => legal.filter((a) => a.type === type);
  const win = legal.find((a) => a.type === 'tsumo' || a.type === 'ron');
  if (win) return win;
  if (pick('yame').length > 0) return rng.nextInt(2) === 0 ? { type: 'yame' } : { type: 'continue' };
  if (pick('kyuushu').length > 0 && rng.nextInt(2) === 0) return { type: 'kyuushu' };
  if (pick('kita').length > 0) return { type: 'kita' };
  const kans = [...pick('ankan'), ...pick('kakan'), ...pick('minkan')];
  if (kans.length > 0 && rng.nextInt(2) === 0) return kans[rng.nextInt(kans.length)]!;
  const calls = [...pick('pon'), ...pick('chi')];
  if (calls.length > 0 && rng.nextInt(3) === 0) return calls[rng.nextInt(calls.length)]!;
  if (pick('pass').length > 0) return { type: 'pass' };
  const riichi = legal.filter((a) => a.type === 'discard' && a.riichi);
  if (riichi.length > 0) return riichi[rng.nextInt(riichi.length)]!;
  return bestDiscard(state, seat, legal);
}
