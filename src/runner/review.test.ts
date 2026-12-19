import { describe, expect, it } from 'vitest';
import { playGame } from '../engine/testing/play';
import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
import type { MjaiEvent, MjaiResult } from '../ai/miai/mjai';
import type { Seat } from '../engine/state';
import { analyzeRound, expectedPt, GameReplay, ptPerUnit, summarize, type ReviewEngine } from './review';

/** 打牌の候補として、手番の席のツモ牌を確率 0.6、それ以外の 1 枚を 0.4 で返す偽の推論 */
class FakeEngine implements ReviewEngine {
  fed: MjaiEvent[][] = [];
  probes = 0;
  private hand: string[] = [];
  private seat = 0;
  open(_s: number, o: { seat: number }): Promise<void> {
    this.seat = o.seat;
    this.fed = [];
    return Promise.resolve();
  }
  feed(_s: number, events: MjaiEvent[]): Promise<MjaiResult> {
    this.fed.push(events);
    let acted = false;
    let drawn: string | null = null;
    for (const e of events) {
      if (e.type === 'start_kyoku') this.hand = [...e.tehais[this.seat]!];
      if (e.type === 'tsumo' && e.actor === this.seat) {
        drawn = e.pai;
        acted = true;
      } else acted = false;
    }
    const other = this.hand.find((p) => p !== drawn) ?? drawn ?? '1m';
    const top_k = drawn
      ? [
          {
            action_id: 0,
            prob: 0.6,
            logit: 0,
            label: '',
            mjai: { type: 'dahai' as const, actor: this.seat, pai: drawn, tsumogiri: true },
          },
          {
            action_id: 1,
            prob: 0.4,
            logit: 0,
            label: '',
            mjai: { type: 'dahai' as const, actor: this.seat, pai: other, tsumogiri: false },
          },
        ]
      : [];
    const value_probs = new Array<number>(64).fill(0);
    value_probs[32] = 1;
    return Promise.resolve({
      acted,
      frames_consumed: events.length,
      chosen_action: 0,
      reply: null,
      top_k,
      value_probs,
    });
  }
  probe(): Promise<MjaiResult> {
    this.probes++;
    return Promise.resolve({
      acted: false,
      frames_consumed: 1,
      chosen_action: 0,
      reply: null,
      top_k: [],
      value_probs: [1],
    });
  }
}

describe('牌譜の再生', () => {
  const { actions, state } = playGame(STANDARD_4P, 'review', 'simple', { check: false });
  const paifu = { version: 1 as const, rules: STANDARD_4P, seed: 'review', actions };
  const replay = new GameReplay(paifu);

  it('局の区切りが隙間なく並び、結果を持つ', () => {
    expect(replay.rounds.length).toBe(state.history.length);
    replay.rounds.forEach((r, i) => {
      expect(r.index).toBe(i);
      if (i > 0) expect(r.start).toBe(replay.rounds[i - 1]!.end);
      expect(r.result).not.toBeNull();
    });
  });

  it('途中の局面は先頭から再生したものと同じ', () => {
    const r = replay.rounds[1]!;
    const mid = Math.floor((r.start + r.end) / 2);
    const full = new GameReplay({ ...paifu, actions: actions.slice(0, mid) }).final;
    expect(replay.stateAt(mid)).toEqual(full);
  });

  it('判断の場面は席の行動だけで、巡目は 1 から増える', () => {
    const ds = replay.decisions(0 as Seat, 0);
    expect(ds.length).toBeGreaterThan(0);
    for (const d of ds) expect(actions[d.actionIndex]!.by).toBe(0);
    const turns = ds.filter((d) => d.kind === 'turn');
    expect(turns[0]!.junme).toBe(1);
  });
});

describe('局の検討', () => {
  it('局の前のイベントは送らず、判断ごとに候補・評価・区分を付ける', async () => {
    const { actions } = playGame(STANDARD_4P, 'review2', 'simple', { check: false });
    const paifu = { version: 1 as const, rules: STANDARD_4P, seed: 'review2', actions };
    const replay = new GameReplay(paifu);
    const engine = new FakeEngine();
    const steps = await analyzeRound(paifu, 0 as Seat, replay.rounds[1]!, engine, { probeTop: 2 });
    // 最初に送るのは start_game と、その局の start_kyoku から
    const first = engine.fed[0]!;
    expect(first[0]!.type).toBe('start_game');
    expect(first.filter((e) => e.type === 'start_kyoku')).toHaveLength(1);
    expect(engine.fed.flat().filter((e) => e.type === 'start_kyoku')).toHaveLength(1);

    expect(steps.map((s) => s.actionIndex)).toEqual(replay.decisions(0 as Seat, 1).map((d) => d.actionIndex));
    const turn = steps.find((s) => s.kind === 'turn' && s.grade !== 'forced')!;
    expect(turn.candidates[0]!.prob).toBeCloseTo(0.6);
    expect(turn.value).toBeCloseTo(
      expectedPt([...new Array<number>(32).fill(0), 1, ...new Array<number>(31).fill(0)], 4),
    );
    expect(['match', 'close', 'miss']).toContain(turn.grade);
    expect(turn.actualIndex).toBeGreaterThanOrEqual(0);
    expect(engine.probes).toBeGreaterThan(0);
    const sum = summarize(steps);
    expect(sum.match + sum.close + sum.miss).toBe(sum.counted);
  });

  it('評価の単位: B の 1 単位の pt（4 人 12500×19/15000、3 人 17500×17/21000）', () => {
    expect(ptPerUnit(4)).toBeCloseTo((12500 * 19) / 15000);
    expect(ptPerUnit(3)).toBeCloseTo((17500 * 17) / 21000);
    // 区間の真ん中（-6〜9 の 64 区間）
    const hist = new Array<number>(64).fill(0);
    hist[0] = 1;
    expect(expectedPt(hist, 3)).toBeCloseTo(-6 * ptPerUnit(3));
  });

  it('三麻の牌譜も再生できる', () => {
    const { actions } = playGame(STANDARD_3P, 'review3', 'simple', { check: false });
    const replay = new GameReplay({ version: 1, rules: STANDARD_3P, seed: 'review3', actions });
    expect(replay.rounds.length).toBeGreaterThan(0);
  });
});
