import type { FinalStanding, GameResult, GameState, RoundResult, Seat, TableState, Wind } from './state';

export interface Progression {
  table: TableState;
  /** 延長戦に入る（または入っている） */
  extension: boolean;
  gameOver: boolean;
  /** オーラス親のアガリやめ・テンパイやめを選べる */
  yameEligible: boolean;
}

const lastWindOf = (s: GameState): Wind => (s.rules.length === 'tonpuu' ? 0 : 1);

/** 局の結果から次の局の卓状態と終局判定を求める（点数移動は反映済みの s.scores を使う） */
export function progress(s: GameState, result: RoundResult): Progression {
  const n = s.rules.players;
  const t = s.table;
  const dealer = t.dealer;
  let dealerContinues: boolean;
  let honba: number;
  let riichiSticks = t.riichiSticks;
  if (result.type === 'win') {
    dealerContinues = result.wins.some((w) => w.winner === dealer);
    honba = dealerContinues ? t.honba + 1 : 0;
    riichiSticks = 0;
  } else if (result.reason === 'exhaustive') {
    dealerContinues = s.rules.tenpaiRenchan ? result.tenpai.includes(dealer) : false;
    honba = t.honba + 1;
  } else {
    dealerContinues = true;
    honba = t.honba + 1;
  }

  let next: TableState;
  if (dealerContinues) {
    next = { ...t, honba, riichiSticks };
  } else {
    let roundNumber = t.roundNumber + 1;
    let roundWind = t.roundWind;
    if (roundNumber >= n) {
      roundNumber = 0;
      roundWind = (roundWind + 1) as Wind;
    }
    next = { roundWind, roundNumber, dealer: ((dealer + 1) % n) as Seat, honba, riichiSticks };
  }

  const lastWind = lastWindOf(s);
  const extWind = (lastWind + 1) as Wind;
  const target = s.rules.extension.targetPoints;
  const top = Math.max(...s.scores);
  let extension = s.extension;
  let gameOver = false;

  if (s.rules.tobi && s.scores.some((x) => x < 0)) gameOver = true;
  if (extension && top >= target) gameOver = true;
  if (!gameOver && next.roundWind > lastWind && !extension) {
    if (s.rules.extension.enabled && top < target) extension = true;
    else gameOver = true;
  }
  if (!gameOver && extension && next.roundWind > extWind) gameOver = true;

  const isAllLast =
    t.roundNumber === n - 1 && (t.roundWind === lastWind || (s.extension && t.roundWind === extWind));
  const dealerTop = rankOrder(s.scores)[0] === dealer;
  const enoughPoints = !s.rules.extension.enabled || s.scores[dealer]! >= target;
  const yameRule =
    result.type === 'win' ? s.rules.agariYame : result.reason === 'exhaustive' && s.rules.tenpaiYame;
  const yameEligible = !gameOver && isAllLast && dealerContinues && dealerTop && enoughPoints && yameRule;

  return { table: next, extension, gameOver, yameEligible };
}

/** 点数の高い順の席。同点は起家（席0）に近い方が上 */
export function rankOrder(scores: readonly number[]): Seat[] {
  return scores
    .map((score, seat) => ({ score, seat: seat as Seat }))
    .sort((a, b) => b.score - a.score || a.seat - b.seat)
    .map((x) => x.seat);
}

/** 終局処理: 供託はトップへ。順位・ウマ・オカ込みのポイント */
export function finalize(s: GameState): GameResult {
  const scores = [...s.scores];
  const order = rankOrder(scores);
  scores[order[0]!]! += s.table.riichiSticks * 1000;
  const finalOrder = rankOrder(scores);
  const n = s.rules.players;
  const oka = ((s.rules.returnPoints - s.rules.startingPoints) * n) / 1000;
  const standings: FinalStanding[] = finalOrder.map((seat, rank) => {
    const raw =
      (scores[seat]! - s.rules.returnPoints) / 1000 + (s.rules.uma[rank] ?? 0) + (rank === 0 ? oka : 0);
    return { seat, rank, score: scores[seat]!, points: Math.round(raw * 10) / 10 };
  });
  return { standings };
}
