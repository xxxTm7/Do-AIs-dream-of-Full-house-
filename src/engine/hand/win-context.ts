import type { ScoringMeld } from '../meld';
import type { Wind } from '../state';
import type { TileId } from '../tile';

/** 和了の判定・点数計算に必要な情報（局の状態から切り出したもの） */
export interface WinContext {
  /** 副露を除く手牌。和了牌を含む */
  concealed: TileId[];
  melds: ScoringMeld[];
  winningTile: TileId;
  tsumo: boolean;
  seatWind: Wind;
  roundWind: Wind;
  isDealer: boolean;
  riichi: 'none' | 'riichi' | 'double';
  ippatsu: boolean;
  /** 最後のツモ牌での和了（海底摸月） */
  haitei: boolean;
  /** 最後の打牌での和了（河底撈魚） */
  houtei: boolean;
  rinshan: boolean;
  chankan: boolean;
  tenhou: boolean;
  chiihou: boolean;
  /** 公開済みのドラ表示牌 */
  doraIndicators: TileId[];
  /** 公開済みのドラ表示牌に対応する裏ドラ表示牌（立直時のみ使う） */
  uraIndicators: TileId[];
  /** 三麻の抜き北 */
  kita: TileId[];
}
