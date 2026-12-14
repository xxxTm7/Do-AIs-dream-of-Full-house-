import { describe, expect, it } from 'vitest';
import type { Action, PlayerAction } from '../engine/actions';
import { legalActions } from '../engine/legal';
import { apply } from '../engine/reducer';
import type { GameState, Seat } from '../engine/state';
import { setupRound } from '../engine/testing/setup';
import { formatKinds, kindOf } from '../engine/tile';
import { toPlayerView } from '../engine/view';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import { decide } from './decide';
import type { AiLevel } from './types';

const ask = (s: GameState, seat: Seat, level: AiLevel = 'beginner', budget = 10000) =>
  decide({ view: toPlayerView(s, seat), legal: legalActions(s, seat), level, seed: 'x', budget });
const tileName = (a: PlayerAction): string => (a.type === 'discard' ? formatKinds([kindOf(a.tile)]) : a.type);
const OTHERS = ['*13', '*13', '*13'];

describe('初級AI', () => {
  it('孤立した客風牌から切る', () => {
    const s = setupRound(
      STANDARD_4P,
      ['234m56m78p123s99s', ...OTHERS].map((h, i) => (i === 0 ? `${h}3z` : h)),
      ['1p'],
    );
    // 1p を引いて 78p が 1p と離れている。孤立している西（3z）を切るのが自然
    expect(tileName(ask(s, 0).action)).toBe('3z');
  });

  it('テンパイしたら立直する', () => {
    const s = setupRound(STANDARD_4P, ['234m567m234p67p99s', ...OTHERS], ['1z']);
    const a = ask(s, 0).action;
    expect(a.type === 'discard' && a.riichi).toBe(true);
    expect(tileName(a)).toBe('1z');
  });

  it('和了できるなら和了する', () => {
    const s = setupRound(STANDARD_4P, ['234m567m234p678p9s', ...OTHERS], ['9s']);
    expect(ask(s, 0).action.type).toBe('tsumo');
  });

  it('役牌の対子はポンし、それ以外はポンしない', () => {
    const s = setupRound(STANDARD_4P, ['5z1589m19p19s1234z', '55z77z13m579p2588s', '*13', '*13'], ['7z']);
    // 親が中を切ると、下家は中をポンできる
    const t = apply(s, {
      by: 0,
      act: { type: 'discard', tile: s.round!.players[0]!.drawn! },
    } as Action).state;
    expect(t.pending.kind).toBe('claim');
    expect(ask(t, 1).action.type).toBe('pon');

    const s2 = setupRound(STANDARD_4P, ['11589m19p19s1234z', '99m77z13m579p2588s', '*13', '*13'], ['9m']);
    const t2 = apply(s2, {
      by: 0,
      act: { type: 'discard', tile: s2.round!.players[0]!.drawn! },
    } as Action).state;
    expect(t2.pending.kind).toBe('claim');
    expect(ask(t2, 1).action.type).toBe('pass');
  });

  it('三麻では北を抜く', () => {
    const s = setupRound(STANDARD_3P, ['4z19m19p19s123z555z', '*13', '*13'], ['1p']);
    expect(ask(s, 0).action.type).toBe('kita');
  });

  it('思考量の上限に達したら打ち切るが、合法手を返す', () => {
    const s = setupRound(STANDARD_4P, ['234m56m78p123s99s3z', ...OTHERS], ['1p']);
    const d = ask(s, 0, 'beginner', 3);
    expect(d.cutoff).toBe(true);
    expect(legalActions(s, 0)).toContainEqual(d.action);
  });
});

describe('難易度による違い', () => {
  /** 席1が立直し、9s と 1z を捨てている局面。自分（席0）はバラバラの手 */
  function riichiScene() {
    const s = setupRound(STANDARD_4P, ['1m4m7m2p5p8p3s6s9s1z5z6z7z', '*13', '*13', '*13'], ['2m']);
    const r = s.round!;
    const p1 = r.players[1]!;
    p1.riichi = { double: false, ippatsu: false, accepted: true };
    // 席1の河に 9s を置く（山から持ってくる）
    const idx = r.live.findIndex((t) => kindOf(t) === 26);
    const nine = r.live.splice(idx, 1)[0]!;
    p1.discards.push({ tile: nine, tsumogiri: false, riichi: true });
    r.live.push(p1.hand.pop()!);
    return s;
  }

  it('中級・上級は立直に対して遠い手なら現物を切る', () => {
    const s = riichiScene();
    for (const level of ['intermediate', 'advanced'] as const) {
      expect(tileName(ask(s, 0, level).action), level).toBe('9s');
    }
  });

  it('初級は立直を気にせず効率で切る', () => {
    const s = riichiScene();
    expect(tileName(ask(s, 0, 'beginner').action)).not.toBe('9s');
  });

  it('どの難易度も合法手を返し、同じ入力には同じ行動', () => {
    const s = riichiScene();
    for (const level of ['intro', 'beginner', 'intermediate', 'advanced'] as const) {
      const a = ask(s, 0, level).action;
      expect(legalActions(s, 0)).toContainEqual(a);
      expect(ask(s, 0, level).action).toEqual(a);
    }
  });
});
