import type { Action, ClaimAction, GameEvent, PlayerAction, TurnAction } from './actions';
import {
  allHandTiles,
  completesHand,
  isFirstTurn,
  isNagashi,
  isTenpai,
  ronScore,
  tsumoScore,
  waitsOf,
  winContextFor,
} from './analysis';
import { IllegalActionError } from './errors';
import { scoreWin, type ScoreResult } from './hand/score';
import { claimOptions, kuikaeKinds, legalActions, legalSystemActions, sameAction } from './legal';
import type { Meld } from './meld';
import { finalize, progress } from './progression';
import { nagashiPayments, notenPayments, settleWins, type Settlement, type WinToSettle } from './settlement';
import {
  nextSeat,
  seatsOf,
  type ClaimSource,
  type DrawReason,
  type GameState,
  type PlayerRoundState,
  type RoundResult,
  type RoundState,
  type Seat,
  type WinRecord,
} from './state';
import { kindOf, type TileId, type TileKind } from './tile';
import { createWall } from './wall';
import { createRng } from './rng';

export interface ApplyResult {
  state: GameState;
  events: GameEvent[];
}

const HAND_SIZE = 13;
const DRAGONS = [31, 32, 33];
const WINDS = [27, 28, 29, 30];

/**
 * 状態遷移。入力の state は変更せず、新しい state を返す。
 * 不正な行動は IllegalActionError を投げる（runner は事前に legalActions で検証する）。
 */
export function apply(state: GameState, action: Action): ApplyResult {
  const s = structuredClone(state);
  const ev: GameEvent[] = [];
  if (action.by === 'system') {
    if (!legalSystemActions(s).some((a) => sameAction(a, action.act))) {
      throw new IllegalActionError(`今は実行できないシステム行動: ${action.act.type}`);
    }
    if (action.act.type === 'startRound') startRound(s, ev);
    else nextRound(s, ev);
  } else {
    if (!legalActions(s, action.by).some((a) => sameAction(a, action.act))) {
      throw new IllegalActionError(`席${action.by}の不正な行動: ${JSON.stringify(action.act)}`);
    }
    applyPlayerAction(s, action.by, action.act, ev);
  }
  return { state: s, events: ev };
}

// ───────────────────────── 局の開始・終了 ─────────────────────────

function startRound(s: GameState, ev: GameEvent[]): void {
  const seats = seatsOf(s.rules);
  const wall = createWall(`${s.seed}#${s.roundSeq}`, s.rules);
  const diceRng = createRng(`${s.seed}#${s.roundSeq}#dice`);
  const dice: [number, number] = [diceRng.nextInt(6) + 1, diceRng.nextInt(6) + 1];
  s.roundSeq += 1;
  const players: PlayerRoundState[] = seats.map(() => ({
    hand: [],
    drawn: null,
    melds: [],
    discards: [],
    kita: [],
    riichi: null,
    temporaryFuriten: false,
    riichiFuriten: false,
    kuikae: [],
    pao: {},
  }));
  const round: RoundState = {
    dice,
    live: wall.live,
    dead: wall.dead,
    revealedIndicators: 1,
    pendingKanDora: 0,
    kans: [],
    players,
    interrupted: false,
    rinshanDraw: false,
    suukaikanPending: false,
  };
  const order = seats.map((_, i) => ((s.table.dealer + i) % seats.length) as Seat);
  for (let lap = 0; lap < 3; lap++) {
    for (const seat of order) players[seat]!.hand.push(...round.live.splice(0, 4));
  }
  for (const seat of order) players[seat]!.hand.push(...round.live.splice(0, 1));
  s.round = round;
  ev.push({
    type: 'roundStart',
    table: { ...s.table },
    doraIndicators: round.dead.indicators.slice(0, 1),
    scores: [...s.scores],
    dice,
  });
  for (const seat of order) ev.push({ type: 'deal', seat, hand: [...players[seat]!.hand], count: HAND_SIZE });
  draw(s, s.table.dealer, false, ev);
}

function nextRound(s: GameState, ev: GameEvent[]): void {
  const p = s.pending;
  if (p.kind !== 'roundEnd') return;
  if (p.gameOver) {
    const result = finalize(s);
    s.scores = result.standings.reduce(
      (acc, x) => {
        acc[x.seat] = x.score;
        return acc;
      },
      [...s.scores],
    );
    s.table.riichiSticks = 0;
    s.round = null;
    s.pending = { kind: 'gameEnd', result };
    ev.push({ type: 'gameEnd', result });
    return;
  }
  startRound(s, ev);
}

