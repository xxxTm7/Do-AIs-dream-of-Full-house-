import { describe, expect, it } from 'vitest';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import type { RuleConfig } from '../rules/types';
import type { Action, PlayerAction } from './actions';
import { checkInvariants } from './invariants';
import { legalActions } from './legal';
import { apply } from './reducer';
import type { GameState, Seat } from './state';
import { setupRound } from './testing/setup';
import { kindOf, parseKinds, type TileId } from './tile';

const k = (s: string) => parseKinds(s)[0]!;
const find = (s: GameState, seat: Seat, notation: string): TileId => {
  const p = s.round!.players[seat]!;
  const t = [...p.hand, ...(p.drawn === null ? [] : [p.drawn])].find((x) => kindOf(x) === k(notation));
  if (t === undefined) throw new Error(`席${seat}に${notation}がない`);
  return t;
};
const act = (s: GameState, by: Seat, a: PlayerAction) => {
  const r = apply(s, { by, act: a } as Action);
  checkInvariants(r.state);
  return r;
};
/** 応答待ちの全員がパス */
const passAll = (s: GameState): GameState => {
  let t = s;
  while (t.pending.kind === 'claim') {
    const c = t.pending;
    const seat = c.responders.find((x) => !c.responses.some((r) => r.seat === x))!;
    t = act(t, seat, { type: 'pass' }).state;
  }
  return t;
};
const rules = (over: Partial<RuleConfig> = {}): RuleConfig => ({ ...structuredClone(STANDARD_4P), ...over });

// 断幺九の5索単騎待ち
const TANKI_5S = '234m678m234p678p5s';
const KOKUSHI_ISH = '19m19p19s1234567z';

describe('複数ロン', () => {
  it('トリプルロンは初期値で流局（三家和）', () => {
    const s = setupRound(STANDARD_4P, [KOKUSHI_ISH, TANKI_5S, TANKI_5S, TANKI_5S], ['0s']);
    let { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '5s') });
    expect(state.pending.kind).toBe('claim');
    for (const seat of [1, 2, 3] as Seat[]) state = act(state, seat, { type: 'ron' }).state;
    const res = state.history.at(-1)!.result;
    expect(res.type === 'draw' && res.reason).toBe('sanchahou');
    expect(state.table.dealer).toBe(0);
    expect(state.table.honba).toBe(1);
  });

  it('ダブロンは両者が和了し、積み棒・供託は放銃者に近い方', () => {
    const s = setupRound(STANDARD_4P, [KOKUSHI_ISH, TANKI_5S, TANKI_5S, '123m456m789m11z22z'], ['0s']);
    s.table.honba = 1;
    let { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '5s') });
    state = act(state, 2, { type: 'ron' }).state;
    state = act(state, 1, { type: 'ron' }).state;
    const res = state.history.at(-1)!.result;
    if (res.type !== 'win') throw new Error('和了していない');
    expect(res.wins.map((w) => w.winner)).toEqual([1, 2]);
    // 席1と席2の得点差は積み棒300点分
    expect(res.deltas[1]! - res.deltas[2]!).toBe(300);
  });

  it('ダブロンなしの設定では頭ハネ', () => {
    const r = rules({ multiRon: { double: false, triple: 'abortiveDraw' } });
    const s = setupRound(r, [KOKUSHI_ISH, TANKI_5S, TANKI_5S, '123m456m789m11z22z'], ['0s']);
    let { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '5s') });
    state = act(state, 2, { type: 'ron' }).state;
    state = act(state, 1, { type: 'ron' }).state;
    const res = state.history.at(-1)!.result;
    if (res.type !== 'win') throw new Error('和了していない');
    expect(res.wins.map((w) => w.winner)).toEqual([1]);
  });
});

describe('フリテン', () => {
  const others = ['123m456m789m11z22z', '123m456m789m33z44z'];

  it('ロンを見逃すと同巡内フリテン、自分の打牌で解除', () => {
    const s = setupRound(STANDARD_4P, [KOKUSHI_ISH, TANKI_5S, ...others], ['0s', '9s']);
    let { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '5s') });
    state = act(state, 1, { type: 'pass' }).state;
    expect(state.round!.players[1]!.temporaryFuriten).toBe(true);
    state = act(state, 1, { type: 'discard', tile: find(state, 1, '9s') }).state;
    expect(state.round!.players[1]!.temporaryFuriten).toBe(false);
  });

  it('自分の河に待ち牌があるとロンの選択肢が出ない', () => {
    const s = setupRound(STANDARD_4P, [KOKUSHI_ISH, TANKI_5S, ...others], ['9s', '0s', '5s']);
    let { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '9s') });
    state = passAll(state);
    // 席1: 赤5索をツモり、通常の5索を捨てる（待ちは赤5索で継続、河に5索）
    const plain5 = state.round!.players[1]!.hand.find((t) => kindOf(t) === k('5s'))!;
    state = passAll(act(state, 1, { type: 'discard', tile: plain5 }).state);
    // 席2: 5索をツモ切り → 席1はフリテンなので応答者にならない
    state = act(state, 2, { type: 'discard', tile: state.round!.players[2]!.drawn! }).state;
    expect(state.pending).toEqual({ kind: 'turn', seat: 3, afterCall: false });
  });
});

