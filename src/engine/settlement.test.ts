import { describe, expect, it } from 'vitest';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import type { RuleConfig } from '../rules/types';
import { newGame } from './game';
import { finalize, progress, rankOrder } from './progression';
import { nagashiPayments, notenPayments, settleWins } from './settlement';
import type { GameState, RoundResult, Seat } from './state';

function game(
  rules: RuleConfig = STANDARD_4P,
  over: Partial<GameState['table']> = {},
  scores?: number[],
): GameState {
  const s = newGame(rules, 'x');
  s.table = { ...s.table, ...over };
  if (scores) s.scores = scores;
  return s;
}

const win = (
  winner: Seat,
  loser: Seat | null,
  base: number,
  dealer: Seat = 0,
  pao: Seat | null = null,
  paoBase = 0,
) => ({
  winner,
  loser,
  base,
  isDealer: winner === dealer,
  pao,
  paoBase,
});

describe('和了の精算', () => {
  it('子のロン満貫、2本場・供託1本', () => {
    const s = game(STANDARD_4P, { honba: 2, riichiSticks: 1 });
    expect(settleWins(s, [win(1, 2, 2000)]).deltas).toEqual([0, 8000 + 600 + 1000, -(8000 + 600), 0]);
  });

  it('子のツモ満貫、1本場（各100点）', () => {
    const s = game(STANDARD_4P, { honba: 1 });
    expect(settleWins(s, [win(1, null, 2000)]).deltas).toEqual([-4100, 8300, -2100, -2100]);
  });

  it('親のツモ 2600オール', () => {
    expect(settleWins(game(), [win(0, null, 1280)]).deltas).toEqual([7800, -2600, -2600, -2600]);
  });

  it('ダブロンは積み棒・供託を放銃者に近い方が受け取る', () => {
    const s = game(STANDARD_4P, { honba: 1, riichiSticks: 2 });
    // 席3が放銃、席0（親・近い）と席1が和了
    expect(settleWins(s, [win(0, 3, 480), win(1, 3, 320)]).deltas).toEqual([
      2900 + 300 + 2000,
      1300,
      0,
      -(2900 + 300 + 1300),
    ]);
  });

  it('三麻の子ツモ満貫はツモ損（北家分なし）、積み棒は各100', () => {
    const s = game(STANDARD_3P, { honba: 1 });
    expect(settleWins(s, [win(1, null, 2000)]).deltas).toEqual([-4100, 6200, -2100]);
  });

  it('ツモ損なしの設定では北家分を折半', () => {
    const rules = { ...structuredClone(STANDARD_3P), sanma: { kita: true, tsumoLoss: false } };
    expect(settleWins(game(rules), [win(1, null, 2000)]).deltas).toEqual([-5000, 8000, -3000]);
  });

  it('責任払い（ツモ）: 大三元の子ツモは責任者が全額。積み棒も責任者', () => {
    const s = game(STANDARD_4P, { honba: 1 });
    expect(settleWins(s, [win(1, null, 8000, 0, 2, 8000)]).deltas).toEqual([0, 32300, -32300, 0]);
  });

  it('責任払い（ロン）: 責任者と放銃者で折半', () => {
    expect(settleWins(game(), [win(1, 3, 8000, 0, 2, 8000)]).deltas).toEqual([0, 32000, -16000, -16000]);
  });

  it('責任払い: 役満が複合したら対象部分だけ（大三元＋字一色のロン）', () => {
    expect(settleWins(game(), [win(1, 3, 16000, 0, 2, 8000)]).deltas).toEqual([0, 64000, -16000, -48000]);
  });

  it('責任者自身が放銃したら全額', () => {
    expect(settleWins(game(), [win(1, 2, 8000, 0, 2, 8000)]).deltas).toEqual([0, 32000, -32000, 0]);
  });
});

