/**
 * 牌譜検討の画面の状態。牌譜の再生（局面・判断の場面）はすぐに使え、Miai の検討は裏で局ごとに進める。
 * 見ている席・局を先に検討し、残りはその席の局を順に検討する。結果は IndexedDB に残す。
 */
import { MiaiPool, WorkerBackend, type MiaiStatus } from '../../ai/miai/engine';
import { fetchManifest, loadModel } from '../../ai/miai/model';
import type { Seat } from '../../engine/state';
import { toPlayerView, type PlayerView } from '../../engine/view';
import { STANDARD_3P, STANDARD_4P } from '../../rules/presets';
import { ENGINE_VERSION, type FinishedGame } from '../../storage/games';
import { cacheKey, getCachedRound, putCachedRound } from '../../storage/review-cache';
import { MIAI_BOT } from '../../runner/miai-ai';
import {
  analyzeRound,
  GameReplay,
  summarize,
  type DecisionPoint,
  type ReviewStep,
} from '../../runner/review';

export type RoundStatus =
  | { kind: 'waiting' }
  | { kind: 'running'; done: number; total: number }
  | { kind: 'done'; steps: ReviewStep[] }
  | { kind: 'failed'; error: string };

const jobKey = (seat: number, round: number) => `${seat}:${round}`;

/** 標準のルール（長さ以外）と違えば true。Miai は標準のルールで学習している */
function nonStandard(game: FinishedGame): boolean {
  const base = game.paifu.rules.players === 4 ? STANDARD_4P : STANDARD_3P;
  const strip = (r: object) => JSON.stringify({ ...r, length: null });
  return strip(game.paifu.rules) !== strip(base);
}

export class ReviewSession {
  readonly replay: GameReplay | null;
  readonly error: string | null;
  readonly players: 3 | 4;
  readonly nonStandard: boolean;

  seat = $state<Seat>(0);
  round = $state(0);
  /** 見ている判断（decisions の添字） */
  step = $state(0);
  miai = $state.raw<MiaiStatus | null>(null);
  /** 局ごとの検討の状態（鍵は `${席}:${局}`） */
  status = $state.raw<Record<string, RoundStatus>>({});

  private pool: MiaiPool | null = null;
  private model = '';
  private running = false;
  private disposed = false;
  // 再生の結果の覚え書き（画面の反応には使わない）
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  private readonly decisionCache = new Map<string, DecisionPoint[]>();

  constructor(readonly game: FinishedGame) {
    this.players = game.paifu.rules.players;
    this.seat = game.humanSeat;
    this.nonStandard = nonStandard(game);
    let replay: GameReplay | null = null;
    let error: string | null = null;
    if (game.engine !== ENGINE_VERSION) {
      error = '古い版の牌譜なので再生できません';
    } else {
      try {
        replay = new GameReplay(game.paifu);
        if (replay.rounds.length === 0) error = '局のない牌譜です';
      } catch {
        error = '牌譜を再生できません';
        replay = null;
      }
    }
    this.replay = replay;
    this.error = error;
  }

  get rounds() {
    return this.replay?.rounds ?? [];
  }

  decisionsOf(seat: Seat, round: number): DecisionPoint[] {
    const key = jobKey(seat, round);
    let d = this.decisionCache.get(key);
    if (!d) {
      d = this.replay?.decisions(seat, round) ?? [];
      this.decisionCache.set(key, d);
    }
    return d;
  }

  get decisions(): DecisionPoint[] {
    return this.decisionsOf(this.seat, this.round);
  }

  get current(): DecisionPoint | null {
    return this.decisions[this.step] ?? null;
  }

  /** 見ている判断の直前の、その席から見た局面。判断がない局では局の終わり */
  get view(): PlayerView | null {
    if (!this.replay) return null;
    const r = this.rounds[this.round];
    if (!r) return null;
    const at = this.current?.actionIndex ?? r.end;
    return toPlayerView(this.replay.stateAt(at), this.seat);
  }

