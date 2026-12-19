import { newGame } from '../engine/game';
import type { Paifu } from '../engine/paifu';
import { apply } from '../engine/reducer';
import type { Seat } from '../engine/state';
import { redactEvent, toPlayerView } from '../engine/view';
import { MjaiConverter, type MjaiEvent } from '../ai/miai/mjai';

export interface SeatMjai {
  events: MjaiEvent[];
  /** events[i] を生んだ行動の番号（paifu.actions の添字）。start_game は -1 */
  actionIndex: number[];
}

/**
 * 牌譜を再生して、指定した席の視点の MJAI イベント列を作る。
 * upTo を渡すと、その番号より前の行動までで止める（対局の再開で、途中の局から Miai を立て直すのに使う）。
 */
export function paifuToMjai(paifu: Paifu, seat: Seat, upTo = paifu.actions.length): SeatMjai {
  const conv = new MjaiConverter(seat, paifu.rules.players, paifu.rules.redFives);
  const events: MjaiEvent[] = [];
  const actionIndex: number[] = [];
  const push = (evs: MjaiEvent[], index: number): void => {
    for (const e of evs) {
      events.push(e);
      actionIndex.push(index);
    }
  };
  push(conv.gameStart(), -1);
  let state = newGame(paifu.rules, paifu.seed);
  const n = Math.min(upTo, paifu.actions.length);
  for (let i = 0; i < n; i++) {
    const r = apply(state, paifu.actions[i]!);
    state = r.state;
    for (const ev of r.events) push(conv.convert(redactEvent(ev, seat)), i);
    push(conv.declare(toPlayerView(state, seat)), i);
  }
  return { events, actionIndex };
}

/** 最後の start_kyoku から後（その局を立て直すのに要る分）。局が始まっていなければ空 */
export function currentRound(events: readonly MjaiEvent[]): MjaiEvent[] {
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i]!.type === 'start_kyoku') return events.slice(i);
  }
  return [];
}
