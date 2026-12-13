import { describe, expect, it } from 'vitest';
import { STANDARD_4P } from '../rules/presets';
import type { Action } from './actions';
import { IllegalActionError } from './errors';
import { newGame } from './game';
import { checkInvariants } from './invariants';
import { legalActions } from './legal';
import { replay, type Paifu } from './paifu';
import { apply } from './reducer';
import type { GameState, Seat } from './state';
import { simpleBotAction } from './testing/simple-bot';
import type { TileId } from './tile';

const start = (seed = 'test'): GameState =>
  apply(newGame(STANDARD_4P, seed), { by: 'system', act: { type: 'startRound' } }).state;

/** 1局を単純ボットで最後まで回し、行動列と最終状態を返す */
function playRound(seed: string, check = true): { actions: Action[]; state: GameState } {
  let state = newGame(STANDARD_4P, seed);
  const actions: Action[] = [{ by: 'system', act: { type: 'startRound' } }];
  state = apply(state, actions[0]!).state;
  for (let guard = 0; guard < 500; guard++) {
    if (check) checkInvariants(state);
    const pending = state.round!.pending;
    if (pending.kind === 'roundEnd') return { actions, state };
    const action: Action = { by: pending.seat, act: simpleBotAction(state, pending.seat) };
    actions.push(action);
    state = apply(state, action).state;
  }
  throw new Error('局が終わらない');
}

describe('配牌とツモ', () => {
  it('親は13枚＋ツモ1枚、子は13枚。残り山は69枚', () => {
    const s = start();
    const r = s.round!;
    expect(r.players.map((p) => p.hand.length)).toEqual([13, 13, 13, 13]);
    expect(r.players.map((p) => p.drawn !== null)).toEqual([true, false, false, false]);
    expect(r.live).toHaveLength(69);
    expect(r.pending).toEqual({ kind: 'turn', seat: 0 });
    checkInvariants(s);
  });

  it('apply は入力の状態を変更しない', () => {
    const s = start();
    const snapshot = structuredClone(s);
    apply(s, { by: 0, act: { type: 'discard', tile: s.round!.players[0]!.drawn! } });
    expect(s).toEqual(snapshot);
  });

  it('打牌すると次の席がツモる', () => {
    const s = start();
    const tile = s.round!.players[0]!.hand[0]!;
    const { state, events } = apply(s, { by: 0, act: { type: 'discard', tile } });
    const r = state.round!;
    expect(r.players[0]!.discards).toEqual([{ tile, tsumogiri: false }]);
    expect(r.players[0]!.hand).toHaveLength(13);
    expect(r.players[0]!.drawn).toBeNull();
    expect(r.pending).toEqual({ kind: 'turn', seat: 1 });
    expect(events.map((e) => e.type)).toEqual(['discard', 'draw']);
  });
});

describe('不正な行動', () => {
  it('手番でない席の打牌は拒否', () => {
    const s = start();
    const tile = s.round!.players[1]!.hand[0]!;
    expect(() => apply(s, { by: 1, act: { type: 'discard', tile } })).toThrow(IllegalActionError);
  });

  it('持っていない牌の打牌は拒否', () => {
    const s = start();
    const notMine = s.round!.players[1]!.hand[0]!;
    expect(() => apply(s, { by: 0, act: { type: 'discard', tile: notMine } })).toThrow(IllegalActionError);
  });

  it('和了形でなければツモ和了は拒否', () => {
    const s = start('no-agari');
    const legal = legalActions(s, 0);
    if (!legal.some((a) => a.type === 'tsumo')) {
      expect(() => apply(s, { by: 0, act: { type: 'tsumo' } })).toThrow(IllegalActionError);
    }
  });

  it('局の途中で startRound は拒否', () => {
    expect(() => apply(start(), { by: 'system', act: { type: 'startRound' } })).toThrow(IllegalActionError);
  });
});

