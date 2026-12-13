import type { RuleConfig } from '../rules/types';
import type { TileId } from './tile';
import type { DeadWall } from './wall';

export type Seat = 0 | 1 | 2 | 3;
/** 東南西北 */
export type Wind = 0 | 1 | 2 | 3;

export interface Discard {
  tile: TileId;
  tsumogiri: boolean;
}

export interface PlayerRoundState {
  /** ツモ牌を除いた手牌 */
  hand: TileId[];
  /** 直前のツモ牌。手番でなければ null */
  drawn: TileId | null;
  discards: Discard[];
}

/** 局の結果（M1 は点数計算なし。M2a/M2b で拡張する） */
export type RoundResult =
  { type: 'tsumo'; winner: Seat; hand: TileId[]; winningTile: TileId } | { type: 'exhaustiveDraw' };

export type Pending = { kind: 'turn'; seat: Seat } | { kind: 'roundEnd'; result: RoundResult };

/** 局をまたいで引き継ぐ卓の状態 */
export interface TableState {
  roundWind: Wind;
  /** その場の何局目か（0 始まり） */
  roundNumber: number;
  dealer: Seat;
  honba: number;
  riichiSticks: number;
}

export interface RoundState {
  live: TileId[];
  dead: DeadWall;
  /** 公開済みのドラ表示牌の枚数 */
  revealedIndicators: number;
  players: PlayerRoundState[];
  pending: Pending;
}

export interface GameState {
  rules: RuleConfig;
  seed: string;
  scores: number[];
  table: TableState;
  /** 開始した局の通し番号。局ごとの山のシードに使う */
  roundSeq: number;
  round: RoundState | null;
}

export const seatsOf = (rules: Pick<RuleConfig, 'players'>): Seat[] =>
  (rules.players === 3 ? [0, 1, 2] : [0, 1, 2, 3]) as Seat[];

export const nextSeat = (seat: Seat, players: 3 | 4): Seat => ((seat + 1) % players) as Seat;