function finishRound(s: GameState, result: RoundResult, ev: GameEvent[]): void {
  result.deltas.forEach((d, i) => (s.scores[i]! += d));
  if (result.type === 'win') s.table.riichiSticks = 0;
  s.history.push({ table: { ...s.table }, result });
  ev.push({ type: 'roundEnd', result, scores: [...s.scores] });
  const prog = progress(s, result);
  s.table = prog.table;
  s.extension = prog.extension;
  if (prog.yameEligible) {
    s.pending = { kind: 'yame', seat: s.history.at(-1)!.table.dealer };
  } else {
    s.pending = { kind: 'roundEnd', result, gameOver: prog.gameOver };
  }
}

// ───────────────────────── プレイヤーの行動 ─────────────────────────

function applyPlayerAction(s: GameState, seat: Seat, act: PlayerAction, ev: GameEvent[]): void {
  const pending = s.pending;
  if (pending.kind === 'yame') {
    const last = s.history.at(-1)!;
    s.pending = { kind: 'roundEnd', result: last.result, gameOver: act.type === 'yame' };
    return;
  }
  if (pending.kind === 'claim') {
    respondClaim(s, seat, act as ClaimAction, ev);
    return;
  }
  applyTurnAction(s, seat, act as TurnAction, ev);
}

function applyTurnAction(s: GameState, seat: Seat, act: TurnAction, ev: GameEvent[]): void {
  const r = s.round!;
  const p = r.players[seat]!;
  switch (act.type) {
    case 'tsumo': {
      const score = tsumoScore(s, seat)!;
      endWithWins(s, [{ winner: seat, loser: null, tile: p.drawn!, score }], ev);
      return;
    }
    case 'kyuushu': {
      const hand = allHandTiles(p);
      endWithDraw(s, 'kyuushu', ev, [{ seat, hand }]);
      return;
    }
    case 'discard':
      discard(s, seat, act.tile, act.riichi === true, ev);
      return;
    case 'ankan': {
      revealPendingKanDora(s, ev);
      const tiles = allHandTiles(p).filter((t) => kindOf(t) === act.kind);
      openClaimOrContinue(s, seat, tiles[0]!, 'ankan', ev);
      return;
    }
    case 'kakan': {
      revealPendingKanDora(s, ev);
      takeFromHand(p, [act.tile]);
      openClaimOrContinue(s, seat, act.tile, 'kakan', ev);
      return;
    }
    case 'kita': {
      const tile =
        p.drawn !== null && kindOf(p.drawn) === 30 ? p.drawn : allHandTiles(p).find((t) => kindOf(t) === 30)!;
      takeFromHand(p, [tile]);
      openClaimOrContinue(s, seat, tile, 'kita', ev);
      return;
    }
  }
}

/** 手牌（ツモ牌を含む）から指定の牌を取り除き、ツモ牌は手牌に入れる */
function takeFromHand(p: PlayerRoundState, tiles: readonly TileId[]): void {
  const all = allHandTiles(p);
  for (const t of tiles) {
    const i = all.indexOf(t);
    if (i < 0) throw new IllegalActionError(`手牌にない牌: ${t}`);
    all.splice(i, 1);
  }
  p.hand = all;
  p.drawn = null;
}

function discard(s: GameState, seat: Seat, tile: TileId, riichi: boolean, ev: GameEvent[]): void {
  const r = s.round!;
  const p = r.players[seat]!;
  const tsumogiri = tile === p.drawn;
  const first = isFirstTurn(s, seat);
  takeFromHand(p, [tile]);
  if (p.riichi) p.riichi.ippatsu = false;
  if (riichi) p.riichi = { double: first, ippatsu: true, accepted: false };
  p.discards.push({ tile, tsumogiri, riichi });
  p.temporaryFuriten = false;
  p.kuikae = [];
  r.rinshanDraw = false;
  ev.push({ type: 'discard', seat, tile, tsumogiri, riichi });
  revealPendingKanDora(s, ev);
  openClaimOrContinue(s, seat, tile, 'discard', ev);
}

// ───────────────────────── 鳴き・ロンの受付 ─────────────────────────

