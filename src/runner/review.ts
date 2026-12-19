/**
 * 対局後の牌譜検討。牌譜を再生して、指定した席の判断ごとに Miai の候補と評価を集める。
 *
 * - 局ごとにセッションを開き直し、start_game とその局のイベントだけを送る（MJAI のセッションは局ごとに履歴が空になる）
 * - 判断の直前までのイベントを送ったときの結果（acted が true）が、その判断の候補
 * - 候補ごとの期待値は、その行動を probe で仮に送ったときの局面の評価
 */
import type { Action, PlayerAction } from '../engine/actions';
import { newGame } from '../engine/game';
import { legalActions } from '../engine/legal';
import type { Paifu } from '../engine/paifu';
import { apply } from '../engine/reducer';
import type { GameState, RoundResult, Seat, TableState } from '../engine/state';
import { isRed, kindOf, type TileId } from '../engine/tile';
import { redactEvent, toPlayerView, type PlayerView } from '../engine/view';
import type { SessionOptions } from '../ai/miai/host';
import {
  actionToMjai,
  matchAction,
  MjaiConverter,
  type MjaiAction,
  type MjaiEvent,
  type MjaiResult,
} from '../ai/miai/mjai';
import { MIAI_BOT } from './miai-ai';

/** 局の区切り。actions[start] がその局を始めた行動（startRound / nextRound）、end は次の局の start */
export interface ReviewRound {
  /** 対局の中での通し番号（0 始まり） */
  index: number;
  table: TableState;
  start: number;
  end: number;
  /** 局の始まりの点数 */
  scores: number[];
  /** 局の結果（和了・流局）。牌譜が途中で終わっていれば null */
  result: RoundResult | null;
}

/** 判断の場面（Miai の検討がなくても分かる部分） */
export interface DecisionPoint {
  actionIndex: number;
  /** その局で自分が何回目の打牌の前か（1 始まり） */
  junme: number;
  kind: 'turn' | 'claim';
  actual: PlayerAction;
}

const isDecision = (a: Action, seat: Seat): a is { by: Seat; act: PlayerAction } =>
  a.by === seat && a.act.type !== 'yame' && a.act.type !== 'continue';

/**
 * 牌譜の再生。局の区切りと局の始まりの局面を覚えておき、任意の時点の局面をその局の始まりから作る。
 * 牌譜が壊れていれば（engine の版が違うなど）コンストラクタが例外を投げる
 */
export class GameReplay {
  readonly rounds: ReviewRound[] = [];
  /** rounds[i] の start の行動を適用する前の局面 */
  private readonly starts: GameState[] = [];
  readonly final: GameState;

  constructor(readonly paifu: Paifu) {
    let state = newGame(paifu.rules, paifu.seed);
    paifu.actions.forEach((a, i) => {
      const before = state;
      const r = apply(state, a);
      for (const ev of r.events) {
        if (ev.type === 'roundStart') {
          const last = this.rounds.at(-1);
          if (last) last.end = i;
          this.rounds.push({
            index: this.rounds.length,
            table: { ...ev.table },
            start: i,
            end: paifu.actions.length,
            scores: [...ev.scores],
            result: null,
          });
          this.starts.push(before);
        } else if (ev.type === 'roundEnd') {
          const last = this.rounds.at(-1);
          if (last) last.result = ev.result;
        }
      }
      state = r.state;
    });
    this.final = state;
  }

  /** actions[0..index) を適用した局面 */
  stateAt(index: number): GameState {
    let k = -1;
    for (let i = 0; i < this.rounds.length; i++) if (this.rounds[i]!.start <= index) k = i;
    let state = k >= 0 ? this.starts[k]! : newGame(this.paifu.rules, this.paifu.seed);
    const from = k >= 0 ? this.rounds[k]!.start : 0;
    const to = Math.min(index, this.paifu.actions.length);
    for (let i = from; i < to; i++) state = apply(state, this.paifu.actions[i]!).state;
    return state;
  }

  /** 指定した席の、その局の判断の場面 */
  decisions(seat: Seat, round: number): DecisionPoint[] {
    const r = this.rounds[round];
    if (!r) return [];
    const out: DecisionPoint[] = [];
    let state = this.starts[round]!;
    for (let i = r.start; i < r.end; i++) {
      const a = this.paifu.actions[i]!;
      if (isDecision(a, seat)) {
        out.push({
          actionIndex: i,
          junme: (state.round?.players[seat]?.discards.length ?? 0) + 1,
          kind: state.pending.kind === 'claim' ? 'claim' : 'turn',
          actual: a.act,
        });
      }
      state = apply(state, a).state;
    }
    return out;
  }
}