describe('点数の移動（誰から誰へ）', () => {
  it('ロン: 放銃者から和了者へ（積み棒込み）、供託は別に記録する', () => {
    const s = game(STANDARD_4P, { honba: 2, riichiSticks: 1 });
    expect(settleWins(s, [win(1, 2, 2000)]).transfers).toEqual([
      { from: 2, to: 1, amount: 8600 },
      { from: 'pot', to: 1, amount: 1000 },
    ]);
  });

  it('ダブロン: 放銃者から2人へ', () => {
    const s = game(STANDARD_4P, { honba: 1, riichiSticks: 2 });
    expect(settleWins(s, [win(0, 3, 480), win(1, 3, 320)]).transfers).toEqual([
      { from: 3, to: 0, amount: 3200 },
      { from: 'pot', to: 0, amount: 2000 },
      { from: 3, to: 1, amount: 1300 },
    ]);
  });

  it('責任払いのロン: 放銃者と責任者がそれぞれ払う', () => {
    expect(settleWins(game(), [win(1, 3, 8000, 0, 2, 8000)]).transfers).toEqual([
      { from: 2, to: 1, amount: 16000 },
      { from: 3, to: 1, amount: 16000 },
    ]);
  });

  it('ノーテン罰符: ノーテン者がテンパイ者に等分して払う', () => {
    expect(notenPayments(game(), [0, 2]).transfers).toEqual([
      { from: 1, to: 0, amount: 750 },
      { from: 1, to: 2, amount: 750 },
      { from: 3, to: 0, amount: 750 },
      { from: 3, to: 2, amount: 750 },
    ]);
  });

  it('移動の合計は増減と一致する', () => {
    const s = game(STANDARD_4P, { honba: 3, riichiSticks: 2 });
    const r = settleWins(s, [win(2, null, 2000, 0)]);
    const sum = [0, 0, 0, 0];
    for (const t of r.transfers) {
      if (t.from !== 'pot') sum[t.from]! -= t.amount;
      sum[t.to]! += t.amount;
    }
    expect(sum).toEqual(r.deltas);
  });
});

describe('流局の精算', () => {
  it('ノーテン罰符（四麻 合計3000）', () => {
    const s = game();
    expect(notenPayments(s, [0]).deltas).toEqual([3000, -1000, -1000, -1000]);
    expect(notenPayments(s, [0, 2]).deltas).toEqual([1500, -1500, 1500, -1500]);
    expect(notenPayments(s, [0, 1, 2]).deltas).toEqual([1000, 1000, 1000, -3000]);
    expect(notenPayments(s, []).deltas).toEqual([0, 0, 0, 0]);
    expect(notenPayments(s, [0, 1, 2, 3]).deltas).toEqual([0, 0, 0, 0]);
  });

  it('ノーテン罰符（三麻 合計2000）', () => {
    const s = game(STANDARD_3P);
    expect(notenPayments(s, [1]).deltas).toEqual([-1000, 2000, -1000]);
    expect(notenPayments(s, [0, 2]).deltas).toEqual([1000, -2000, 1000]);
  });

  it('流し満貫は満貫ツモ相当', () => {
    expect(nagashiPayments(game(), [2]).deltas).toEqual([-4000, -2000, 8000, -2000]);
  });
});

const exhaustive = (tenpai: Seat[]): RoundResult => ({
  type: 'draw',
  reason: 'exhaustive',
  tenpai,
  revealed: [],
  nagashi: [],
  deltas: [0, 0, 0, 0],
  transfers: [],
});
const winBy = (winner: Seat): RoundResult => ({
  type: 'win',
  wins: [{ winner } as never],
  deltas: [0, 0, 0, 0],
  transfers: [],
});