function openClaimOrContinue(
  s: GameState,
  from: Seat,
  tile: TileId,
  source: ClaimSource,
  ev: GameEvent[],
): void {
  const r = s.round!;
  const responders: Seat[] = [];
  for (const seat of seatsOf(s.rules)) {
    if (seat === from) continue;
    if (claimOptions(s, seat, tile, from, source).length > 0) responders.push(seat);
    else if (source !== 'ankan' && completesHand(r.players[seat]!, tile)) markMissedWin(r.players[seat]!);
  }
  if (responders.length === 0) {
    continueAfterClaim(s, from, tile, source, ev);
    return;
  }
  s.pending = { kind: 'claim', tile, from, source, responders, responses: [] };
}

function markMissedWin(p: PlayerRoundState): void {
  p.temporaryFuriten = true;
  if (p.riichi) p.riichiFuriten = true;
}

function respondClaim(s: GameState, seat: Seat, act: ClaimAction, ev: GameEvent[]): void {
  const pending = s.pending;
  if (pending.kind !== 'claim') return;
  pending.responses.push({ seat, action: act });
  if (pending.responses.length < pending.responders.length) return;

  const r = s.round!;
  const { tile, from, source } = pending;
  const n = s.rules.players;
  const distance = (x: Seat) => (x - from + n) % n;
  const rons = pending.responses
    .filter((x) => x.action.type === 'ron')
    .map((x) => x.seat)
    .sort((a, b) => distance(a) - distance(b));

  // ロンしなかった和了可能者は見逃しフリテン
  for (const x of pending.responses) {
    if (x.action.type !== 'ron' && completesHand(r.players[x.seat]!, tile)) markMissedWin(r.players[x.seat]!);
  }

  if (rons.length > 0) {
    if (rons.length === 3 && s.rules.multiRon.triple === 'abortiveDraw') {
      endWithDraw(s, 'sanchahou', ev, []);
      return;
    }
    let winners = rons;
    if (rons.length === 2 && !s.rules.multiRon.double) winners = rons.slice(0, 1);
    if (rons.length >= 3 && s.rules.multiRon.triple === 'headBump') winners = rons.slice(0, 1);
    if (source === 'discard') r.players[from]!.discards.at(-1)!.calledBy = winners[0]!;
    endWithWins(
      s,
      winners.map((w) => ({ winner: w, loser: from, tile, score: ronScore(s, w, tile, source)! })),
      ev,
    );
    return;
  }

  const call =
    pending.responses.find((x) => x.action.type === 'pon' || x.action.type === 'minkan') ??
    pending.responses.find((x) => x.action.type === 'chi');
  if (call) {
    doCall(s, call.seat, from, tile, call.action, ev);
    return;
  }
  continueAfterClaim(s, from, tile, source, ev);
}

/** 誰もロン・鳴きをしなかったときの続き */
function continueAfterClaim(
  s: GameState,
  from: Seat,
  tile: TileId,
  source: ClaimSource,
  ev: GameEvent[],
): void {
  const r = s.round!;
  const p = r.players[from]!;
  switch (source) {
    case 'discard':
      afterDiscardPassed(s, from, ev);
      return;
    case 'kakan': {
      const meld = p.melds.find((m) => m.type === 'pon' && kindOf(m.tiles[0]!) === kindOf(tile));
      if (!meld || meld.type !== 'pon') throw new Error('加槓の元になるポンがない');
      const idx = p.melds.indexOf(meld);
      const kakan: Meld = {
        type: 'kakan',
        tiles: [...meld.tiles, tile],
        called: meld.called,
        from: meld.from,
        added: tile,
      };
      p.melds[idx] = kakan;
      ev.push({ type: 'call', seat: from, meld: kakan });
      afterKan(s, from, false, ev);
      return;
    }
    case 'ankan': {
      const tiles = allHandTiles(p).filter((t) => kindOf(t) === kindOf(tile));
      takeFromHand(p, tiles);
      const meld: Meld = { type: 'ankan', tiles };
      p.melds.push(meld);
      ev.push({ type: 'call', seat: from, meld });
      afterKan(s, from, true, ev);
      return;
    }
    case 'kita':
      p.kita.push(tile);
      ev.push({ type: 'kita', seat: from, tile });
      interrupt(r);
      draw(s, from, true, ev);
      return;
  }
}

function interrupt(r: RoundState): void {
  r.interrupted = true;
  for (const q of r.players) if (q.riichi) q.riichi.ippatsu = false;
}

function afterKan(s: GameState, seat: Seat, closed: boolean, ev: GameEvent[]): void {
  const r = s.round!;
  r.kans.push(seat);
  interrupt(r);
  if (s.rules.kanDora) {
    if (closed || s.rules.openKanDoraTiming === 'immediate') revealKanDora(s, ev);
    else r.pendingKanDora += 1;
  }
  if (s.rules.abortiveDraws.suukaikan && r.kans.length === 4 && new Set(r.kans).size > 1) {
    r.suukaikanPending = true;
  }
  draw(s, seat, true, ev);
}

