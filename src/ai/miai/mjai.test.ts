import { describe, expect, it } from 'vitest';
import { newGame } from '../../engine/game';
import { legalActions, sameAction } from '../../engine/legal';
import { apply } from '../../engine/reducer';
import type { Seat } from '../../engine/state';
import { kindOf, tileId, asKind } from '../../engine/tile';
import { toPlayerView } from '../../engine/view';
import { STANDARD_3P, STANDARD_4P } from '../../rules/presets';
import type { RuleConfig } from '../../rules/types';
import { GameRunner } from '../../runner/runner';
import { LocalAiPlayer } from '../../runner/local-ai';
import { actionToMjai, matchAction, mjaiTile, parseMjaiTile } from './mjai';
import { currentRound, paifuToMjai } from '../../runner/miai-replay';

async function playGame(rules: RuleConfig, seed: string) {
  const runner = new GameRunner(newGame(rules, seed), {
    players: Array.from(
      { length: rules.players },
      (_, s) => new LocalAiPlayer('beginner', `${seed}:${s}`, 500),
    ),
  });
  await runner.run();
  return runner.paifu();
}

describe('MJAI の牌の表記', () => {
  it('赤5・字牌', () => {
    const red = { m: 1, p: 1, s: 1 };
    expect(mjaiTile(tileId(asKind(4), 0), red)).toBe('5mr');
    expect(mjaiTile(tileId(asKind(4), 1), red)).toBe('5m');
    expect(mjaiTile(tileId(asKind(27), 0), red)).toBe('E');
    expect(mjaiTile(tileId(asKind(31), 0), red)).toBe('P');
    expect(mjaiTile(tileId(asKind(33), 2), red)).toBe('C');
    expect(parseMjaiTile('5pr')).toEqual({ kind: 13, red: true });
    expect(parseMjaiTile('F')).toEqual({ kind: 32, red: false });
    expect(parseMjaiTile('?')).toBeNull();
  });
});

describe.each([
  ['四麻', STANDARD_4P],
  ['三麻', STANDARD_3P],
])('%s の牌譜を MJAI にする', (_, rules) => {
  it('席ごとの視点で、相手の手は伏せ、自分の手は見える', async () => {
    const paifu = await playGame(rules, `mjai-${rules.players}`);
    for (let seat = 0; seat < rules.players; seat++) {
      const { events, actionIndex } = paifuToMjai(paifu, seat as Seat);
      expect(events[0]).toEqual({ type: 'start_game' });
      expect(actionIndex).toHaveLength(events.length);
      const starts = events.filter((e) => e.type === 'start_kyoku');
      expect(starts.length).toBeGreaterThan(0);
      for (const e of starts) {
        if (e.type !== 'start_kyoku') continue;
        expect(e.tehais).toHaveLength(rules.players);
        expect(e.scores).toHaveLength(rules.players);
        expect(e.tehais[seat]!.every((p) => p !== '?')).toBe(true);
        expect(
          e.tehais
            .filter((_, s) => s !== seat)
            .flat()
            .every((p) => p === '?'),
        ).toBe(true);
      }
      for (const e of events) {
        if (e.type === 'tsumo') expect(e.pai === '?').toBe(e.actor !== seat);
      }
      // 局の始まりは start_kyoku の後に親のツモが来る
      const i = events.findIndex((e) => e.type === 'start_kyoku');
      expect(events[i + 1]?.type).toBe('tsumo');
      expect(currentRound(events)[0]?.type).toBe('start_kyoku');
    }
  });

  it('実際の行動を MJAI にして戻すと、同じ行動（同じ種類・赤）になる', async () => {
    const paifu = await playGame(rules, `match-${rules.players}`);
    let state = newGame(paifu.rules, paifu.seed);
    let checked = 0;
    for (const action of paifu.actions) {
      if (action.by !== 'system') {
        const seat = action.by;
        const view = toPlayerView(state, seat);
        const legal = legalActions(state, seat);
        const m = actionToMjai(action.act, view);
        if (m) {
          const back = matchAction(m, legal, view);
          expect(back, JSON.stringify(m)).not.toBeNull();
          if (back && action.act.type === 'discard' && back.type === 'discard') {
            expect(kindOf(back.tile)).toBe(kindOf(action.act.tile));
            expect(mjaiTile(back.tile, rules.redFives)).toBe(mjaiTile(action.act.tile, rules.redFives));
            expect(back.riichi === true).toBe(action.act.riichi === true);
          } else if (back && action.act.type !== 'chi' && action.act.type !== 'pon') {
            expect(sameAction(back, action.act)).toBe(true);
          }
          checked++;
        }
      }
      state = apply(state, action).state;
    }
    expect(checked).toBeGreaterThan(50);
  });
});