describe('連荘・親流れ・終局', () => {
  it('親の和了は連荘して本場+1、子の和了は親流れで本場0', () => {
    const s = game(STANDARD_4P, { honba: 2 });
    expect(progress(s, winBy(0)).table).toMatchObject({ dealer: 0, honba: 3 });
    expect(progress(s, winBy(1)).table).toMatchObject({ dealer: 1, honba: 0, roundNumber: 1 });
  });

  it('テンパイ連荘: 親テンパイなら連荘、ノーテンなら親流れ。どちらも本場+1', () => {
    const s = game();
    expect(progress(s, exhaustive([0])).table).toMatchObject({ dealer: 0, honba: 1 });
    expect(progress(s, exhaustive([1])).table).toMatchObject({ dealer: 1, honba: 1 });
  });

  it('トビ: 0点未満で終了、ちょうど0点は続行', () => {
    expect(progress(game(STANDARD_4P, {}, [100000, 0, 0, 0]), winBy(1)).gameOver).toBe(false);
    expect(progress(game(STANDARD_4P, {}, [100100, -100, 0, 0]), winBy(1)).gameOver).toBe(true);
  });

  it('東風戦の東4局で親流れ: トップが3万点未満なら南入（延長戦）', () => {
    const s = game(STANDARD_4P, { roundNumber: 3, dealer: 3 }, [29900, 25000, 25000, 20100]);
    const p = progress(s, winBy(0));
    expect(p).toMatchObject({ extension: true, gameOver: false });
    expect(p.table).toMatchObject({ roundWind: 1, roundNumber: 0, dealer: 0 });
  });

  it('東4局で親流れ・トップが3万点以上なら終局', () => {
    const s = game(STANDARD_4P, { roundNumber: 3, dealer: 3 }, [30000, 25000, 25000, 20000]);
    expect(progress(s, winBy(0)).gameOver).toBe(true);
  });

  it('延長戦は誰かが基準点に達した時点で終了（サドンデス）', () => {
    const s = game(STANDARD_4P, { roundWind: 1, roundNumber: 0, dealer: 0 }, [30000, 25000, 25000, 20000]);
    s.extension = true;
    expect(progress(s, winBy(0)).gameOver).toBe(true);
    s.scores = [29900, 25100, 25000, 20000];
    expect(progress(s, winBy(0)).gameOver).toBe(false);
  });

  it('延長した場の最終局が終わったら、基準点未満でも終了', () => {
    const s = game(STANDARD_4P, { roundWind: 1, roundNumber: 3, dealer: 3 }, [29900, 25100, 25000, 20000]);
    s.extension = true;
    expect(progress(s, winBy(0)).gameOver).toBe(true);
  });

  it('延長戦なしの設定では東4局で終了', () => {
    const rules = { ...structuredClone(STANDARD_4P), extension: { enabled: false, targetPoints: 30000 } };
    const s = game(rules, { roundNumber: 3, dealer: 3 }, [29900, 25000, 25000, 20100]);
    expect(progress(s, winBy(0)).gameOver).toBe(true);
  });

  it('オーラスで親がトップかつ基準点以上なら、アガリやめを選べる', () => {
    const s = game(STANDARD_4P, { roundNumber: 3, dealer: 3 }, [25000, 20000, 20000, 35000]);
    expect(progress(s, winBy(3)).yameEligible).toBe(true);
    expect(progress(s, exhaustive([3])).yameEligible).toBe(true);
    s.scores = [36000, 20000, 20000, 24000];
    expect(progress(s, winBy(3)).yameEligible).toBe(false);
  });
});

describe('終局時の順位とポイント', () => {
  it('同点は起家に近い方が上位', () => {
    expect(rankOrder([25000, 30000, 25000, 20000])).toEqual([1, 0, 2, 3]);
  });

  it('供託はトップが取り、ウマを加える', () => {
    const s = game(STANDARD_4P, { riichiSticks: 1 }, [40000, 30000, 20000, 9000]);
    const r = finalize(s);
    expect(r.standings.map((x) => [x.seat, x.score, x.points])).toEqual([
      [0, 41000, 31],
      [1, 30000, 10],
      [2, 20000, -10],
      [3, 9000, -31],
    ]);
  });

  it('三麻のウマ +15/0/-15', () => {
    const r = finalize(game(STANDARD_3P, {}, [50000, 35000, 20000]));
    expect(r.standings.map((x) => x.points)).toEqual([30, 0, -30]);
  });
});
