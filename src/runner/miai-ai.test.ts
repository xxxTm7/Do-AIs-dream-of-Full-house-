import { describe, expect, it } from 'vitest';
import { MiaiPool, type MiaiBackend } from '../ai/miai/engine';
import type { MjaiEvent, MjaiResult } from '../ai/miai/mjai';
import { newGame } from '../engine/game';
import type { Seat } from '../engine/state';
import { toPlayerView } from '../engine/view';
import { STANDARD_4P } from '../rules/presets';
import { LocalAiPlayer } from './local-ai';
import { MiaiPlayer } from './miai-ai';
import { currentRound, paifuToMjai } from './miai-replay';
import { GameRunner } from './runner';

const SEAT: Seat = 1;
const RESULT: MjaiResult = { acted: false, frames_consumed: 1, chosen_action: 0, reply: null, top_k: [] };

/** 送られたイベントを記録するだけの推論エンジン */
class FakeBackend implements MiaiBackend {
  readonly fed: MjaiEvent[] = [];
  load = () => Promise.resolve();
  open = () => Promise.resolve();
  feed = (_: number, events: MjaiEvent[]) => {
    this.fed.push(...events);
    return Promise.resolve(RESULT);
  };
  probe = () => Promise.resolve(RESULT);
  close = () => undefined;
  dispose = () => undefined;
}

/** 四麻を 1 局の途中まで進めた牌譜 */
async function partway() {
  const runner = new GameRunner(newGame(STANDARD_4P, 'partway'), {
    players: [0, 1, 2, 3].map((s) => new LocalAiPlayer('beginner', `partway:${s}`, 500)),
  });
  while (runner.actions.length < 30) await runner.step();
  return { state: runner.state, paifu: runner.paifu() };
}

function player(pool: MiaiPool, resume?: ConstructorParameters<typeof MiaiPlayer>[4]) {
  return new MiaiPlayer(SEAT, STANDARD_4P, pool, new LocalAiPlayer('advanced', 'x', 500), resume);
}

describe('Miai の席の準備', () => {
  it('再開した局のそれまでの進行を伝え終えてから準備が済み、1 件ごとに知らせる', async () => {
    const { state, paifu } = await partway();
    const round = currentRound(paifuToMjai(paifu, SEAT).events);
    const backend = new FakeBackend();
    let sent = 0;
    const p = player(new MiaiPool([backend], () => Promise.resolve(new Uint8Array())), {
      round,
      view: toPlayerView(state, SEAT),
      onSent: () => sent++,
    });
    await p.ready;
    expect(backend.fed).toEqual([{ type: 'start_game' }, ...round]);
    expect(sent).toBe(round.length);
  });

  it('モデルを読み込めなくても、準備は終わる（代わりの AI が打つ）', async () => {
    const pool = new MiaiPool([new FakeBackend()], () => Promise.reject(new Error('503')));
    await expect(player(pool).ready).resolves.toBeUndefined();
  });
});
