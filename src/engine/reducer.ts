import type { Action, GameEvent, PlayerAction } from './actions';
import { IllegalActionError } from './errors';
import { legalActions, legalSystemActions, sameAction } from './legal';
import {
  nextSeat,
  seatsOf,
  type GameState,
  type PlayerRoundState,
  type RoundState,
  type Seat,
} from './state';
import type { TileId } from './tile';
import { createWall } from './wall';

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}

const HAND_SIZE = 13;

/**
 * 状態遷移。入力の state は変更せず、新しい state を返す。
 * 不正な行動は IllegalActionError を投げる（runner は事前に legalActions で検証する）。
 */
export function apply(state: GameState, action: Action): ApplyResult {
  const s = structuredClone(state);
  const events: GameEvent[] = [];
  if (action.by === 'system') {
    if (!legalSystemActions(s).some((a) => sameAction(a, action.act))) {
      throw new IllegalActionError(`今は実行できないシステム行動: ${action.act.type}`);
    }
    startRound(s, events);
  } else {
    if (!legalActions(s, action.by).some((a) => sameAction(a, action.act))) {
      throw new IllegalActionError(`席${action.by}の不正な行動: ${JSON.stringify(action.act)}`);
    }
    applyPlayerAction(s, action.by, action.act, events);
  }
  return { state: s, events };
}

function startRound(s: GameState, events: GameEvent[]): void {
  const seats = seatsOf(s.rules);
  const wall = createWall(`${s.seed}#${s.roundSeq}`, s.rules);
  s.roundSeq += 1;
  const players: PlayerRoundState[] = seats.map(() => ({ hand: [], drawn: null, discards: [] }));
  const round: RoundState = {
    live: wall.live,
    dead: wall.dead,
    revealedIndicators: 1,
    players,
    pending: { kind: 'turn', seat: s.table.dealer },
  };
  // 親から順に 4枚×3巡、その後1枚ずつ
  const order = seats.map((_, i) => ((s.table.dealer + i) % seats.length) as Seat);
  for (let lap = 0; lap < 3; lap++) {
    for (const seat of order) players[seat]!.hand.push(...takeLive(round, 4));
  }
  for (const seat of order) players[seat]!.hand.push(...takeLive(round, 1));

  s.round = round;
  events.push({
    type: 'roundStart',
    table: { ...s.table },
    doraIndicators: round.dead.indicators.slice(0, round.revealedIndicators),
  });
  for (const seat of order) {
    events.push({ type: 'deal', seat, hand: [...players[seat]!.hand], count: HAND_SIZE });
  }
  draw(s, s.table.dealer, events);
}

function applyPlayerAction(s: GameState, seat: Seat, act: PlayerAction, events: GameEvent[]): void {
  const round = s.round!;
  const p = round.players[seat]!;
  switch (act.type) {
    case 'tsumo': {
      const winningTile = p.drawn!;
      const hand = [...p.hand, winningTile];
      round.pending = { kind: 'roundEnd', result: { type: 'tsumo', winner: seat, hand, winningTile } };
      events.push({ type: 'roundEnd', result: round.pending.result });
      return;
    }
    case 'discard': {
      const tsumogiri = act.tile === p.drawn;
      const all: TileId[] = p.drawn === null ? p.hand : [...p.hand, p.drawn];
      p.hand = all.filter((t) => t !== act.tile);
      p.drawn = null;
      p.discards.push({ tile: act.tile, tsumogiri });
      events.push({ type: 'discard', seat, tile: act.tile, tsumogiri });
      // 鳴き・ロンは M2b。M1 では次の席がそのままツモる
      draw(s, nextSeat(seat, s.rules.players), events);
      return;
    }
  }
}

/** ツモ。山が尽きていれば荒牌流局 */
function draw(s: GameState, seat: Seat, events: GameEvent[]): void {
  const round = s.round!;
  const tile = round.live.shift();
  if (tile === undefined) {
    round.pending = { kind: 'roundEnd', result: { type: 'exhaustiveDraw' } };
    events.push({ type: 'roundEnd', result: round.pending.result });
    return;
  }
  round.players[seat]!.drawn = tile;
  round.pending = { kind: 'turn', seat };
  events.push({ type: 'draw', seat, tile });
}

function takeLive(round: RoundState, n: number): TileId[] {
  if (round.live.length < n) throw new Error('配牌中に山が尽きた');
  return round.live.splice(0, n);
}
