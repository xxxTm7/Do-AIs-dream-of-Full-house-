import { getContext, setContext } from 'svelte';
import type { TileKind } from '../../engine/tile';

/** 対局画面の中の牌に「ドラか」を伝える。表示だけに使う */
export interface DoraContext {
  isDoraKind: (kind: TileKind) => boolean;
}

const KEY = Symbol('dora');

export function setDoraContext(ctx: DoraContext): void {
  setContext(KEY, ctx);
}

export function getDoraContext(): DoraContext | undefined {
  return getContext<DoraContext | undefined>(KEY);
}
