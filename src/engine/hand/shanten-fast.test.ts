import { describe, expect, it } from 'vitest';
import { createRng } from '../rng';
import { buildTileSet } from '../wall';
import { countsOfIds } from '../tile';
import { shantenNormal } from './shanten';
import { shantenNormalReference } from './shanten-reference';

describe('shantenNormal（キャッシュ版）', () => {
  it('素朴な実装とランダムな手で一致する', () => {
    const rng = createRng('shanten-compare');
    const tiles = buildTileSet({ players: 4 });
    for (let i = 0; i < 4000; i++) {
      const meldCount = rng.nextInt(5);
      const size = 3 * (4 - meldCount) + 1 + rng.nextInt(2);
      const hand = rng.shuffle([...tiles]).slice(0, size);
      const counts = countsOfIds(hand);
      expect(shantenNormal(counts, meldCount), JSON.stringify({ counts, meldCount })).toBe(
        shantenNormalReference(counts, meldCount),
      );
    }
  });

  it('偏った手（同じ色に集中）でも一致する', () => {
    const rng = createRng('shanten-compare-flush');
    for (let i = 0; i < 2000; i++) {
      const counts = new Array<number>(34).fill(0);
      const suit = rng.nextInt(4);
      const span = suit === 3 ? 7 : 9;
      let placed = 0;
      while (placed < 14) {
        const k = suit * 9 + rng.nextInt(span);
        if (counts[k]! < 4) {
          counts[k]!++;
          placed++;
        }
      }
      expect(shantenNormal(counts, 0)).toBe(shantenNormalReference(counts, 0));
    }
  });
});
