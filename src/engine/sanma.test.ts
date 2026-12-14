import { describe, expect, it } from 'vitest';
import { STANDARD_3P } from '../rules/presets';
import type { RuleConfig } from '../rules/types';
import type { Action, PlayerAction } from './actions';
import { checkInvariants } from './invariants';
import { legalActions } from './legal';
import { apply } from './reducer';
import type { GameState, Seat } from './state';
import { setupRound } from './testing/setup';
import { kindOf, parseKinds, type TileId } from './tile';

const k = (s: string) => parseKinds(s)[0]!;
const act = (s: GameState, by: Seat, a: PlayerAction) => {
  const r = apply(s, { by, act: a } as Action);
  checkInvariants(r.state);
  return r.state;
};
const passAll = (s: GameState): GameState => {
  let t = s;
  while (t.pending.kind === 'claim') {
    const c = t.pending;
    const seat = c.responders.find((x) => !c.responses.some((r) => r.seat === x))!;
    t = act(t, seat, { type: 'pass' });
  }
  return t;
};
/** 山・王牌のどこかにある指定の種類の牌を、次の嶺上牌の位置へ入れ替える */
function putRinshan(s: GameState, notation: string): void {
  const r = s.round!;
  const want = k(notation);
  const pools = [r.live, r.dead.rinshan, r.dead.indicators, r.dead.uraIndicators];
  for (const pool of pools) {
    const i = pool.findIndex((t, idx) => kindOf(t) === want && !(pool === r.dead.rinshan && idx === 0));
    if (i >= 0) {
      const tmp = r.dead.rinshan[0]!;
      r.dead.rinshan[0] = pool[i]!;
      pool[i] = tmp;
      return;
    }
  }
  throw new Error(`${notation} が山にない`);
}
const rules = (over: Partial<RuleConfig> = {}): RuleConfig => ({ ...structuredClone(STANDARD_3P), ...over });

// 親: 2p・5p の両面待ち
const TENPAI = '11m999m34p678p567s';

describe('三麻の北抜き（M5）', () => {
  it('北抜きの補充牌で和了すると嶺上開花がつき、抜き北はドラとして数える', () => {
    const s = setupRound(STANDARD_3P, [TENPAI, '*13', '*13'], ['4z']);
    putRinshan(s, '2p');
    let t = act(s, 0, { type: 'kita' });
    t = passAll(t);
    expect(legalActions(t, 0)).toContainEqual({ type: 'tsumo' });
    t = act(t, 0, { type: 'tsumo' });
    const res = t.history.at(-1)!.result;
    if (res.type !== 'win') throw new Error('和了していない');
    const ids = res.wins[0]!.score.yaku.map((y) => y.id);
    expect(ids).toContain('rinshan');
    expect(res.wins[0]!.score.dora.kita).toBe(1);
  });

  it('立直中はツモってきた北だけを抜ける。抜くと全員の一発が消える', () => {
    const s = setupRound(STANDARD_3P, ['11m999m34p678p56s4z', '*13', '*13'], ['4z']);
    const r = s.round!;
    for (const p of r.players) p.riichi = { double: false, ippatsu: true, accepted: true };
    // 手牌の北（ツモ牌ではない）とツモ牌の北の両方がある。抜けるのはツモ牌の北
    expect(legalActions(s, 0)).toContainEqual({ type: 'kita' });
    const t = passAll(act(s, 0, { type: 'kita' }));
    const drawnBefore = s.round!.players[0]!.drawn!;
    expect(t.round!.players[0]!.kita).toEqual([drawnBefore]);
    expect(t.round!.players.every((p) => p.riichi?.ippatsu === false)).toBe(true);

    // ツモ牌が北でなければ、立直中は手牌の北を抜けない
    const s2 = setupRound(STANDARD_3P, ['11m999m34p678p56s4z', '*13', '*13'], ['1m']);
    s2.round!.players[0]!.riichi = { double: false, ippatsu: true, accepted: true };
    expect(legalActions(s2, 0).some((a) => a.type === 'kita')).toBe(false);
  });

  it('槍北を見逃すと同巡内フリテンになる', () => {
    // 下家（席1）は北単騎
    const s = setupRound(STANDARD_3P, ['19m19p19s123z5677z', '123p456p789p111s4z', '*13'], ['4z']);
    const t = act(s, 0, { type: 'kita' });
    expect(legalActions(t, 1)).toContainEqual({ type: 'ron' });
    const after = passAll(t);
    expect(after.round!.players[1]!.temporaryFuriten).toBe(true);
  });

  it('山が残っていないと北は抜けない', () => {
    const s = setupRound(STANDARD_3P, ['19m19p19s123z5677z', '*13', '*13'], ['4z']);
    s.round!.live.length = 0;
    expect(legalActions(s, 0).some((a) => a.type === 'kita')).toBe(false);
  });

  it('北抜きなしの設定では北は普通の牌（抜けない）', () => {
    const s = setupRound(
      rules({ sanma: { kita: false, tsumoLoss: true } }),
      ['19m19p19s123z5677z', '*13', '*13'],
      ['4z'],
    );
    expect(legalActions(s, 0).some((a) => a.type === 'kita')).toBe(false);
  });

  it('三麻では萬子の2〜8がない', () => {
    const s = setupRound(STANDARD_3P, ['19m19p19s123z5677z', '*13', '*13'], ['4z']);
    const r = s.round!;
    const all: TileId[] = [
      ...r.live,
      ...r.dead.rinshan,
      ...r.dead.indicators,
      ...r.dead.uraIndicators,
      ...r.players.flatMap((p) => [...p.hand, ...(p.drawn === null ? [] : [p.drawn])]),
    ];
    expect(all).toHaveLength(108);
    expect(all.some((t) => kindOf(t) >= 1 && kindOf(t) <= 7)).toBe(false);
  });
});
