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
