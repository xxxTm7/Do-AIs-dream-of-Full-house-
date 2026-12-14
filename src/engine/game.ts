import type { RuleConfig } from '../rules/types';
import type { GameState } from './state';

/** 新しい対局。最初の行動は startRound */
export function newGame(rules: RuleConfig, seed: string): GameState {
  return {
    rules: structuredClone(rules),
    seed,
    scores: new Array<number>(rules.players).fill(rules.startingPoints),
    table: { roundWind: 0, roundNumber: 0, dealer: 0, honba: 0, riichiSticks: 0 },
    extension: false,
    roundSeq: 0,
    round: null,
    pending: { kind: 'startRound' },
    history: [],
  };
}
