import { describe, expect, it } from 'vitest';
import type { WinRecord } from '../../engine/state';
import { FIRST_ROW, revealPlan, ROW_DUR, ROW_STEP, ROW_STEP_YAKUMAN, TOTAL_DUR } from './reveal-plan';

type Score = WinRecord['score'];
const win = (score: Partial<Score>): WinRecord =>
  ({
    winner: 0,
    loser: 1,
    hand: [],
    melds: [],
    winningTile: 0,
    uraIndicators: [],
    pao: null,
    score: {
      yaku: [],
      yakuman: [],
      dora: { dora: 0, aka: 0, ura: 0, kita: 0 },
      han: 0,
      fu: 30,
      limit: 'none',
      yakumanMultiplier: 0,
      base: 0,
      payment: { ron: 0, tsumo: { dealer: 0, nonDealer: 0 } },
      ...score,
    },
  }) as unknown as WinRecord;

const yaku = (id: string, name: string, han: number) => ({ id, name, han }) as Score['yaku'][number];

describe('revealPlan', () => {
  it('役 → ドラ類の順に一定の間隔で並べ、合計・点数の図はその後', () => {
    const p = revealPlan(
      [
        win({
          yaku: [yaku('riichi', '立直', 1), yaku('pinfu', '平和', 1)],
          dora: { dora: 2, aka: 1, ura: 0, kita: 0 },
        }),
      ],
      1,
    );
    const w = p.wins[0]!;
    expect(w.rows.map((r) => `${r.name}:${r.value}`)).toEqual([
      '立直:1翻',
      '平和:1翻',
      'ドラ:2翻',
      '赤ドラ:1翻',
    ]);
    expect(w.rows.map((r) => r.at)).toEqual([0, 1, 2, 3].map((i) => FIRST_ROW + i * ROW_STEP));
    expect(w.totalAt).toBeGreaterThanOrEqual(w.rows.at(-1)!.at + ROW_DUR);
    expect(p.flowAt).toBeGreaterThanOrEqual(w.totalAt + TOTAL_DUR);
  });

  it('役満はドラを出さず、間隔を長くする', () => {
    const p = revealPlan(
      [
        win({
          yakuman: [
            { id: 'kokushi', name: '国士無双', multiplier: 1 },
            { id: 'tsuuiisou', name: '字一色', multiplier: 2 },
          ] as Score['yakuman'],
          dora: { dora: 3, aka: 0, ura: 0, kita: 0 },
        }),
      ],
      1,
    );
    const w = p.wins[0]!;
    expect(w.yakuman).toBe(true);
    expect(w.rows.map((r) => r.value)).toEqual(['役満', 'ダブル役満']);
    expect(w.rows[1]!.at - w.rows[0]!.at).toBe(ROW_STEP_YAKUMAN);
  });

  it('ダブロンは前の和了を出し終えてから次へ', () => {
    const p = revealPlan(
      [win({ yaku: [yaku('riichi', '立直', 1)] }), win({ yaku: [yaku('tanyao', '断幺九', 1)] })],
      1,
    );
    expect(p.wins[1]!.start).toBeGreaterThanOrEqual(p.wins[0]!.totalAt + TOTAL_DUR);
    expect(p.flowAt).toBeGreaterThan(p.wins[1]!.totalAt);
  });

  it('動きなし（k=0）は全部 0', () => {
    const p = revealPlan(
      [win({ yaku: [yaku('riichi', '立直', 1)], dora: { dora: 1, aka: 0, ura: 1, kita: 0 } })],
      0,
    );
    expect(
      [p.flowAt, p.wins[0]!.start, p.wins[0]!.totalAt, ...p.wins[0]!.rows.map((r) => r.at)].every(
        (t) => t === 0,
      ),
    ).toBe(true);
  });

  it('和了がなければすぐ点数の図', () => {
    expect(revealPlan([], 1)).toEqual({ wins: [], flowAt: 0 });
  });
});
