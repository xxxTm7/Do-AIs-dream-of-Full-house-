import type { RuleConfig } from '../../rules/types';
import { countAka, countDora } from './dora';
import type { WinContext } from './win-context';
import { evaluate, interpretations, type YakuEntry, type YakumanEntry } from './yaku';

export type Limit = 'none' | 'mangan' | 'haneman' | 'baiman' | 'sanbaiman' | 'kazoeYakuman' | 'yakuman';

export interface DoraCount {
  dora: number;
  aka: number;
  ura: number;
  /** 三麻の抜きドラ（抜いた北の枚数） */
  kita: number;
}

export interface Payment {
  /** ロン和了時に放銃者が払う点（積み棒を除く） */
  ron: number;
  /** ツモ和了時の支払い。親の和了なら nonDealer のみ（子それぞれ）、子の和了なら親と子それぞれ */
  tsumo: { dealer: number; nonDealer: number };
}

export interface ScoreResult {
  yaku: YakuEntry[];
  yakuman: YakumanEntry[];
  dora: DoraCount;
  /** 役満のときは 0 */
  han: number;
  fu: number;
  limit: Limit;
  /** 役満の倍数（役満でなければ 0） */
  yakumanMultiplier: number;
  /** 基本点（符 × 2^(翻+2)、満貫以上は 2000 / 3000 / 4000 / 6000 / 8000×倍数） */
  base: number;
  payment: Payment;
}

const ceil100 = (n: number) => Math.ceil(n / 100) * 100;

export function basePoints(
  han: number,
  fu: number,
  rules: Pick<RuleConfig, 'kiriageMangan' | 'kazoeYakuman'>,
): {
  base: number;
  limit: Limit;
} {
  if (han >= 13) {
    return rules.kazoeYakuman ? { base: 8000, limit: 'kazoeYakuman' } : { base: 6000, limit: 'sanbaiman' };
  }
  if (han >= 11) return { base: 6000, limit: 'sanbaiman' };
  if (han >= 8) return { base: 4000, limit: 'baiman' };
  if (han >= 6) return { base: 3000, limit: 'haneman' };
  const raw = fu * 2 ** (han + 2);
  if (han >= 5 || raw > 2000) return { base: 2000, limit: 'mangan' };
  if (rules.kiriageMangan && ((han === 4 && fu === 30) || (han === 3 && fu === 60))) {
    return { base: 2000, limit: 'mangan' };
  }
  return { base: raw, limit: 'none' };
}

export function paymentOf(base: number, isDealer: boolean): Payment {
  if (isDealer) {
    return { ron: ceil100(base * 6), tsumo: { dealer: 0, nonDealer: ceil100(base * 2) } };
  }
  return { ron: ceil100(base * 4), tsumo: { dealer: ceil100(base * 2), nonDealer: ceil100(base) } };
}

/**
 * 和了の点数。和了形でない、または役が翻縛りに届かない（ドラは数えない）ときは null。
 * 解釈が複数あるときは最も高い点数（同点なら翻、符の順に大きいもの）を選ぶ。
 */
export function scoreWin(ctx: WinContext, rules: RuleConfig): ScoreResult | null {
  const allTiles = [...ctx.concealed, ...ctx.melds.flatMap((m) => m.tiles)];
  const tilesWithKita = [...allTiles, ...ctx.kita];
  const useUra = ctx.riichi !== 'none' && rules.uraDora;
  const dora: DoraCount = {
    dora: countDora(tilesWithKita, ctx.doraIndicators, rules.players),
    aka: countAka(allTiles, rules.redFives),
    ura: useUra ? countDora(tilesWithKita, ctx.uraIndicators, rules.players) : 0,
    kita: ctx.kita.length,
  };
  const doraHan = dora.dora + dora.aka + dora.ura + dora.kita;

  let best: ScoreResult | null = null;
  for (const interp of interpretations(ctx)) {
    const r = evaluate(ctx, interp, rules);
    let result: ScoreResult;
    if (r.yakuman.length > 0) {
      const mult = rules.multipleYakuman
        ? r.yakuman.reduce((a, y) => a + y.multiplier, 0)
        : Math.max(...r.yakuman.map((y) => y.multiplier));
      const base = 8000 * mult;
      result = {
        yaku: [],
        yakuman: r.yakuman,
        dora: { dora: 0, aka: 0, ura: 0, kita: 0 },
        han: 0,
        fu: r.fu,
        limit: 'yakuman',
        yakumanMultiplier: mult,
        base,
        payment: paymentOf(base, ctx.isDealer),
      };
    } else {
      const yakuHan = r.yaku.reduce((a, y) => a + y.han, 0);
      if (r.yaku.length === 0 || yakuHan < rules.minHan) continue;
      const han = yakuHan + doraHan;
      const { base, limit } = basePoints(han, r.fu, rules);
      result = {
        yaku: r.yaku,
        yakuman: [],
        dora,
        han,
        fu: r.fu,
        limit,
        yakumanMultiplier: 0,
        base,
        payment: paymentOf(base, ctx.isDealer),
      };
    }
    if (!best || better(result, best)) best = result;
  }
  return best;
}

function better(a: ScoreResult, b: ScoreResult): boolean {
  if (a.base !== b.base) return a.base > b.base;
  if (a.han !== b.han) return a.han > b.han;
  return a.fu > b.fu;
}
