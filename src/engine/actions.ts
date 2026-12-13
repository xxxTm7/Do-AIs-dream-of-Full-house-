import type { RoundResult, Seat, TableState } from './state';
import type { TileId } from './tile';

/** 手番のプレイヤーが選ぶ行動（M1 は打牌とツモ和了のみ。M2b で立直・槓・九種九牌・北抜きを追加） */
export type TurnAction = { type: 'discard'; tile: TileId } | { type: 'tsumo' };

export type PlayerAction = TurnAction;

export type SystemAction = { type: 'startRound' };

export type Action = { by: Seat; act: PlayerAction } | { by: 'system'; act: SystemAction };

/**
 * 演出・記録用のイベント。秘匿情報（他家のツモ牌・配牌）を含むものがあるため、
 * プレイヤーや UI に渡す前に view.ts の redactEvent を通す。
 */
export type GameEvent =
  | { type: 'roundStart'; table: TableState; doraIndicators: TileId[] }
  | { type: 'deal'; seat: Seat; hand: TileId[] | null; count: number }
  | { type: 'draw'; seat: Seat; tile: TileId | null }
  | { type: 'discard'; seat: Seat; tile: TileId; tsumogiri: boolean }
  | { type: 'roundEnd'; result: RoundResult };
