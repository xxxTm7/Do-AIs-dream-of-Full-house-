import { describe, expect, it } from 'vitest';
import { scoreWin } from '../../engine/hand/score';
import { kindOf } from '../../engine/tile';
import { createRng } from '../../engine/rng';
import { buildTileSet } from '../../engine/wall';
import { STANDARD_4P } from '../../rules/presets';
import {
  randomYakumanHand,
  YAKUMAN_KINDS,
  yakumanFor,
  yakumanSequence,
  type YakumanHand,
} from './yakuman-hands';

function score(h: YakumanHand) {
  return scoreWin(
    {
      concealed: [...h.hand, h.winning],
      melds: [],
      winningTile: h.winning,
      tsumo: h.tsumo,
      seatWind: 1,
      roundWind: 0,
      isDealer: false,
      riichi: 'none',
      ippatsu: false,
      haitei: false,
      houtei: false,
      rinshan: false,
      chankan: false,
      tenhou: false,
      chiihou: false,
      doraIndicators: [],
      uraIndicators: [],
      kita: [],
    },
    STANDARD_4P,
  );
}

const seeded = (seed: string) => {
  const rng = createRng(seed);
  return () => rng.nextU32() / 2 ** 32;
};

describe('タイトルの役満の牌姿', () => {
  it.each(YAKUMAN_KINDS)('%s: 200 通り作って、すべて点数計算で役満になる', (kind) => {
    const r = seeded(kind);
    for (let i = 0; i < 200; i++) {
      const h = randomYakumanHand(kind, r);
      expect(h.hand).toHaveLength(13);
      const ids = new Set([...h.hand, h.winning]);
      expect(ids.size).toBe(14);
      const s = score(h);
      expect(s, `${kind} ${[...h.hand, h.winning].map(kindOf).join(',')}`).not.toBeNull();
      expect(s!.yakuman.length).toBeGreaterThan(0);
    }
  });

  it('並びは同じ役満が続かない', () => {
    const seq = yakumanSequence(60, seeded('seq'));
    const names = seq.map((h) =>
      score(h)!
        .yakuman.map((y) => y.id)
        .join('+'),
    );
    for (let i = 1; i < names.length; i++) expect(names[i]).not.toBe(names[i - 1]);
  });

  it('三麻では、使わない牌（二萬〜八萬）の入らない役満にする', () => {
    const r = seeded('sanma');
    const used = new Set(buildTileSet({ players: 3 }));
    for (let i = 0; i < 200; i++) {
      const h = yakumanFor(3, r);
      expect([...h.hand, h.winning].every((t) => used.has(t))).toBe(true);
    }
  });
});