  roundStatus(seat: Seat, round: number): RoundStatus {
    return this.status[jobKey(seat, round)] ?? { kind: 'waiting' };
  }

  /** 見ている判断の検討結果（まだなら null） */
  get analysis(): ReviewStep | null {
    const st = this.roundStatus(this.seat, this.round);
    if (st.kind !== 'done' || !this.current) return null;
    return st.steps.find((s) => s.actionIndex === this.current!.actionIndex) ?? null;
  }

  /** 見ている席の、検討の済んだ局の集計 */
  get summary() {
    const steps: ReviewStep[] = [];
    let doneRounds = 0;
    for (let i = 0; i < this.rounds.length; i++) {
      const st = this.roundStatus(this.seat, i);
      if (st.kind === 'done') {
        steps.push(...st.steps);
        doneRounds++;
      }
    }
    return { ...summarize(steps), doneRounds, totalRounds: this.rounds.length };
  }

  /**
   * 見ている席の全局の検討の進み具合（ロード画面に出す）。
   * done・total は判断の数で、済んだ局はその局の判断の数を、検討中の局は済んだ数を足す
   */
  get progress(): {
    finished: boolean;
    failed: string | null;
    model: { loaded: number; total: number | null } | null;
    done: number;
    total: number;
    roundsDone: number;
    rounds: number;
  } {
    let done = 0;
    let total = 0;
    let roundsDone = 0;
    let failed: string | null = null;
    let settled = 0;
    for (let i = 0; i < this.rounds.length; i++) {
      const n = this.decisionsOf(this.seat, i).length;
      total += n;
      const st = this.roundStatus(this.seat, i);
      if (st.kind === 'done') {
        done += n;
        roundsDone++;
        settled++;
      } else if (st.kind === 'running') {
        done += Math.min(st.done, n);
      } else if (st.kind === 'failed') {
        failed ??= st.error;
        settled++;
      }
    }
    const m = this.miai;
    return {
      finished: settled === this.rounds.length,
      failed,
      model: m?.phase === 'loading' ? { loaded: m.loaded, total: m.total } : null,
      done,
      total,
      roundsDone,
      rounds: this.rounds.length,
    };
  }

  setSeat(seat: Seat): void {
    if (seat === this.seat) return;
    this.seat = seat;
    this.step = 0;
    this.kick();
  }

  setRound(round: number): void {
    if (round < 0 || round >= this.rounds.length) return;
    this.round = round;
    this.step = 0;
    this.kick();
  }

  go(step: number): void {
    const n = this.decisions.length;
    if (n === 0) return;
    this.step = Math.max(0, Math.min(n - 1, step));
  }

  /** 前後の判断へ。局の端では隣の局へ移る */
  move(delta: 1 | -1): void {
    const next = this.step + delta;
    if (next >= 0 && next < this.decisions.length) {
      this.step = next;
      return;
    }
    const r = this.round + delta;
    if (r < 0 || r >= this.rounds.length) return;
    this.setRound(r);
    if (delta < 0) this.step = Math.max(0, this.decisions.length - 1);
  }

  /** 前後の悪手へ（検討の済んだ局だけを見る）。見つからなければ動かない */
  jumpMiss(delta: 1 | -1): void {
    const here = { round: this.round, step: this.step };
    for (let r = this.round; r >= 0 && r < this.rounds.length; r += delta) {
      const st = this.roundStatus(this.seat, r);
      if (st.kind !== 'done') continue;
      const ds = this.decisionsOf(this.seat, r);
      const order = ds.map((_, i) => i);
      if (delta < 0) order.reverse();
      for (const i of order) {
        if (r === here.round && (delta > 0 ? i <= here.step : i >= here.step)) continue;
        const s = st.steps.find((x) => x.actionIndex === ds[i]!.actionIndex);
        if (s?.grade === 'miss') {
          if (r !== this.round) this.setRound(r);
          this.step = i;
          return;
        }
      }
    }
  }

