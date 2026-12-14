import type { RuleConfig } from '../rules/types';
import type { GameEvent } from './actions';
import type { Meld } from './meld';
import type { ClaimSource, Discard, GameResult, GameState, RoundResult, Seat, TableState } from './state';
import type { TileId } from './tile';

export type ViewPending =
  | { kind: 'startRound' }
  | { kind: 'turn'; seat: Seat; afterCall: boolean }
  | { kind: 'claim'; tile: TileId; from: Seat; source: ClaimSource; awaitingMe: boolean }
  | { kind: 'yame'; seat: Seat }
  | { kind: 'roundEnd'; result: RoundResult; gameOver: boolean }
  | { kind: 'gameEnd'; result: GameResult };

export interface PublicPlayer {
  discards: Discard[];
  melds: Meld[];
  kita: TileId[];
  riichi: boolean;
  handCount: number;
  hasDrawn: boolean;
}

/** ある席から見える情報。AI と UI はこれだけを受け取る */
export interface PlayerView {
  seat: Seat;
  rules: RuleConfig;
  scores: number[];
  table: TableState;
  extension: boolean;
  pending: ViewPending;
  round: {
    dice: [number, number];
    wallRemaining: number;
    rinshanRemaining: number;
    kanCount: number;
    doraIndicators: TileId[];
    myHand: TileId[];
    myDrawn: TileId | null;
    myFuriten: { temporary: boolean; riichi: boolean };
    players: PublicPlayer[];
  } | null;
}

export function toPlayerView(state: GameState, seat: Seat): PlayerView {
  const r = state.round;
  const p = state.pending;
  let pending: ViewPending;
  if (p.kind === 'claim') {
    pending = {
      kind: 'claim',
      tile: p.tile,
      from: p.from,
      source: p.source,
      awaitingMe: p.responders.includes(seat) && !p.responses.some((x) => x.seat === seat),
    };
  } else {
    pending = p;
  }
  const me = r?.players[seat];
  return structuredClone({
    seat,
    rules: state.rules,
    scores: state.scores,
    table: state.table,
    extension: state.extension,
    pending,
    round:
      r && me
        ? {
            dice: r.dice,
            wallRemaining: r.live.length,
            rinshanRemaining: r.dead.rinshan.length,
            kanCount: r.kans.length,
            doraIndicators: r.dead.indicators.slice(0, r.revealedIndicators),
            myHand: me.hand,
            myDrawn: me.drawn,
            myFuriten: { temporary: me.temporaryFuriten, riichi: me.riichiFuriten },
            players: r.players.map((q) => ({
              discards: q.discards,
              melds: q.melds,
              kita: q.kita,
              riichi: q.riichi !== null,
              handCount: q.hand.length,
              hasDrawn: q.drawn !== null,
            })),
          }
        : null,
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