/** 牌譜を再生して局の区切りを返す */
export function scanRounds(paifu: Paifu): ReviewRound[] {
  return new GameReplay(paifu).rounds;
}

/** 判断の評価: 一致（Miai の 1 位）/ 次点（確率 CLOSE_PROB 以上）/ 悪手 / 選択肢が 1 つ / Miai が判断できなかった */
export type ReviewGrade = 'match' | 'close' | 'miss' | 'forced' | 'unknown';

/** 次点とみなす確率の下限 */
export const CLOSE_PROB = 0.05;

export interface ReviewCandidate {
  action: PlayerAction;
  /** Miai がこの手を選ぶ確率（同じ牌のツモ切り・手出しなどはまとめる） */
  prob: number;
  /** この手を選んだ後の局面の評価（pt）。測れない手（和了・見送りなど）は null */
  ev: number | null;
}

export interface ReviewStep {
  /** paifu.actions の何番目の判断か */
  actionIndex: number;
  /** その局で自分が何回目の打牌の前か（1 始まり） */
  junme: number;
  kind: 'turn' | 'claim';
  actual: PlayerAction;
  /** 確率の高い順。上位と、実際の選択（上位に入っていなくても）を含む */
  candidates: ReviewCandidate[];
  /** candidates のうち実際の選択の位置（なければ -1） */
  actualIndex: number;
  /** 実際の選択の確率（Miai が判断できなければ null） */
  actualProb: number | null;
  /** この局面の評価（最終的な得点の期待値、pt） */
  value: number | null;
  /** 評価の分布（value の区間ごとの確率） */
  valueHist: number[] | null;
  grade: ReviewGrade;
}

/** Miai の推論の窓口（MiaiPool と同じ形） */
export interface ReviewEngine {
  open(session: number, options: SessionOptions): Promise<void>;
  feed(session: number, events: MjaiEvent[], withOutcome?: boolean): Promise<MjaiResult>;
  probe(session: number, events: MjaiEvent[], withOutcome?: boolean): Promise<MjaiResult>;
}

export interface AnalyzeOptions {
  /** 使うセッションの番号 */
  session?: number;
  /** 期待値を測る候補の数（実際の選択は別に測る）。0 なら測らない */
  probeTop?: number;
  /** 画面に残す候補の数 */
  keep?: number;
  /** 中断の確認（true を返すと途中で止める） */
  cancelled?: () => boolean;
  /** 判断を 1 つ検討するたびに呼ぶ（done 件目 / その局の判断の数） */
  onProgress?: (done: number, total: number) => void;
}

/** 候補として受け取る数。こちらのルールで反則になる候補を飛ばしても足りるよう多めに */
const TOP_K = 48;

/** 評価の区間（Mikiri の format_v1: value_bins 64、support -6〜9） */
const VALUE_MIN = -6;
const VALUE_MAX = 9;

/**
 * 評価の 1 単位が何 pt か。mikiri.json の bot の重みから決まる（session_c_api.cpp の mikiri_bot_scoring_v2 と同じ式）。
 * B は 4 人 [6,6,6,1]（順位点 +45/+15/−15/−45）、3 人 [8,8,1]
 */
export function ptPerUnit(players: 3 | 4): number {
  const weights = players === 4 ? [6, 6, 6, 1] : [8, 8, 1];
  const raw = weights[players - 1]!;
  const unit = (players === 3 ? 17500 : 12500) / raw;
  const total = weights.reduce((a, b) => a + b, 0);
  const normalization = players === 3 ? 2 : 1.5;
  const scale = players === 3 ? 10500 : 10000;
  return (unit * total) / (normalization * scale);
}

/** 評価の分布から期待値（pt） */
export function expectedPt(hist: readonly number[], players: 3 | 4): number {
  const n = hist.length;
  if (n < 2) return 0;
  let sum = 0;
  let mass = 0;
  hist.forEach((p, i) => {
    sum += p * (VALUE_MIN + ((VALUE_MAX - VALUE_MIN) * i) / (n - 1));
    mass += p;
  });
  return mass > 0 ? (sum / mass) * ptPerUnit(players) : 0;
}

function valueOf(r: MjaiResult): number[] | null {
  const v = r['value_probs'];
  return Array.isArray(v) && v.every((x) => typeof x === 'number') ? (v as number[]) : null;
}