function revealKanDora(s: GameState, ev: GameEvent[]): void {
  const r = s.round!;
  if (r.revealedIndicators >= r.dead.indicators.length) return;
  r.revealedIndicators += 1;
  ev.push({ type: 'doraRevealed', indicator: r.dead.indicators[r.revealedIndicators - 1]! });
}

function revealPendingKanDora(s: GameState, ev: GameEvent[]): void {
  const r = s.round!;
  while (r.pendingKanDora > 0) {
    r.pendingKanDora -= 1;
    revealKanDora(s, ev);
  }
}

function doCall(s: GameState, seat: Seat, from: Seat, tile: TileId, act: ClaimAction, ev: GameEvent[]): void {
  const r = s.round!;
  const p = r.players[seat]!;
  r.players[from]!.discards.at(-1)!.calledBy = seat;
  interrupt(r);
  let meld: Meld;
  if (act.type === 'minkan') {
    const used = p.hand.filter((t) => kindOf(t) === kindOf(tile)).slice(0, 3);
    takeFromHand(p, used);
    meld = { type: 'minkan', tiles: [...used, tile], called: tile, from };
  } else if (act.type === 'pon' || act.type === 'chi') {
    takeFromHand(p, act.tiles);
    meld = { type: act.type, tiles: [...act.tiles, tile], called: tile, from };
    p.kuikae = kuikaeKinds(s, act.type, act.tiles, tile);
  } else {
    throw new Error(`鳴きではない行動: ${act.type}`);
  }
  p.melds.push(meld);
  ev.push({ type: 'call', seat, meld });
  checkPao(s, p, meld, from);
  if (meld.type === 'minkan') {
    revealPendingKanDora(s, ev);
    afterKan(s, seat, false, ev);
    return;
  }
  s.pending = { kind: 'turn', seat, afterCall: true };
}

/** 大三元・大四喜を確定させる鳴きなら責任払いを記録する */
function checkPao(s: GameState, p: PlayerRoundState, meld: Meld, from: Seat): void {
  if (meld.type !== 'pon' && meld.type !== 'minkan') return;
  const k = kindOf(meld.tiles[0]!);
  const tripletKinds = p.melds.filter((m) => m.type !== 'chi').map((m) => kindOf(m.tiles[0]!) as number);
  if (s.rules.pao.daisangen && DRAGONS.includes(k) && DRAGONS.every((d) => tripletKinds.includes(d))) {
    p.pao.daisangen = from;
  }
  if (s.rules.pao.daisuushii && WINDS.includes(k) && WINDS.every((w) => tripletKinds.includes(w))) {
    p.pao.daisuushii = from;
  }
}

function afterDiscardPassed(s: GameState, from: Seat, ev: GameEvent[]): void {
  const r = s.round!;
  const p = r.players[from]!;
  const last = p.discards.at(-1)!;
  if (last.riichi && p.riichi && !p.riichi.accepted) {
    p.riichi.accepted = true;
    s.scores[from]! -= 1000;
    s.table.riichiSticks += 1;
    ev.push({
      type: 'riichiAccepted',
      seat: from,
      scores: [...s.scores],
      riichiSticks: s.table.riichiSticks,
    });
    if (
      s.rules.abortiveDraws.suuchaRiichi &&
      s.rules.players === 4 &&
      r.players.every((q) => q.riichi?.accepted)
    ) {
      endWithDraw(s, 'suuchaRiichi', ev, []);
      return;
    }
  }
  if (
    s.rules.abortiveDraws.suufon &&
    s.rules.players === 4 &&
    !r.interrupted &&
    r.players.every((q) => q.discards.length === 1)
  ) {
    const kinds = r.players.map((q) => kindOf(q.discards[0]!.tile) as number);
    if (WINDS.includes(kinds[0]!) && kinds.every((k) => k === kinds[0])) {
      endWithDraw(s, 'suufon', ev, []);
      return;
    }
  }
  if (r.suukaikanPending) {
    endWithDraw(s, 'suukaikan', ev, []);
    return;
  }
  if (r.live.length === 0) {
    endWithDraw(s, 'exhaustive', ev, []);
    return;
  }
  draw(s, nextSeat(from, s.rules.players), false, ev);
}

