import type { TileId } from '../../engine/tile';

/**
 * 手牌の表示順。
 * - 自動整理がオン: 牌の種類順に並べる
 * - オフ: 前の並びに残っている牌はその順のまま、新しく入った牌を右端に足す（新しい局の配牌は種類順）
 */
export function arrangeHand(
  prev: readonly TileId[],
  current: readonly TileId[],
  autoSort: boolean,
): TileId[] {
  const sorted = (ts: readonly TileId[]) => [...ts].sort((a, b) => a - b);
  if (autoSort) return sorted(current);
  const now = new Set(current);
  const kept = prev.filter((t) => now.has(t));
  const had = new Set(kept);
  return [...kept, ...sorted(current.filter((t) => !had.has(t)))];
}