  /** 検討を始める（まだなら Miai を読み込む） */
  start(): void {
    this.kick();
  }

  private kick(): void {
    if (this.running || this.disposed || !this.replay) return;
    this.running = true;
    void this.loop().finally(() => {
      this.running = false;
    });
  }

  /** 次に検討する局: 見ている局、その席の残りの局（見ている局の後ろから） */
  private nextJob(): { seat: Seat; round: number } | null {
    const n = this.rounds.length;
    for (let k = 0; k < n; k++) {
      const round = (this.round + k) % n;
      if (this.roundStatus(this.seat, round).kind === 'waiting') return { seat: this.seat, round };
    }
    return null;
  }

  private setStatus(seat: number, round: number, st: RoundStatus): void {
    this.status = { ...this.status, [jobKey(seat, round)]: st };
  }

  private async ensurePool(): Promise<MiaiPool | null> {
    if (this.pool) return (await this.pool.ready) ? this.pool : null;
    this.miai = { phase: 'loading', loaded: 0, total: null };
    try {
      const manifest = await fetchManifest();
      this.model = `${manifest.release}-${this.players}p-${MIAI_BOT}`;
    } catch (e) {
      this.miai = { phase: 'failed', error: e instanceof Error ? e.message : String(e) };
      return null;
    }
    this.pool = new MiaiPool(
      [new WorkerBackend()],
      () =>
        loadModel(this.players, (loaded, total) => {
          if (!this.disposed) this.miai = { phase: 'loading', loaded, total };
        }),
      (s) => {
        if (!this.disposed) this.miai = s;
      },
    );
    return (await this.pool.ready) ? this.pool : null;
  }

  private async loop(): Promise<void> {
    for (;;) {
      if (this.disposed) return;
      const job = this.nextJob();
      if (!job) return;
      const { seat, round } = job;
      // 先に保存済みの結果を探す（モデル名が要るので、一覧だけは先に取る）
      if (!this.model) {
        try {
          const manifest = await fetchManifest();
          this.model = `${manifest.release}-${this.players}p-${MIAI_BOT}`;
        } catch {
          /* 読み込みのときにもう一度試す */
        }
      }
      const key = this.model ? cacheKey(this.game.id, seat, round, this.model) : '';
      const cached = key ? await getCachedRound(key) : null;
      if (cached) {
        this.setStatus(seat, round, { kind: 'done', steps: cached });
        continue;
      }
      const pool = await this.ensurePool();
      if (!pool) {
        // 読み込めなければ、残りもすべて検討できない
        const error = this.miai?.phase === 'failed' ? this.miai.error : 'Miai を読み込めません';
        for (let r = 0; r < this.rounds.length; r++) {
          if (this.roundStatus(seat, r).kind === 'waiting')
            this.setStatus(seat, r, { kind: 'failed', error });
        }
        return;
      }
      const total = this.decisionsOf(seat, round).length;
      this.setStatus(seat, round, { kind: 'running', done: 0, total });
      try {
        const steps = await analyzeRound(this.game.paifu, seat, this.rounds[round]!, pool, {
          session: 0,
          cancelled: () => this.disposed,
          onProgress: (done, t) => {
            if (!this.disposed) this.setStatus(seat, round, { kind: 'running', done, total: t });
          },
        });
        if (this.disposed) return;
        this.setStatus(seat, round, { kind: 'done', steps });
        const k = cacheKey(this.game.id, seat, round, this.model);
        void putCachedRound(k, $state.snapshot(steps) as ReviewStep[]);
      } catch (e) {
        this.setStatus(seat, round, { kind: 'failed', error: e instanceof Error ? e.message : String(e) });
      }
    }
  }

  dispose(): void {
    this.disposed = true;
    this.pool?.dispose();
    this.pool = null;
  }
}
