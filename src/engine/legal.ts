import type { PlayerAction, SystemAction } from './actions';
import { isAgari } from './hand/agari';
import type { GameState, Seat } from './state';
import { countsOfIds } from './tile';

/** 指定した席が今とれる行動の一覧。手番でなければ空 */
export function legalActions(state: GameState, seat: Seat): PlayerAction[] {
  const round = state.round;
  if (!round || round.pending.kind !== 'turn' || round.pending.seat !== seat) return [];
  const p = round.players[seat];
  if (!p) return [];
  const out: PlayerAction[] = [];
  const all = p.drawn === null ? p.hand : [...p.hand, p.drawn];
  if (p.drawn !== null && isAgari(countsOfIds(all))) out.push({ type: 'tsumo' });
  for (const tile of all) out.push({ type: 'discard', tile });
  return out;
}

export function legalSystemActions(state: GameState): SystemAction[] {
  if (state.round === null || state.round.pending.kind === 'roundEnd') return [{ type: 'startRound' }];
  return [];
}

export function sameAction(a: PlayerAction | SystemAction, b: PlayerAction | SystemAction): boolean {
  if (a.type !== b.type) return false;
  if (a.type === 'discard' && b.type === 'discard') return a.tile === b.tile;
  return true;
}
