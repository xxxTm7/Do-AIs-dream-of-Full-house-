import type { RuleConfig } from '../rules/types';
import type { Action } from './actions';
import { newGame } from './game';
import { apply } from './reducer';
import type { GameState } from './state';

/** 牌譜。シードと全行動の列から、対局を完全に再現できる */
export interface Paifu {
  version: 1;
  rules: RuleConfig;
  seed: string;
  actions: Action[];
}

export function replay(paifu: Paifu): GameState {
  if (paifu.version !== 1) throw new Error(`未対応の牌譜バージョン: ${String(paifu.version)}`);
  let state = newGame(paifu.rules, paifu.seed);
  for (const action of paifu.actions) state = apply(state, action).state;
  return state;
}
