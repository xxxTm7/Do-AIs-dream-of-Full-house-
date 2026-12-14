import { asKind, isRed, kindOf, type RedFiveCounts, type TileId, type TileKind } from '../tile';

/** ドラ表示牌からドラの種類を求める。三麻では 1萬→9萬、9萬→1萬 */
export function doraKindOf(indicator: TileId, players: 3 | 4): TileKind {
  const k = kindOf(indicator);
  if (k < 27) {
    const suitBase = k - (k % 9);
    if (players === 3 && suitBase === 0) return asKind(k === 0 ? 8 : 0);
    return asKind(suitBase + (((k % 9) + 1) % 9));
  }
  if (k <= 30) return asKind(27 + ((k - 27 + 1) % 4)); // 東南西北
  return asKind(31 + ((k - 31 + 1) % 3)); // 白發中
}

export function countDora(tiles: readonly TileId[], indicators: readonly TileId[], players: 3 | 4): number {
  let n = 0;
  for (const ind of indicators) {
    const d = doraKindOf(ind, players);
    for (const t of tiles) if (kindOf(t) === d) n++;
  }
  return n;
}

export function countAka(tiles: readonly TileId[], red: RedFiveCounts): number {
  return tiles.filter((t) => isRed(t, red)).length;
}
