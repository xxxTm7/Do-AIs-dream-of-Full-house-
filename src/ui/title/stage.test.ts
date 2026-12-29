import { describe, expect, it } from 'vitest';
import { HAND_SIZE, PITCH, tileAlong, TURN, TURN_TOTAL, turnAt, WIN_GAP } from './stage';

describe('タイトルの 14 枚の並びと回転', () => {
  it('13 枚は等間隔に並び、和了牌だけ離れる', () => {
    for (let i = 1; i < HAND_SIZE - 1; i++) expect(tileAlong(i) - tileAlong(i - 1)).toBeCloseTo(PITCH);
    expect(tileAlong(HAND_SIZE - 1) - tileAlong(HAND_SIZE - 2)).toBeCloseTo(PITCH + WIN_GAP);
  });

  it('手前から順に回り始め、全部が回り終えて動きが終わる', () => {
    for (let i = 0; i < HAND_SIZE; i++) {
      expect(turnAt(i, i * TURN.delay)).toBe(0);
      expect(turnAt(i, i * TURN.delay + TURN.each / 2)).toBeCloseTo(0.5);
      expect(turnAt(i, TURN_TOTAL)).toBe(1);
      if (i > 0) expect(turnAt(i, 600)).toBeLessThanOrEqual(turnAt(i - 1, 600));
    }
    expect(turnAt(HAND_SIZE - 1, TURN_TOTAL - 50)).toBeLessThan(1);
  });
});