describe('ツモ和了', () => {
  it('和了形ならツモ和了でき、局が終わる', () => {
    const s = start();
    // 親の手牌を 123456789p 東東東 南南 に差し替える（他の場所の牌と交換して保存則を保つ）
    const wantKinds = [9, 10, 11, 12, 13, 14, 15, 16, 17, 27, 27, 27, 28, 28];
    const used = new Set<number>();
    const pick = (kind: number): TileId => {
      for (let c = 0; c < 4; c++) {
        const id = kind * 4 + c;
        if (!used.has(id)) {
          used.add(id);
          return id as TileId;
        }
      }
      throw new Error('牌が足りない');
    };
    const newHand = wantKinds.map(pick);
    swapInto(s, 0, newHand);
    checkInvariants(s);
    expect(legalActions(s, 0)).toContainEqual({ type: 'tsumo' });
    const { state, events } = apply(s, { by: 0, act: { type: 'tsumo' } });
    expect(state.round!.pending.kind).toBe('roundEnd');
    expect(events.at(-1)?.type).toBe('roundEnd');
  });
});

/** 席の手牌＋ツモ牌を指定の14枚にし、元の牌は差し替え先の位置に戻す（保存則を保つ） */
function swapInto(s: GameState, seat: Seat, tiles14: TileId[]): void {
  const r = s.round!;
  const p = r.players[seat]!;
  const old = [...p.hand, p.drawn!];
  const locate = (id: TileId): { arr: TileId[]; i: number } | null => {
    for (const arr of [
      r.live,
      r.dead.rinshan,
      r.dead.indicators,
      r.dead.uraIndicators,
      ...r.players.map((q) => q.hand),
    ]) {
      const i = arr.indexOf(id);
      if (i >= 0) return { arr, i };
    }
    return null;
  };
  const incoming = tiles14.filter((t) => !old.includes(t));
  const outgoing = old.filter((t) => !tiles14.includes(t));
  incoming.forEach((t, i) => {
    const loc = locate(t)!;
    loc.arr[loc.i] = outgoing[i]!;
  });
  p.hand = tiles14.slice(0, 13);
  p.drawn = tiles14[13]!;
}

describe('1局を最後まで', () => {
  it('単純ボットで200局回して不変条件が常に成り立ち、必ず終局する', { timeout: 60_000 }, () => {
    let tsumo = 0;
    let draw = 0;
    for (let i = 0; i < 200; i++) {
      const { state } = playRound(`selfplay-${i}`);
      const result = state.round!.pending.kind === 'roundEnd' ? state.round!.pending.result : null;
      if (result?.type === 'tsumo') tsumo++;
      else draw++;
    }
    expect(tsumo + draw).toBe(200);
    expect(tsumo).toBeGreaterThan(0);
    expect(draw).toBeGreaterThan(0);
  });

  it('山が尽きたら荒牌流局（全員の河の合計は70枚）', () => {
    for (let i = 0; i < 50; i++) {
      const { state } = playRound(`exhaust-${i}`, false);
      const p = state.round!.pending;
      if (p.kind === 'roundEnd' && p.result.type === 'exhaustiveDraw') {
        const discards = state.round!.players.reduce((n, q) => n + q.discards.length, 0);
        expect(discards).toBe(70);
        expect(state.round!.live).toHaveLength(0);
        return;
      }
    }
    throw new Error('流局する局が見つからなかった');
  });
});

describe('再現性と牌譜', () => {
  it('同じシードなら同じ進行', () => {
    expect(playRound('same').actions).toEqual(playRound('same').actions);
    expect(playRound('same').state).toEqual(playRound('same').state);
  });

  it('違うシードなら違う配牌', () => {
    expect(start('a').round!.players[0]!.hand).not.toEqual(start('b').round!.players[0]!.hand);
  });

  it('牌譜を再生すると同じ最終状態になる', () => {
    const { actions, state } = playRound('paifu');
    const paifu: Paifu = { version: 1, rules: STANDARD_4P, seed: 'paifu', actions };
    const json = JSON.parse(JSON.stringify(paifu)) as Paifu;
    expect(replay(json)).toEqual(state);
  });

  it('局ごとに山が変わる（同じ対局の2局目）', () => {
    const { state } = playRound('two-rounds', false);
    const next = apply(state, { by: 'system', act: { type: 'startRound' } }).state;
    expect(next.roundSeq).toBe(2);
    expect(next.round!.players[0]!.hand).not.toEqual(start('two-rounds').round!.players[0]!.hand);
    checkInvariants(next);
  });
});
