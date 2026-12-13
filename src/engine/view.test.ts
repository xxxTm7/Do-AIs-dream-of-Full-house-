import { describe, expect, it } from 'vitest';
import { STANDARD_4P } from '../rules/presets';
import { newGame } from './game';
import { apply } from './reducer';
import type { GameState, Seat } from './state';
import { createRng } from './rng';
import { simpleBotAction } from './testing/simple-bot';
import type { TileId } from './tile';
import { redactEvent, toPlayerView } from './view';

function midRound(seed: string, steps: number): GameState {
  let s = apply(newGame(STANDARD_4P, seed), { by: 'system', act: { type: 'startRound' } }).state;
  for (let i = 0; i < steps; i++) {
    const p = s.pending;
    if (p.kind !== 'turn') break;
    s = apply(s, { by: p.seat, act: simpleBotAction(s, p.seat) }).state;
  }
  return s;
}

/** viewer から見えない牌（他家の手牌・ツモ牌、山、未公開の王牌）を互いに入れ替えた状態を作る */
function shuffleHidden(s: GameState, viewer: Seat, seed: string): GameState {
  const t = structuredClone(s);
  const r = t.round!;
  const slots: { arr: TileId[]; i: number }[] = [];
  const addAll = (arr: TileId[], from = 0) => {
    for (let i = from; i < arr.length; i++) slots.push({ arr, i });
  };
  r.players.forEach((p, i) => {
    if (i !== viewer) addAll(p.hand);
  });
  addAll(r.live);
  addAll(r.dead.rinshan);
  addAll(r.dead.indicators, r.revealedIndicators);
  addAll(r.dead.uraIndicators);
  const tiles = createRng(seed).shuffle(slots.map((x) => x.arr[x.i]!));
  slots.forEach((x, k) => {
    x.arr[x.i] = tiles[k]!;
  });
  // 他家のツモ牌も入れ替え対象に含める
  r.players.forEach((p, i) => {
    if (i !== viewer && p.drawn !== null) {
      const j = r.live.length - 1;
      const tmp = r.live[j]!;
      r.live[j] = p.drawn;
      p.drawn = tmp;
    }
  });
  return t;
}

describe('PlayerView の情報隔離', () => {
  it('見えない牌をどう入れ替えても、その席の PlayerView は変わらない', () => {
    for (let n = 0; n < 30; n++) {
      const s = midRound(`view-${n}`, n * 3);
      for (const viewer of [0, 1, 2, 3] as Seat[]) {
        const alt = shuffleHidden(s, viewer, `alt-${n}-${viewer}`);
        expect(alt).not.toEqual(s);
        expect(toPlayerView(alt, viewer)).toEqual(toPlayerView(s, viewer));
      }
    }
  });

  it('自分の手牌とツモ牌は見える', () => {
    const s = midRound('mine', 0);
    const v = toPlayerView(s, 0);
    expect(v.round!.myHand).toEqual(s.round!.players[0]!.hand);
    expect(v.round!.myDrawn).toBe(s.round!.players[0]!.drawn);
    expect(v.round!.doraIndicators).toHaveLength(1);
  });

  it('PlayerView は元の状態と参照を共有しない', () => {
    const s = midRound('ref', 0);
    const v = toPlayerView(s, 0);
    v.round!.myHand.pop();
    expect(s.round!.players[0]!.hand).toHaveLength(13);
  });

  it('他家のツモ牌と配牌はイベントから伏せられる', () => {
    expect(redactEvent({ type: 'draw', seat: 1, tile: 5 as TileId, rinshan: false }, 0)).toEqual({
      type: 'draw',
      seat: 1,
      tile: null,
      rinshan: false,
    });
    expect(redactEvent({ type: 'draw', seat: 0, tile: 5 as TileId, rinshan: false }, 0)).toEqual({
      type: 'draw',
      seat: 0,
      tile: 5,
      rinshan: false,
    });
    expect(redactEvent({ type: 'deal', seat: 2, hand: [1 as TileId], count: 13 }, 0)).toEqual({
      type: 'deal',
      seat: 2,
      hand: null,
      count: 13,
    });
  });
});
