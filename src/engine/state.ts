import type { RuleConfig } from '../rules/types';
import type { ClaimAction } from './actions';
import type { ScoreResult } from './hand/score';
import type { Meld } from './meld';
import type { TileId, TileKind } from './tile';
import type { DeadWall } from './wall';

export type Seat = 0 | 1 | 2 | 3;
/** 東南西北 */
export type Wind = 0 | 1 | 2 | 3;

export interface Discard {
  tile: TileId;
  tsumogiri: boolean;
  /** この打牌で立直を宣言した */
  riichi: boolean;
  /** 鳴かれた（またはロンされた）場合、その席 */
  calledBy?: Seat;
}

export interface RiichiState {
  double: boolean;
  /** 一発の権利が残っている */
  ippatsu: boolean;
  /** 宣言牌が通って立直棒を出し終えた */
  accepted: boolean;
}

export interface PlayerRoundState {
  /** ツモ牌を除いた手牌 */
  hand: TileId[];
  /** 直前のツモ牌。なければ null */
  drawn: TileId | null;
  melds: Meld[];
  discards: Discard[];
  /** 三麻の抜き北 */
  kita: TileId[];
  riichi: RiichiState | null;
  /** 見逃しによる同巡内フリテン（自分の打牌で解除） */
  temporaryFuriten: boolean;
  /** 立直後の見逃しによる永続フリテン */
  riichiFuriten: boolean;
  /** 鳴いた直後に捨てられない牌の種類（食い替え禁止） */
  kuikae: TileKind[];
  /** 責任払いの対象（大三元・大四喜を確定させた鳴きの相手） */
  pao: { daisangen?: Seat; daisuushii?: Seat };
}

export type DrawReason = 'exhaustive' | 'kyuushu' | 'suufon' | 'suukaikan' | 'suuchaRiichi' | 'sanchahou';

export interface WinRecord {
  winner: Seat;
  /** ツモなら null */
  loser: Seat | null;
  hand: TileId[];
  melds: Meld[];
  winningTile: TileId;
  score: ScoreResult;
  uraIndicators: TileId[];
  pao: Seat | null;
}

/** 局の精算での点数の移動。from が 'pot' なら供託（立直棒） */
export interface Transfer {
  from: Seat | 'pot';
  to: Seat;
  amount: number;
}

export type RoundResult =
  | { type: 'win'; wins: WinRecord[]; deltas: number[]; transfers: Transfer[] }
  | {
      type: 'draw';
      reason: DrawReason;
      tenpai: Seat[];
      /** 公開された手牌（荒牌流局のテンパイ者、九種九牌の宣言者） */
      revealed: { seat: Seat; hand: TileId[] }[];
      nagashi: Seat[];
      deltas: number[];
      transfers: Transfer[];
    };

/** 局をまたいで引き継ぐ卓の状態 */
export interface TableState {
  roundWind: Wind;
  /** その場の何局目か（0 始まり） */
  roundNumber: number;
  dealer: Seat;
  honba: number;
  riichiSticks: number;
}

export type ClaimSource = 'discard' | 'kakan' | 'ankan' | 'kita';

export type Pending =
  | { kind: 'startRound' }
  | { kind: 'turn'; seat: Seat; afterCall: boolean }
  | {
      kind: 'claim';
      tile: TileId;
      from: Seat;
      source: ClaimSource;
      /** 応答が必要な席（行動の選択肢がある席） */
      responders: Seat[];
      responses: { seat: Seat; action: ClaimAction }[];
    }
  | { kind: 'yame'; seat: Seat }
  | { kind: 'roundEnd'; result: RoundResult; gameOver: boolean }
  | { kind: 'gameEnd'; result: GameResult };

export interface RoundState {
  /** サイコロの出目（表示用。山の切り位置を決める。牌の並びとは独立） */
  dice: [number, number];
  live: TileId[];
  dead: DeadWall;
  /** 公開済みのドラ表示牌の枚数 */
  revealedIndicators: number;
  /** 打牌後にめくる槓ドラの数 */
  pendingKanDora: number;
  /** 槓をした席（宣言順） */
  kans: Seat[];
  players: PlayerRoundState[];
  /** 鳴き・槓・北抜きがあった（第一巡の特権が消える） */
  interrupted: boolean;
  /** 直前のツモが嶺上牌 */
  rinshanDraw: boolean;
  /** 四槓散了の判定待ち（次の打牌が通ったら流局） */
  suukaikanPending: boolean;
}

export interface FinalStanding {
  seat: Seat;
  /** 0 始まり（0 がトップ） */
  rank: number;
  score: number;
  /** ウマ・オカ込みの最終ポイント（千点単位） */
  points: number;
}

export interface GameResult {
  standings: FinalStanding[];
}

export interface GameState {
  rules: RuleConfig;
  seed: string;
  scores: number[];
  table: TableState;
  /** 延長戦に入っている */
  extension: boolean;
  /** 開始した局の通し番号。局ごとの山のシードに使う */
  roundSeq: number;
  round: RoundState | null;
  pending: Pending;
  /** 終わった局の記録 */
  history: { table: TableState; result: RoundResult }[];
}

export const seatsOf = (rules: Pick<RuleConfig, 'players'>): Seat[] =>
  (rules.players === 3 ? [0, 1, 2] : [0, 1, 2, 3]) as Seat[];

export const nextSeat = (seat: Seat, players: 3 | 4): Seat => ((seat + 1) % players) as Seat;

/** 自風（親が東） */
export const seatWindOf = (seat: Seat, dealer: Seat, players: 3 | 4): Wind =>
  ((seat - dealer + players) % players) as Wind;
