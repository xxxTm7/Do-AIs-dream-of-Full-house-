import { describe, expect, it } from 'vitest';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import { IllegalActionError } from './errors';
import { newGame } from './game';
import { checkInvariants } from './invariants';
import { legalActions } from './legal';
import { replay, type Paifu } from './paifu';
import { apply } from './reducer';
import type { GameState, Seat } from './state';
import { playGame } from './testing/play';
import type { TileId } from './tile';

const start = (seed = 'test', rules = STANDARD_4P): GameState =>
  apply(newGame(rules, seed), { by: 'system', act: { type: 'startRound' } }).state;

describe('配牌とツモ', () => {
  it('四麻: 親は13枚＋ツモ1枚、子は13枚。残り山は69枚', () => {
    const s = start();
    const r = s.round!;
    expect(r.players.map((p) => p.hand.length)).toEqual([13, 13, 13, 13]);
    expect(r.players.map((p) => p.drawn !== null)).toEqual([true, false, false, false]);
    expect(r.live).toHaveLength(69);
    expect(s.pending).toEqual({ kind: 'turn', seat: 0, afterCall: false });
    checkInvariants(s);
  });

  it('三麻: 108枚、王牌18枚（嶺上8）、残り山は50枚', () => {
    const s = start('sanma', STANDARD_3P);
    const r = s.round!;
    expect(r.players).toHaveLength(3);
    expect(r.dead.rinshan).toHaveLength(8);
    expect(r.live).toHaveLength(108 - 18 - 39 - 1);
    checkInvariants(s);
  });

  it('apply は入力の状態を変更しない', () => {
    const s = start();
    const snapshot = structuredClone(s);
    apply(s, { by: 0, act: { type: 'discard', tile: s.round!.players[0]!.drawn! } });
    expect(s).toEqual(snapshot);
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

  it('局の途中で startRound は拒否', () => {
    expect(() => apply(start(), { by: 'system', act: { type: 'startRound' } })).toThrow(IllegalActionError);
  });

  it('テンパイでない打牌での立直は拒否', () => {
    const s = start('riichi-reject');
    const legal = legalActions(s, 0);
    const tile = s.round!.players[0]!.hand[0]!;
    if (!legal.some((a) => a.type === 'discard' && a.riichi && a.tile === tile)) {
      expect(() => apply(s, { by: 0, act: { type: 'discard', tile, riichi: true } })).toThrow(
        IllegalActionError,
      );
    }
  });
});

/** 席の手牌＋ツモ牌を指定の14枚にし、元の牌は差し替え先の位置に戻す（保存則を保つ） */
export function swapInto(s: GameState, seat: Seat, tiles14: TileId[]): void {
  const r = s.round!;
  const p = r.players[seat]!;
  const old = [...p.hand, ...(p.drawn === null ? [] : [p.drawn])];
  const arrays = [
    r.live,
    r.dead.rinshan,
    r.dead.indicators,
    r.dead.uraIndicators,
    ...r.players.map((q) => q.hand),
  ];
  const incoming = tiles14.filter((t) => !old.includes(t));
  const outgoing = old.filter((t) => !tiles14.includes(t));
  incoming.forEach((t, i) => {
    for (const arr of arrays) {
      const j = arr.indexOf(t);
      if (j >= 0) {
        arr[j] = outgoing[i]!;
        return;
      }
    }
    for (const q of r.players) {
      if (q.drawn === t) {
        q.drawn = outgoing[i]!;
        return;
      }
    }
  });
  p.hand = tiles14.slice(0, 13);
  p.drawn = tiles14.length > 13 ? tiles14[13]! : null;
}

const pick = (kinds: number[]): TileId[] => {
  const used = new Map<number, number>();
  return kinds.map((k) => {
    const c = used.get(k) ?? 1; // copy 0 は赤なので避ける
    used.set(k, c + 1);
    return (k * 4 + c) as TileId;
  });
};

describe('ツモ和了', () => {
  it('役のある和了形ならツモ和了でき、点数が移動する', () => {
    const s = start();
    // 123456789筒 東東東 南南 （親・東場: 一気通貫・清一色ではない・ダブ東）
    swapInto(s, 0, pick([9, 10, 11, 12, 13, 14, 15, 16, 17, 27, 27, 27, 28, 28]));
    checkInvariants(s);
    expect(legalActions(s, 0)).toContainEqual({ type: 'tsumo' });
    const { state } = apply(s, { by: 0, act: { type: 'tsumo' } });
    expect(state.pending.kind).toBe('roundEnd');
    const result = state.history.at(-1)!.result;
    expect(result.type).toBe('win');
    if (result.type === 'win') {
      // 天和（親の第一ツモ）
      expect(result.wins[0]!.score.yakuman.map((y) => y.id)).toEqual(['tenhou']);
      expect(result.deltas).toEqual([48000, -16000, -16000, -16000]);
    }
    expect(state.scores.reduce((a, b) => a + b, 0)).toBe(100000);
  });
});

describe('対局を最後まで', () => {
  it('四麻: 単純ボットで東風戦10回、不変条件を保って終局', { timeout: 120_000 }, () => {
    for (let i = 0; i < 10; i++) {
      const { state } = playGame(STANDARD_4P, `simple4-${i}`, 'simple');
      expect(state.pending.kind).toBe('gameEnd');
    }
  });

  it('四麻: 鳴き・槓・立直を多用するボットで東風戦20回', { timeout: 120_000 }, () => {
    for (let i = 0; i < 20; i++) {
      const { state } = playGame(STANDARD_4P, `chaos4-${i}`, 'chaos');
      expect(state.pending.kind).toBe('gameEnd');
    }
  });

  it('三麻: 鳴き・槓・北抜きを多用するボットで東風戦20回', { timeout: 120_000 }, () => {
    for (let i = 0; i < 20; i++) {
      const { state } = playGame(STANDARD_3P, `chaos3-${i}`, 'chaos');
      expect(state.pending.kind).toBe('gameEnd');
    }
  });

  it('半荘戦も終局する', { timeout: 120_000 }, () => {
    const { state } = playGame({ ...structuredClone(STANDARD_4P), length: 'hanchan' }, 'hanchan', 'chaos');
    expect(state.pending.kind).toBe('gameEnd');
  });
});

describe('再現性と牌譜', () => {
  it('同じシードなら同じ対局', { timeout: 60_000 }, () => {
    const a = playGame(STANDARD_4P, 'same', 'chaos', { check: false });
    const b = playGame(STANDARD_4P, 'same', 'chaos', { check: false });
    expect(a.actions).toEqual(b.actions);
    expect(a.state).toEqual(b.state);
  });

  it('牌譜を再生すると同じ最終状態になる', { timeout: 60_000 }, () => {
    const { actions, state } = playGame(STANDARD_3P, 'paifu', 'chaos', { check: false });
    const paifu: Paifu = { version: 1, rules: STANDARD_3P, seed: 'paifu', actions };
    expect(replay(JSON.parse(JSON.stringify(paifu)) as Paifu)).toEqual(state);
  });

  it('違うシードなら違う配牌', () => {
    expect(start('a').round!.players[0]!.hand).not.toEqual(start('b').round!.players[0]!.hand);
  });
});
