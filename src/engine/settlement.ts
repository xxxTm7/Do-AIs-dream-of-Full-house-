import { paymentOf } from './hand/score';
import type { GameState, Seat } from './state';

export interface WinToSettle {
  winner: Seat;
  loser: Seat | null;
  base: number;
  isDealer: boolean;
  /** 責任払いの対象部分の基本点（なければ 0） */
  paoBase: number;
  pao: Seat | null;
}

const ceil100 = (n: number) => Math.ceil(n / 100) * 100;

/**
 * 和了の点数移動。wins は放銃者から近い順（ツモは1件）。
 * 積み棒と供託は最初の和了者が受け取る。
 */
export function settleWins(s: GameState, wins: WinToSettle[]): number[] {
  const n = s.rules.players;
  const deltas = new Array<number>(n).fill(0);
  const honba = s.table.honba;
  wins.forEach((w, i) => {
    const first = i === 0;
    const otherBase = w.base - w.paoBase;
    const pay = (from: Seat, amount: number) => {
      deltas[from]! -= amount;
      deltas[w.winner]! += amount;
    };
    if (w.loser === null) {
      // ツモ
      const p = paymentOf(otherBase, w.isDealer);
      const payers = ([0, 1, 2, 3] as Seat[]).slice(0, n).filter((x) => x !== w.winner);
      const shares = payers.map((x) =>
        w.isDealer ? p.tsumo.nonDealer : x === s.table.dealer ? p.tsumo.dealer : p.tsumo.nonDealer,
      );
      if (n === 3 && s.rules.sanma && !s.rules.sanma.tsumoLoss && otherBase > 0) {
        // ツモ損なし: 北家の分を2人で折半
        const missing = w.isDealer ? p.tsumo.nonDealer : p.tsumo.nonDealer;
        const half = ceil100(missing / 2);
        shares.forEach((_, k) => (shares[k]! += half));
      }
      payers.forEach((x, k) => pay(x, shares[k]!));
      if (w.pao !== null && w.paoBase > 0) {
        pay(w.pao, paymentOf(w.paoBase, w.isDealer).ron);
        if (honba > 0) pay(w.pao, honba * s.rules.honbaPoints);
      } else if (honba > 0) {
        const each = s.rules.honbaPoints / (n - 1);
        payers.forEach((x) => pay(x, each * honba));
      }
    } else {
      // ロン
      if (otherBase > 0) pay(w.loser, paymentOf(otherBase, w.isDealer).ron);
      if (w.pao !== null && w.paoBase > 0) {
        const full = paymentOf(w.paoBase, w.isDealer).ron;
        if (w.pao === w.loser) pay(w.loser, full);
        else {
          const half = ceil100(full / 2);
          pay(w.pao, half);
          pay(w.loser, full - half);
        }
      }
      if (first && honba > 0) pay(w.pao ?? w.loser, honba * s.rules.honbaPoints);
    }
    if (first && s.table.riichiSticks > 0) {
      deltas[w.winner]! += s.table.riichiSticks * 1000;
    }
  });
  return deltas;
}

/** ノーテン罰符。全員テンパイ・全員ノーテンなら移動なし */
export function notenPayments(s: GameState, tenpai: Seat[]): number[] {
  const n = s.rules.players;
  const deltas = new Array<number>(n).fill(0);
  const t = tenpai.length;
  if (t === 0 || t === n) return deltas;
  const total = s.rules.notenPenaltyTotal;
  for (let seat = 0; seat < n; seat++) {
    deltas[seat] = tenpai.includes(seat as Seat) ? total / t : -total / (n - t);
  }
  return deltas;
}

/** 流し満貫（満貫ツモ相当、積み棒なし） */
export function nagashiPayments(s: GameState, winners: Seat[]): number[] {
  const n = s.rules.players;
  const deltas = new Array<number>(n).fill(0);
  for (const w of winners) {
    const isDealer = w === s.table.dealer;
    const p = paymentOf(2000, isDealer);
    for (let x = 0; x < n; x++) {
      if (x === w) continue;
      const amt = isDealer ? p.tsumo.nonDealer : x === s.table.dealer ? p.tsumo.dealer : p.tsumo.nonDealer;
      deltas[x]! -= amt;
      deltas[w]! += amt;
    }
  }
  return deltas;
}
