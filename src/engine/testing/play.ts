import type { RuleConfig } from '../../rules/types';
import type { Action } from '../actions';
import { newGame } from '../game';
import { checkInvariants } from '../invariants';
import { apply } from '../reducer';
import { createRng } from '../rng';
import type { GameState, Seat } from '../state';
import { chaosBotAction, simpleBotAction } from './simple-bot';

export type BotKind = 'simple' | 'chaos';

/** 現在の pending に対して、次に行う行動（システムまたは応答待ちの席の1つ） */
export function nextAction(state: GameState, bot: BotKind, rng: ReturnType<typeof createRng>): Action | null {
  const p = state.pending;
  switch (p.kind) {
    case 'startRound':
      return { by: 'system', act: { type: 'startRound' } };
    case 'roundEnd':
      return { by: 'system', act: { type: 'nextRound' } };
    case 'gameEnd':
      return null;
    case 'turn':
    case 'yame':
      return { by: p.seat, act: botAct(state, p.seat, bot, rng) };
    case 'claim': {
      const seat = p.responders.find((x) => !p.responses.some((r) => r.seat === x))!;
      return { by: seat, act: botAct(state, seat, bot, rng) };
    }
  }
}

function botAct(state: GameState, seat: Seat, bot: BotKind, rng: ReturnType<typeof createRng>) {
  return bot === 'simple' ? simpleBotAction(state, seat) : chaosBotAction(state, seat, rng);
}

/** 対局を最後まで回す。check なら毎手不変条件を検査 */
export function playGame(
  rules: RuleConfig,
  seed: string,
  bot: BotKind,
  opts: { check?: boolean; maxActions?: number } = {},
): { state: GameState; actions: Action[] } {
  const rng = createRng(`bot:${seed}`);
  let state = newGame(rules, seed);
  const actions: Action[] = [];
  const max = opts.maxActions ?? 20000;
  for (let i = 0; i < max; i++) {
    if (opts.check !== false) checkInvariants(state);
    const a = nextAction(state, bot, rng);
    if (!a) return { state, actions };
    actions.push(a);
    state = apply(state, a).state;
  }
  throw new Error('対局が終わらない');
}