/** ツモ。嶺上牌なら王牌から取り、ツモ山の最後の牌を王牌へ移す（王牌の枚数を保つ） */
function draw(s: GameState, seat: Seat, rinshan: boolean, ev: GameEvent[]): void {
  const r = s.round!;
  let tile: TileId | undefined;
  if (rinshan) {
    tile = r.dead.rinshan.shift();
    const moved = r.live.pop();
    if (moved !== undefined) r.dead.rinshan.push(moved);
  } else {
    tile = r.live.shift();
  }
  if (tile === undefined) {
    endWithDraw(s, 'exhaustive', ev, []);
    return;
  }
  r.players[seat]!.drawn = tile;
  r.rinshanDraw = rinshan;
  s.pending = { kind: 'turn', seat, afterCall: false };
  ev.push({ type: 'draw', seat, tile, rinshan });
}

// ───────────────────────── 和了・流局 ─────────────────────────

interface WinInput {
  winner: Seat;
  loser: Seat | null;
  tile: TileId;
  score: ScoreResult;
}

function endWithWins(s: GameState, wins: WinInput[], ev: GameEvent[]): void {
  const r = s.round!;
  const records: WinRecord[] = [];
  const toSettle: WinToSettle[] = [];
  for (const w of wins) {
    const p = r.players[w.winner]!;
    const { paoSeat, paoBase } = paoOf(p, w.score);
    records.push({
      winner: w.winner,
      loser: w.loser,
      hand: w.loser === null ? allHandTiles(p) : [...p.hand, w.tile],
      melds: p.melds,
      winningTile: w.tile,
      score: w.score,
      uraIndicators: p.riichi && s.rules.uraDora ? r.dead.uraIndicators.slice(0, r.revealedIndicators) : [],
      pao: paoSeat,
    });
    toSettle.push({
      winner: w.winner,
      loser: w.loser,
      base: w.score.base,
      isDealer: w.winner === s.table.dealer,
      paoBase,
      pao: paoSeat,
    });
  }
  const { deltas, transfers } = settleWins(s, toSettle);
  finishRound(s, { type: 'win', wins: records, deltas, transfers }, ev);
}

function paoOf(p: PlayerRoundState, score: ScoreResult): { paoSeat: Seat | null; paoBase: number } {
  let paoSeat: Seat | null = null;
  let mult = 0;
  for (const y of score.yakuman) {
    if (y.id === 'daisangen' && p.pao.daisangen !== undefined) {
      paoSeat = p.pao.daisangen;
      mult += y.multiplier;
    }
    if (y.id === 'daisuushii' && p.pao.daisuushii !== undefined) {
      paoSeat ??= p.pao.daisuushii;
      if (paoSeat === p.pao.daisuushii) mult += y.multiplier;
    }
  }
  return { paoSeat, paoBase: 8000 * mult };
}

function endWithDraw(
  s: GameState,
  reason: DrawReason,
  ev: GameEvent[],
  revealed: { seat: Seat; hand: TileId[] }[],
): void {
  const r = s.round!;
  const n = s.rules.players;
  let tenpai: Seat[] = [];
  let nagashi: Seat[] = [];
  let settled: Settlement = { deltas: new Array<number>(n).fill(0), transfers: [] };
  if (reason === 'exhaustive') {
    tenpai = seatsOf(s.rules).filter((seat) => isTenpaiForDraw(s, seat));
    nagashi = s.rules.nagashiMangan ? seatsOf(s.rules).filter((seat) => isNagashi(r.players[seat]!)) : [];
    settled = nagashi.length > 0 ? nagashiPayments(s, nagashi) : notenPayments(s, tenpai);
    revealed = tenpai.map((seat) => ({ seat, hand: [...r.players[seat]!.hand] }));
  } else {
    ev.push({ type: 'abortiveDraw', reason });
  }
  finishRound(s, { type: 'draw', reason, tenpai, revealed, nagashi, ...settled }, ev);
}

/** 荒牌流局時のテンパイ判定。形式テンパイなしなら、役のある待ちが必要 */
function isTenpaiForDraw(s: GameState, seat: Seat): boolean {
  const p = s.round!.players[seat]!;
  if (!isTenpai(p.hand, p.melds.length)) return false;
  if (s.rules.keishikiTenpai || p.riichi) return true;
  const ws: TileKind[] = waitsOf(p.hand, p.melds.length);
  return ws.some((k) => {
    const tile = (k * 4) as TileId;
    return scoreWin(winContextFor(s, seat, tile, { tsumo: false }), s.rules) !== null;
  });
}