describe('立直', () => {
  const others = ['19m19p19s1234z555z', '19m19p19s1234z666z', '19m19p19s1234z777z'];

  it('立直宣言牌が通ると1000点を供託し、以後はツモ切りのみ', () => {
    const s = setupRound(STANDARD_4P, ['234m678m234p678p1z', ...others], ['5s', '8s', '8s', '8s', '2s']);
    const riichi = legalActions(s, 0).find(
      (a) => a.type === 'discard' && a.riichi && kindOf(a.tile) === k('1z'),
    );
    expect(riichi).toBeDefined();
    let state = passAll(act(s, 0, riichi!).state);
    expect(state.scores[0]).toBe(24000);
    expect(state.table.riichiSticks).toBe(1);
    for (const seat of [1, 2, 3] as Seat[]) {
      state = passAll(act(state, seat, { type: 'discard', tile: state.round!.players[seat]!.drawn! }).state);
    }
    const discards = legalActions(state, 0).filter((a) => a.type === 'discard');
    expect(discards).toEqual([{ type: 'discard', tile: state.round!.players[0]!.drawn }]);
  });

  it('立直一発ツモで一発がつく', () => {
    const s = setupRound(STANDARD_4P, ['234m678m234p678p1z', ...others], ['5s', '8s', '8s', '8s', '5s']);
    const riichi = legalActions(s, 0).find(
      (a) => a.type === 'discard' && a.riichi && kindOf(a.tile) === k('1z'),
    )!;
    let state = passAll(act(s, 0, riichi).state);
    for (const seat of [1, 2, 3] as Seat[]) {
      state = passAll(act(state, seat, { type: 'discard', tile: state.round!.players[seat]!.drawn! }).state);
    }
    expect(legalActions(state, 0)).toContainEqual({ type: 'tsumo' });
    state = act(state, 0, { type: 'tsumo' }).state;
    const res = state.history.at(-1)!.result;
    if (res.type !== 'win') throw new Error('和了していない');
    expect(res.wins[0]!.score.yaku.map((y) => y.id)).toEqual(
      expect.arrayContaining(['doubleRiichi', 'ippatsu', 'menzenTsumo', 'tanyao']),
    );
  });
});

describe('鳴き', () => {
  it('ポンの後は鳴いた牌と同じ種類を捨てられない（食い替えなし）', () => {
    const s = setupRound(
      STANDARD_4P,
      ['123m456p789s1234z', '11z23m456p789s567m', '19m19p19s234z55z66z', '19m19p19s234z77z88s'],
      ['1z'],
    );
    let { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '1z') });
    const pon = legalActions(state, 1).find((a) => a.type === 'pon')!;
    expect(pon).toBeDefined();
    state = act(state, 1, pon).state;
    state = passAll(state);
    expect(state.pending).toEqual({ kind: 'turn', seat: 1, afterCall: true });
    expect(state.round!.interrupted).toBe(true);
    const discardKinds = legalActions(state, 1).map((a) => (a.type === 'discard' ? kindOf(a.tile) : -1));
    expect(discardKinds).not.toContain(k('1z'));
  });

  it('チーは下家のみ', () => {
    const s = setupRound(
      STANDARD_4P,
      ['123m789p789s1234z', '45m123p456p789s11z', '45m123p456p789s22z', '45m123p456p789s33z'],
      ['6m'],
    );
    const { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '6m') });
    expect(legalActions(state, 1).some((a) => a.type === 'chi')).toBe(true);
    expect(legalActions(state, 2).some((a) => a.type === 'chi')).toBe(false);
  });

  it('三麻ではチーできない', () => {
    const s = setupRound(
      STANDARD_3P,
      ['19m123p789s1234z5z', '19m345p678p789s11z', '19m345p678p789s22z'],
      ['6p'],
    );
    const { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '6p') });
    expect(legalActions(state, 1).some((a) => a.type === 'chi')).toBe(false);
  });

  it('白・發を副露した相手に中をポンさせると責任払い', () => {
    const s = setupRound(
      STANDARD_4P,
      ['123m456p789s1234z', '555z666z77z456p12m', '19m19p19s234z88s77s', '19m19p19s234z22s33s'],
      ['7z'],
    );
    const p1 = s.round!.players[1]!;
    const white = p1.hand.filter((t) => kindOf(t) === k('5z'));
    const green = p1.hand.filter((t) => kindOf(t) === k('6z'));
    p1.hand = p1.hand.filter((t) => !white.includes(t) && !green.includes(t));
    p1.melds = [
      { type: 'pon', tiles: white, called: white[0]!, from: 2 },
      { type: 'pon', tiles: green, called: green[0]!, from: 3 },
    ];
    let { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '7z') });
    const pon = legalActions(state, 1).find((a) => a.type === 'pon')!;
    state = passAll(act(state, 1, pon).state);
    expect(state.round!.players[1]!.pao).toEqual({ daisangen: 0 });
  });
});

