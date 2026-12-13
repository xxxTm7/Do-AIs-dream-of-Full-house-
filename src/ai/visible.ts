import { doraKindOf } from '../engine/hand/dora';
import { buildTileSet } from '../engine/wall';
import { kindOf, NUM_KINDS, type TileId } from '../engine/tile';
import type { PlayerView } from '../engine/view';

/** 自分の手牌（ツモ牌を含む） */
export function myTiles(view: PlayerView): TileId[] {
  const r = view.round!;
  return r.myDrawn === null ? [...r.myHand] : [...r.myHand, r.myDrawn];
}

/**
 * 自分から見て、まだ見えていない牌の種類ごとの枚数。
 * 見えている牌: 自分の手牌、全員の河（鳴かれた牌は副露の側で数える）、副露、抜き北、ドラ表示牌。
 */
export function unseenCounts(view: PlayerView): number[] {
  const r = view.round!;
  const out = new Array<number>(NUM_KINDS).fill(0);
  for (const t of buildTileSet(view.rules)) out[kindOf(t)]!++;
  const see = (t: TileId): void => {
    const k = kindOf(t);
    if (out[k]! > 0) out[k]!--;
  };
  myTiles(view).forEach(see);
  r.doraIndicators.forEach(see);
  for (const p of r.players) {
    for (const d of p.discards) if (d.calledBy === undefined) see(d.tile);
    for (const m of p.melds) m.tiles.forEach(see);
    p.kita.forEach(see);
  }
  return out;
}

/** ドラの種類ごとの枚数（表示牌が2枚なら2） */
export function doraValue(view: PlayerView): number[] {
  const out = new Array<number>(NUM_KINDS).fill(0);
  for (const ind of view.round!.doraIndicators) out[doraKindOf(ind, view.rules.players)]!++;
  return out;
}
