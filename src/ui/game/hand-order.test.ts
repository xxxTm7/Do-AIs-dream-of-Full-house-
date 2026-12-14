import { describe, expect, it } from 'vitest';
import type { TileId } from '../../engine/tile';
import { arrangeHand } from './hand-order';

const ids = (...n: number[]) => n as TileId[];

describe('手牌の表示順', () => {
  it('自動整理がオンなら種類順', () => {
    expect(arrangeHand(ids(9, 1, 5), ids(9, 1, 5, 3), true)).toEqual(ids(1, 3, 5, 9));
  });
  it('オフなら残した牌の並びを保ち、新しい牌を右端に足す', () => {
    // 5 を切って 3 を残した
    expect(arrangeHand(ids(9, 1, 5), ids(9, 1, 3), false)).toEqual(ids(9, 1, 3));
    // 配牌（前の並びがない）は種類順
    expect(arrangeHand([], ids(8, 2, 4), false)).toEqual(ids(2, 4, 8));
  });
});
