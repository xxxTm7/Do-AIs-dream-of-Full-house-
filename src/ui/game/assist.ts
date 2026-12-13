import { unseenCounts } from '../../ai/visible';
import { waits } from '../../engine/hand/wait';
import { countsOfIds, kindOf, type TileId, type TileKind } from '../../engine/tile';
import type { PlayerView } from '../../engine/view';

export interface WaitInfo {
  kinds: { kind: TileKind; left: number }[];
  furiten: boolean;
}

/**
 * 自分の手（13枚相当）の待ちと、見えていない残り枚数。テンパイでなければ null。
 * exclude を渡すと、その牌を切った後の待ちを返す（手番中の打牌の検討用）。
 */
export function waitInfo(view: PlayerView, exclude: TileId | null = null): WaitInfo | null {
  const r = view.round;
  if (!r) return null;
  const me = r.players[view.seat]!;
  let tiles = r.myDrawn === null ? [...r.myHand] : [...r.myHand, r.myDrawn];
  if (exclude !== null) tiles = tiles.filter((t) => t !== exclude);
  if (tiles.length % 3 !== 1) return null;
  const ws = waits(countsOfIds(tiles), me.melds.length);
  if (ws.length === 0) return null;
  const unseen = unseenCounts(view);
  // 切る牌はまだ河にないので、見えている枚数に加える
  if (exclude !== null) unseen[kindOf(exclude)] = Math.max(0, unseen[kindOf(exclude)]! - 1);
  const own = new Set(me.discards.map((d) => kindOf(d.tile) as number));
  if (exclude !== null) own.add(kindOf(exclude));
  const furiten = r.myFuriten.temporary || r.myFuriten.riichi || ws.some((k) => own.has(k));
  return { kinds: ws.map((kind) => ({ kind, left: unseen[kind] ?? 0 })), furiten };
}
