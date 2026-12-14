import { describe, expect, it } from 'vitest';
import { newGame } from '../engine/game';
import { checkInvariants } from '../engine/invariants';
import { replay } from '../engine/paifu';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import type { RuleConfig } from '../rules/types';
import { LocalAiPlayer } from './local-ai';
import type { Player } from './player';
import { GameRunner } from './runner';
import { aiSeatSeed } from './seed';

function aiPlayers(rules: RuleConfig, seed: string): Player[] {
  return Array.from(
    { length: rules.players },
    (_, seat) => new LocalAiPlayer('beginner', aiSeatSeed(seed, seat)),
  );
}

async function runGame(rules: RuleConfig, seed: string) {
  const runner = new GameRunner(newGame(rules, seed), {
    players: aiPlayers(rules, seed),
    onApplied: ({ state }) => checkInvariants(state),
  });
  const state = await runner.run();
  return { state, runner };
}

describe('GameRunner + 初級AI', () => {
  it.each([
    ['四麻', STANDARD_4P],
    ['三麻', STANDARD_3P],
  ])('%s: 終局まで進み、牌譜から同じ結果を再現できる', async (_, rules) => {
    for (const seed of ['r1', 'r2', 'r3']) {
      const { state, runner } = await runGame(rules, seed);
      expect(state.pending.kind).toBe('gameEnd');
      expect(replay(runner.paifu())).toEqual(state);
    }
  });

  it('同じシードなら AI の行動も同じ', async () => {
    const a = await runGame(STANDARD_4P, 'same');
    const b = await runGame(STANDARD_4P, 'same');
    expect(a.runner.actions).toEqual(b.runner.actions);
  });

  it('AI 用シードからゲームシードは読み取れない形になっている', () => {
    const s = aiSeatSeed('secret-seed', 0);
    expect(s).toMatch(/^[0-9a-f]{32}$/);
    expect(s).not.toContain('secret');
    expect(aiSeatSeed('secret-seed', 1)).not.toBe(s);
  });

  it('不正な行動は既定の行動に置き換えて注記を残す', async () => {
    const rules = STANDARD_4P;
    const ai = aiPlayers(rules, 'bad');
    let calls = 0;
    const cheater: Player = {
      decide: (req, ctx) => {
        calls++;
        if (calls === 1) return Promise.resolve({ action: { type: 'tsumo' } });
        return ai[0]!.decide(req, ctx);
      },
    };
    const runner = new GameRunner(newGame(rules, 'bad'), { players: [cheater, ai[1]!, ai[2]!, ai[3]!] });
    // 最初の打牌まで進める
    while (runner.actions.length < 2) await runner.step();
    expect(runner.notes[0]?.text).toContain('不正な行動');
  });

  it('例外を投げるプレイヤーでも進行は止まらない', async () => {
    const rules = STANDARD_4P;
    const ai = aiPlayers(rules, 'throw');
    const broken: Player = { decide: () => Promise.reject(new Error('boom')) };
    const runner = new GameRunner(newGame(rules, 'throw'), { players: [broken, ai[1]!, ai[2]!, ai[3]!] });
    const state = await runner.run();
    expect(state.pending.kind).toBe('gameEnd');
    expect(runner.notes.some((n) => n.text.includes('boom'))).toBe(true);
  });

  it('途中から再開しても同じ結果になる', async () => {
    const rules = STANDARD_4P;
    const full = await runGame(rules, 'resume');
    const cut = 150;
    const partial = replay({ version: 1, rules, seed: 'resume', actions: full.runner.actions.slice(0, cut) });
    const resumed = new GameRunner(partial, {
      players: aiPlayers(rules, 'resume'),
      actions: full.runner.actions.slice(0, cut),
    });
    const state = await resumed.run();
    expect(state).toEqual(full.state);
    expect(resumed.actions).toEqual(full.runner.actions);
  });
});