describe('槓', () => {
  it('暗槓で槓ドラが即座にめくれ、嶺上牌をツモる', () => {
    const s = setupRound(STANDARD_4P, ['1111m456p789s123z', '*13', '*13', '*13'], ['5z']);
    const { state, events } = act(s, 0, { type: 'ankan', kind: k('1m') });
    expect(state.round!.revealedIndicators).toBe(2);
    expect(events.some((e) => e.type === 'draw' && e.rinshan)).toBe(true);
    expect(state.round!.players[0]!.melds[0]!.type).toBe('ankan');
    expect(state.round!.live).toHaveLength(s.round!.live.length - 1);
    expect(state.round!.dead.rinshan).toHaveLength(4);
  });

  it('大明槓の槓ドラは打牌後にめくれる', () => {
    const s = setupRound(STANDARD_4P, ['123m456p789s234z5z', '111z456p789s123m5m', '*13', '*13'], ['1z']);
    let { state } = act(s, 0, { type: 'discard', tile: find(s, 0, '1z') });
    state = passAll(act(state, 1, { type: 'minkan' }).state);
    expect(state.round!.revealedIndicators).toBe(1);
    const r = act(state, 1, { type: 'discard', tile: state.round!.players[1]!.drawn! });
    expect(r.events.some((e) => e.type === 'doraRevealed')).toBe(true);
    expect(r.state.round!.revealedIndicators).toBe(2);
  });

  it('槓ドラなしの設定ではめくらない', () => {
    const s = setupRound(rules({ kanDora: false }), ['1111m456p789s123z', '*13', '*13', '*13'], ['5z']);
    expect(act(s, 0, { type: 'ankan', kind: k('1m') }).state.round!.revealedIndicators).toBe(1);
  });
});

describe('三麻の北抜き', () => {
  const dealer = '19m19p19s123z5677z';

  it('北を抜くと抜き北になり、嶺上牌から補充。九種九牌などの権利が消える', () => {
    const s = setupRound(STANDARD_3P, [dealer, '*13', '*13'], ['4z']);
    expect(legalActions(s, 0)).toContainEqual({ type: 'kita' });
    expect(legalActions(s, 0)).toContainEqual({ type: 'kyuushu' });
    const { state, events } = act(passAll(s), 0, { type: 'kita' });
    const after = passAll(state);
    expect(after.round!.players[0]!.kita).toHaveLength(1);
    expect(events.some((e) => e.type === 'draw' && e.rinshan) || after.round!.rinshanDraw).toBe(true);
    expect(after.round!.interrupted).toBe(true);
    expect(after.round!.players[0]!.discards).toHaveLength(0);
    expect(legalActions(after, 0).some((a) => a.type === 'kyuushu')).toBe(false);
  });

  it('北の単騎待ちは抜き北をロンできる（槍北）が、槍槓はつかない', () => {
    const s = setupRound(STANDARD_3P, [dealer, '123p456p789p111s4z', '*13'], ['4z']);
    const { state } = act(s, 0, { type: 'kita' });
    expect(state.pending.kind).toBe('claim');
    expect(legalActions(state, 1)).toContainEqual({ type: 'ron' });
    let done = act(state, 1, { type: 'ron' }).state;
    done = passAll(done);
    const res = done.history.at(-1)!.result;
    if (res.type !== 'win') throw new Error('和了していない');
    expect(res.wins[0]!.score.yaku.map((y) => y.id)).toContain('ittsu');
    expect(res.wins[0]!.score.yaku.map((y) => y.id)).not.toContain('chankan');
  });
});