/**
 * 同じ選択とみなすかの鍵。打牌は牌の種類・赤・立直（ツモ切りか手出しかは区別しない）、
 * 鳴きは使う牌の種類と赤、ほかは行動の種類
 */
export function choiceKey(a: PlayerAction, view: PlayerView): string {
  const red = view.rules.redFives;
  const tile = (t: TileId) => `${kindOf(t)}${isRed(t, red) ? 'r' : ''}`;
  switch (a.type) {
    case 'discard':
      return `d:${tile(a.tile)}:${a.riichi === true ? 'r' : ''}`;
    case 'chi':
    case 'pon':
      return `${a.type}:${a.tiles.map(tile).sort().join(',')}`;
    case 'ankan':
      return `ankan:${a.kind}`;
    case 'kakan':
      return `kakan:${kindOf(a.tile)}`;
    default:
      return a.type;
  }
}

/** 候補の MJAI の行動を、probe に送るイベントにする（送れないものは null） */
function probeEvents(a: MjaiAction | null): MjaiEvent[] | null {
  if (!a) return null;
  switch (a.type) {
    case 'dahai':
      return [{ type: 'dahai', actor: a.actor, pai: a.pai, tsumogiri: a.tsumogiri }];
    case 'reach_dahai':
      return [
        { type: 'reach', actor: a.actor },
        { type: 'dahai', actor: a.actor, pai: a.pai, tsumogiri: a.tsumogiri },
      ];
    case 'chi':
    case 'pon':
    case 'daiminkan':
      return [{ type: a.type, actor: a.actor, target: a.target, pai: a.pai, consumed: a.consumed }];
    case 'ankan':
      return [{ type: 'ankan', actor: a.actor, consumed: a.consumed }];
    case 'kakan':
      return [{ type: 'kakan', actor: a.actor, pai: a.pai, consumed: a.consumed }];
    case 'kita':
      return [{ type: 'kita', actor: a.actor, pai: a.pai }];
    default:
      return null;
  }
}

function gradeOf(
  actualKey: string,
  ranked: { key: string; prob: number }[],
  legalChoices: number,
): ReviewGrade {
  if (legalChoices <= 1) return 'forced';
  if (ranked.length === 0) return 'unknown';
  if (ranked[0]!.key === actualKey) return 'match';
  const p = ranked.find((c) => c.key === actualKey)?.prob ?? 0;
  return p >= CLOSE_PROB ? 'close' : 'miss';
}

/**
 * 1 局分の、指定した席の判断を Miai で検討する。
 * engine のセッション options.session を開き直して使う（ほかの席・局と並べて使うなら番号を分ける）。
 */
export async function analyzeRound(
  paifu: Paifu,
  seat: Seat,
  round: ReviewRound,
  engine: ReviewEngine,
  options: AnalyzeOptions = {},
): Promise<ReviewStep[]> {
  const session = options.session ?? 0;
  const probeTop = options.probeTop ?? 3;
  const keep = options.keep ?? 5;
  const players = paifu.rules.players;
  const conv = new MjaiConverter(seat, players, paifu.rules.redFives);
  await engine.open(session, {
    seat,
    eastOnly: paifu.rules.length === 'tonpuu',
    bot: MIAI_BOT,
    topK: TOP_K,
  });

  let state = newGame(paifu.rules, paifu.seed);
  let pending: MjaiEvent[] = [...conv.gameStart()];
  let last: MjaiResult | null = null;
  const steps: ReviewStep[] = [];
  const total = paifu.actions.slice(round.start, round.end).filter((a) => isDecision(a, seat)).length;

  const flush = async (): Promise<void> => {
    if (pending.length === 0) return;
    const evs = pending;
    pending = [];
    last = await engine.feed(session, evs, true);
  };

  for (let i = 0; i < round.end; i++) {
    if (options.cancelled?.()) break;
    const action = paifu.actions[i]!;
    const inRound = i >= round.start;
    if (inRound && isDecision(action, seat)) {
      await flush();
      steps.push(await analyzeDecision(state, seat, action.act, i, last, engine, session, probeTop, keep));
      options.onProgress?.(steps.length, total);
      last = null;
    }
    const r = apply(state, action);
    state = r.state;
    const evs: MjaiEvent[] = [];
    for (const ev of r.events) evs.push(...conv.convert(redactEvent(ev, seat)));
    evs.push(...conv.declare(toPlayerView(state, seat)));
    // 局より前のイベントは送らない（start_game だけ先に積んである）。局の始まりの start_kyoku から送る
    if (inRound) pending.push(...evs);
  }
  return steps;
}

