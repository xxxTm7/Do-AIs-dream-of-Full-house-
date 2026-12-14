import type { DrawReason, GameResult, RoundResult, Seat, TableState } from './state';
import type { Meld } from './meld';
import type { TileId, TileKind } from './tile';

export type TurnAction =
  | { type: 'discard'; tile: TileId; riichi?: boolean }
  | { type: 'tsumo' }
  | { type: 'ankan'; kind: TileKind }
  | { type: 'kakan'; tile: TileId }
  | { type: 'kita' }
  | { type: 'kyuushu' };

export type ClaimAction =
  | { type: 'ron' }
  | { type: 'pon'; tiles: [TileId, TileId] }
  | { type: 'chi'; tiles: [TileId, TileId] }
  | { type: 'minkan' }
  | { type: 'pass' };

/** オーラスの親のアガリやめ・テンパイやめの選択 */
export type YameAction = { type: 'yame' } | { type: 'continue' };

export type PlayerAction = TurnAction | ClaimAction | YameAction;

export type SystemAction = { type: 'startRound' } | { type: 'nextRound' };

export type Action = { by: Seat; act: PlayerAction } | { by: 'system'; act: SystemAction };

/**
 * 演出・記録用のイベント。秘匿情報（他家のツモ牌・配牌）を含むものがあるため、
 * プレイヤーや UI に渡す前に view.ts の redactEvent を通す。
 */
export type GameEvent =
  | {
      type: 'roundStart';
      table: TableState;
      doraIndicators: TileId[];
      scores: number[];
      dice: [number, number];
    }
  | { type: 'deal'; seat: Seat; hand: TileId[] | null; count: number }
  | { type: 'draw'; seat: Seat; tile: TileId | null; rinshan: boolean }
  | { type: 'discard'; seat: Seat; tile: TileId; tsumogiri: boolean; riichi: boolean }
  | { type: 'call'; seat: Seat; meld: Meld }
  | { type: 'kita'; seat: Seat; tile: TileId }
  | { type: 'doraRevealed'; indicator: TileId }
  | { type: 'riichiAccepted'; seat: Seat; scores: number[]; riichiSticks: number }
  | { type: 'roundEnd'; result: RoundResult; scores: number[] }
  | { type: 'abortiveDraw'; reason: DrawReason }
  | { type: 'gameEnd'; result: GameResult };
