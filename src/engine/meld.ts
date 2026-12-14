import type { Seat } from './state';
import type { TileId } from './tile';

export type MeldType = 'chi' | 'pon' | 'minkan' | 'kakan' | 'ankan';

/** 副露。鳴きの処理は M2b で実装する */
export type Meld =
  | { type: 'chi' | 'pon'; tiles: TileId[]; called: TileId; from: Seat }
  | { type: 'minkan'; tiles: TileId[]; called: TileId; from: Seat }
  | { type: 'kakan'; tiles: TileId[]; called: TileId; from: Seat; added: TileId }
  | { type: 'ankan'; tiles: TileId[] };

/** 役・符の計算に必要な部分だけ */
export type ScoringMeld = Pick<Meld, 'type' | 'tiles'>;

export const isOpenMeld = (m: ScoringMeld): boolean => m.type !== 'ankan';
export const isKanMeld = (m: ScoringMeld): boolean =>
  m.type === 'minkan' || m.type === 'kakan' || m.type === 'ankan';