async function analyzeDecision(
  state: GameState,
  seat: Seat,
  actual: PlayerAction,
  actionIndex: number,
  last: MjaiResult | null,
  engine: ReviewEngine,
  session: number,
  probeTop: number,
  keep: number,
): Promise<ReviewStep> {
  const view = toPlayerView(state, seat);
  const legal = legalActions(state, seat);
  const players = state.rules.players;
  const kind = view.pending.kind === 'claim' ? 'claim' : 'turn';
  const junme = (state.round?.players[seat]?.discards.length ?? 0) + 1;
  const legalChoices = new Set(legal.map((a) => choiceKey(a, view))).size;
  const actualKey = choiceKey(actual, view);

  // 候補を合法手に当て、同じ選択の確率をまとめる
  const merged = new Map<string, { key: string; action: PlayerAction; prob: number; mjai: MjaiAction }>();
  if (last?.acted) {
    for (const c of last.top_k) {
      const a = matchAction(c.mjai, legal, view);
      if (!a) continue;
      const key = choiceKey(a, view);
      const m = merged.get(key);
      if (m) m.prob += c.prob;
      else merged.set(key, { key, action: a, prob: c.prob, mjai: c.mjai });
    }
  }
  const ranked = [...merged.values()].sort((a, b) => b.prob - a.prob);
  const hist = last ? valueOf(last) : null;
  const grade = last?.acted
    ? gradeOf(actualKey, ranked, legalChoices)
    : legalChoices <= 1
      ? 'forced'
      : 'unknown';

  const shown = ranked.slice(0, keep);
  const actualEntry = ranked.find((c) => c.key === actualKey);
  if (actualEntry && !shown.includes(actualEntry)) shown.push(actualEntry);
  if (!actualEntry && ranked.length > 0) {
    shown.push({
      key: actualKey,
      action: actual,
      prob: 0,
      mjai: actionToMjai(actual, view) ?? { type: 'none' },
    });
  }

  // 期待値: 上位 probeTop と実際の選択だけ測る
  const evs = new Map<string, number | null>();
  if (last?.acted && grade !== 'forced') {
    const targets = shown.slice(0, probeTop);
    const act = shown.find((c) => c.key === actualKey);
    if (act && !targets.includes(act)) targets.push(act);
    for (const c of targets) {
      const events = probeEvents(c.mjai);
      if (!events) {
        evs.set(c.key, null);
        continue;
      }
      try {
        const r = await engine.probe(session, events, true);
        const h = valueOf(r);
        evs.set(c.key, h ? expectedPt(h, players) : null);
      } catch {
        evs.set(c.key, null);
      }
    }
  }

  return {
    actionIndex,
    junme,
    kind,
    actual,
    // 実際の選択は、同じ種類の別の牌ではなく実際に切った牌で見せる
    candidates: shown.map((c) => ({
      action: c.key === actualKey ? actual : c.action,
      prob: c.prob,
      ev: evs.get(c.key) ?? null,
    })),
    actualIndex: shown.findIndex((c) => c.key === actualKey),
    actualProb: last?.acted ? (actualEntry?.prob ?? 0) : null,
    value: hist ? expectedPt(hist, players) : null,
    valueHist: hist,
    grade,
  };
}

/** 判断を集計する（一致率は選択肢が 1 つの手と Miai が判断できなかった手を除く） */
export function summarize(steps: readonly ReviewStep[]): {
  counted: number;
  match: number;
  close: number;
  miss: number;
  /** 悪手で失った期待値の合計（pt、測れた手だけ） */
  lost: number;
} {
  let counted = 0;
  let match = 0;
  let close = 0;
  let miss = 0;
  let lost = 0;
  for (const s of steps) {
    if (s.grade === 'forced' || s.grade === 'unknown') continue;
    counted++;
    if (s.grade === 'match') match++;
    else if (s.grade === 'close') close++;
    else {
      miss++;
      const best = s.candidates[0]?.ev;
      const mine = s.candidates[s.actualIndex]?.ev;
      // 期待値は推定なので、1 位の手のほうが低く出ることもある。そのときは 0 とする
      if (best != null && mine != null && best > mine) lost += best - mine;
    }
  }
  return { counted, match, close, miss, lost };
}
