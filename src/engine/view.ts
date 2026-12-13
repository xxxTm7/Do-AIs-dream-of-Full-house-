import type { RuleConfig } from '../rules/types';
import type { GameEvent } from './actions';
import type { Discard, GameState, RoundResult, Seat, TableState } from './state';
import type { TileId } from './tile';

/** ある席から見える情報。AI と UI はこれだけを受け取る */
export interface PlayerView {
  seat: Seat;
  rules: RuleConfig;
  scores: number[];
  table: TableState;
  round: {
    wallRemaining: number;
    doraIndicators: TileId[];
    myHand: TileId[];
    myDrawn: TileId | null;
    players: { discards: Discard[]; handCount: number; hasDrawn: boolean }[];
    pending: { kind: 'turn'; seat: Seat } | { kind: 'roundEnd'; result: RoundResult };
  } | null;
}

export function toPlayerView(state: GameState, seat: Seat): PlayerView {
  const r = state.round;
  return structuredClone({
    seat,
    rules: state.rules,
    scores: state.scores,
    table: state.table,
    round: r && {
      wallRemaining: r.live.length,
      doraIndicators: r.dead.indicators.slice(0, r.revealedIndicators),
      myHand: r.players[seat]!.hand,
      myDrawn: r.players[seat]!.drawn,
      players: r.players.map((p) => ({
        discards: p.discards,
        handCount: p.hand.length,
        hasDrawn: p.drawn !== null,
      })),
      pending: r.pending,
    },
  });
}

/** 指定した席に見せてよい形にイベントを伏せる */
export function redactEvent(ev: GameEvent, viewer: Seat): GameEvent {
  switch (ev.type) {
    case 'draw':
      return ev.seat === viewer ? ev : { ...ev, tile: null };
    case 'deal':
      return ev.seat === viewer ? ev : { ...ev, hand: null };
    default:
      return ev;
  }
}
