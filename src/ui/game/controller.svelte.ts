import type { AiLevel } from '../../ai/types';
import type { PlayerAction } from '../../engine/actions';
import { newGame } from '../../engine/game';
import type { GameState, Seat } from '../../engine/state';
import { toPlayerView, type PlayerView } from '../../engine/view';
import type { RuleConfig } from '../../rules/types';
import { LocalAiPlayer } from '../../runner/local-ai';
import {
  defaultAction,
  type Decision,
  type DecisionContext,
  type DecisionRequest,
  type Player,
} from '../../runner/player';
import { GameRunner, type RunnerNote } from '../../runner/runner';
import { aiSeatSeed } from '../../runner/seed';
import { WorkerAiPlayer } from '../../runner/worker-ai';
import { MiaiPlayer } from '../../runner/miai-ai';
import { MiaiPool, WorkerBackend, workerCount, type MiaiStatus } from '../../ai/miai/engine';
import { loadModel } from '../../ai/miai/model';
import { currentRound, paifuToMjai } from '../../runner/miai-replay';
import type { Paifu } from '../../engine/paifu';
import type { Action, GameEvent } from '../../engine/actions';
import { aiPaceFactor, motionMs } from '../display.svelte';
import { TILE_MOVE_MS } from '../motion';
import { loadingProgress } from './loading-progress';
import { AUTO_OFF, autoAction, type AutoPlay } from './auto-play';
import { playCall, playRiichi, playTile, playWin } from '../sound';
import { clearSave, saveGame } from '../../storage/save';
import { recordGame } from '../../storage/stats';
import { storeFinishedGame } from '../../storage/games';

export interface GameSetup {
  rules: RuleConfig;
  seed: string;
  humanSeat: Seat;
  levels: (AiLevel | null)[];
}

export interface ResumeData {
  state: GameState;
  actions: Action[];
  notes: RunnerNote[];
}

export type CalloutKind = 'call' | 'riichi' | 'win' | 'yakuman';
export interface Callout {
  id: number;
  seat: Seat;
  text: string;
  kind: CalloutKind;
}

const CALL_NAMES: Record<string, string> = {
  chi: 'チー',
  pon: 'ポン',
  minkan: 'カン',
  kakan: 'カン',
  ankan: 'カン',
};

/** AI が行動する前の待ち時間（ms） */
// 2026-12-14 作成者「打牌が速く感じる」→ 420/650/500 から延ばした。実測（標準）の打牌の間隔は中央値 0.44 秒だった
const AI_PACE = { discard: 720, call: 900, other: 720 };
/** 毎回同じ間隔だと機械的に見えるので、±15% ばらつかせる（表示の待ち時間だけで、対局の結果には影響しない） */
/** 局の終わりから結果の画面までの間（ms）。和了の発声は 1.7 秒出ている */
const ROUND_END_HOLD = { win: 1500, draw: 700, drawReveal: 1100 };
const jitter = () => 0.85 + Math.random() * 0.3;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * AI の席。決めた行動を、種類に応じた間を置いてから返す（パスは待たない）。
 * 間を「AI が行動する前」に置くので、自分の番は前の AI の打牌の直後から操作でき、
 * 自分の打牌の後は下家の AI の間で同じだけ空く
 */
class PacedAiPlayer implements Player {
  constructor(private readonly inner: Player) {}
  async decide(req: DecisionRequest, ctx: DecisionContext): Promise<Decision> {
    const started = performance.now();
    const decision = await this.inner.decide(req, ctx);
    const t = decision.action.type;
    if (t !== 'pass') {
      const base =
        t === 'discard'
          ? AI_PACE.discard
          : t === 'pon' || t === 'chi' || t === 'minkan'
            ? AI_PACE.call
            : AI_PACE.other;
      // 考えるのにかかった時間（Miai は 1 手に 0.1 秒以上かかる）は間に含める
      await sleep(base * aiPaceFactor() * jitter() - (performance.now() - started));
    }
    return decision;
  }
  observe(events: GameEvent[], view: PlayerView): void {
    this.inner.observe?.(events, view);
  }
  dispose(): void {
    this.inner.dispose?.();
  }
}

class HumanPlayer implements Player {
  constructor(private readonly ctrl: GameController) {}
  decide(req: DecisionRequest): Promise<Decision> {
    return new Promise((resolve) => this.ctrl.ask(req, (action) => resolve({ action })));
  }
}

/** 対局画面の状態。UI に渡すのは人間の席から見た PlayerView だけ */
export class GameController {
  readonly humanSeat: Seat;
  readonly setup: GameSetup;
  private state = $state.raw<GameState>(null as unknown as GameState);
  readonly view: PlayerView = $derived.by(() => toPlayerView(this.state, this.humanSeat));
  prompt = $state.raw<DecisionRequest | null>(null);
  /** 局の結果の表示中（「次へ」待ち） */
  waitingNext = $state(false);
  saveFailed = $state(false);
  /** 終局後に残した牌譜の id（検討画面を開くのに使う）。残せなかったら null */
  finishedId = $state<string | null>(null);
  /** 持ち時間（ms）。持ち時間なしのルールや、手番でないときは null */
  clock = $state.raw<{ turn: number; bank: number } | null>(null);
  /** 自動和了・鳴きなし・ツモ切り・自動北抜き（その局の間だけ有効。局が始まるたびにオフに戻す） */
  auto = $state.raw<AutoPlay>({ ...AUTO_OFF });
  /** 発声（ポン・立直・ロンなど）の表示 */
  callouts = $state.raw<Callout[]>([]);
  private calloutSeq = 0;
  private bankMs = 0;
  private tick: ReturnType<typeof setInterval> | null = null;
  private answer: ((a: PlayerAction) => void) | null = null;
  private proceed: (() => void) | null = null;
  private readonly runner: GameRunner;
  private readonly players: Player[];
  private readonly miaiPool: MiaiPool | null;
  /** Miai（上級）の読み込みの状況。上級の席がなければ null */
  miai = $state.raw<MiaiStatus | null>(null);
  /** 途中の局からの再開で、それまでの進行を Miai の席に伝え終えた数と、伝える数（席の合計） */
  private told = $state(0);
  private toTell = 0;
  private miaiSeats = 0;
  /** AI の用意ができたか。Miai の席があるときは、モデルを読み込み、途中の局を伝え終えるまで false（ロード画面を出す） */
  ready = $state(false);
  /** 対局画面の卓を描き終えたか（GameScreen が立てる） */
  drawn = $state(false);
  /** ロード画面の進み具合（0〜1）。ready と drawn の両方が揃うと 1 */
  readonly progress = $derived.by(() => {
    const m = this.miai;
    const engine = m?.phase === 'ready';
    return loadingProgress({
      model: m?.phase === 'loading' ? m.loaded / (m.total ?? Infinity) : Number(engine),
      engine,
      sent: this.told / this.miaiSeats,
      events: this.toTell / this.miaiSeats,
      done: this.ready && this.drawn,
    });
  });
  private readonly stopLoading = new AbortController();
  private disposed = false;

  constructor(
    setup: GameSetup,
    readonly resume?: ResumeData,
  ) {
    this.setup = setup;
    this.humanSeat = setup.humanSeat;
    const initial = resume?.state ?? newGame(setup.rules, setup.seed);
    this.state = initial;
    this.bankMs = (setup.rules.timeLimit?.bankSec ?? 0) * 1000;
    const useWorker = typeof Worker !== 'undefined';
    this.miaiSeats = setup.levels.filter((l) => l === 'advanced').length;
    this.miaiPool = useWorker && this.miaiSeats > 0 ? this.startMiai(this.miaiSeats) : null;
    const resumeRound = resume
      ? (seat: Seat) => currentRound(paifuToMjai(this.resumePaifu(resume), seat).events)
      : null;
    const preparing: Promise<void>[] = [];
    this.players = setup.levels.map((level, seat) => {
      if (level === null) return new HumanPlayer(this);
      const seed = aiSeatSeed(setup.seed, seat);
      const ai = useWorker ? new WorkerAiPlayer(level, seed) : new LocalAiPlayer(level, seed);
      if (level !== 'advanced' || !this.miaiPool) return new PacedAiPlayer(ai);
      // 上級は Miai。従来の上級 AI は読み込みに失敗したときなどの代打ち
      const s = seat as Seat;
      const round = resumeRound?.(s) ?? [];
      this.toTell += round.length;
      const miai = new MiaiPlayer(s, setup.rules, this.miaiPool, ai, {
        round,
        view: resume ? toPlayerView(initial, s) : null,
        onSent: () => this.told++,
      });
      preparing.push(miai.ready);
      return new PacedAiPlayer(miai);
    });
    if (this.miaiPool) void Promise.all(preparing).then(() => (this.ready = this.miai?.phase === 'ready'));
    else this.ready = true;
    this.runner = new GameRunner(initial, {
      players: this.players,
      ...(resume ? { actions: resume.actions, notes: resume.notes } : {}),
      onApplied: async ({ state, events }) => {
        this.state = state;
        this.persist();
        // 前の局の自動操作を持ち越して、うっかり北抜きやツモ切りをしないようにする（自動整理は設定なので残す）
        if (events.some((e) => e.type === 'roundStart')) this.auto = { ...AUTO_OFF };
        this.react(events);
        // 局が終わったら、結果の画面を出す前に「ロン」「ツモ」の発声を見せる。
        // 自分の和了（手動・自動とも）は AI の待ち時間が入らず、すぐ結果の画面で隠れていた
        const end = events.find((e) => e.type === 'roundEnd');
        // 流局で聴牌の手牌を倒すときは、倒れるのが見えるまで少し長く待つ
        if (end) {
          const r = end.result;
          await sleep(
            r.type === 'win'
              ? ROUND_END_HOLD.win
              : r.revealed.length > 0
                ? ROUND_END_HOLD.drawReveal
                : ROUND_END_HOLD.draw,
          );
        }
      },
      beforeSystem: async (s, act) => {
        if (act.type !== 'nextRound') return;
        this.state = s;
        this.waitingNext = true;
        await new Promise<void>((r) => (this.proceed = r));
        this.waitingNext = false;
      },
    });
  }

  private startMiai(seats: number): MiaiPool {
    const players = this.setup.rules.players;
    this.miai = { phase: 'loading', loaded: 0, total: null };
    const backends = Array.from({ length: workerCount(seats) }, () => new WorkerBackend());
    return new MiaiPool(
      backends,
      () =>
        loadModel(
          players,
          (loaded, total) => (this.miai = { phase: 'loading', loaded, total }),
          this.stopLoading.signal,
        ),
      (s) => (this.miai = s),
    );
  }

  private resumePaifu(resume: ResumeData): Paifu {
    return { version: 1, rules: this.setup.rules, seed: this.setup.seed, actions: resume.actions };
  }

  async start(): Promise<void> {
    // 途中の対局は、新しい対局が始まるときに消す（ロード画面でやめたら、まだ続きから打てる）
    if (!this.resume) clearSave();
    await this.runner.run();
    if (!this.disposed) {
      this.state = this.runner.state;
      if (this.state.pending.kind === 'gameEnd') {
        clearSave();
        recordGame(this.state, this.runner.actions, this.humanSeat);
        const saved = storeFinishedGame(
          { paifu: this.runner.paifu(), humanSeat: this.humanSeat, levels: this.setup.levels },
          this.state.pending.result.standings,
          Date.now(),
        );
        this.finishedId = saved?.id ?? null;
      }
    }
  }

  /** イベントに応じて音と発声表示を出す（演出のみ。進行には影響しない） */
  private react(events: GameEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'discard') {
        if (ev.riichi) {
          this.callout(ev.seat, '立直', 'riichi');
          playRiichi();
        } else {
          // 打牌の音は、牌が河に着いたときに鳴らす
          const ms = motionMs(TILE_MOVE_MS);
          if (ms > 0) setTimeout(() => !this.disposed && playTile(), ms * 0.85);
          else playTile();
        }
      } else if (ev.type === 'call') {
        this.callout(ev.seat, CALL_NAMES[ev.meld.type] ?? '', 'call');
        playCall();
      } else if (ev.type === 'kita') {
        this.callout(ev.seat, '北', 'call');
        playCall();
      } else if (ev.type === 'roundEnd' && ev.result.type === 'win') {
        const yakuman = ev.result.wins.some((w) => w.score.yakumanMultiplier > 0);
        for (const w of ev.result.wins) {
          this.callout(
            w.winner,
            w.loser === null ? 'ツモ' : 'ロン',
            w.score.yakumanMultiplier > 0 ? 'yakuman' : 'win',
          );
        }
        playWin(yakuman);
      }
    }
  }

  private callout(seat: Seat, text: string, kind: CalloutKind): void {
    const c: Callout = { id: ++this.calloutSeq, seat, text, kind };
    this.callouts = [...this.callouts, c];
    setTimeout(
      () => (this.callouts = this.callouts.filter((x) => x.id !== c.id)),
      kind === 'call' ? 1100 : 1700,
    );
  }

  /** HumanPlayer から呼ばれる */
  ask(req: DecisionRequest, answer: (a: PlayerAction) => void): void {
    // 選択肢が1つだけの打牌（立直中のツモ切り）は自動で行う
    if (req.legal.length === 1 && req.legal[0]!.type === 'discard') {
      setTimeout(() => answer(req.legal[0]!), 380);
      return;
    }
    // 自動操作。打牌・和了は見えるように少し待ち、見送りはすぐ返す
    const auto = autoAction(req, this.auto);
    if (auto) {
      setTimeout(() => !this.disposed && answer(auto), auto.type === 'pass' ? 120 : 380);
      return;
    }
    this.prompt = req;
    this.answer = answer;
    this.startClock(req);
  }

  private startClock(req: DecisionRequest): void {
    const tl = this.setup.rules.timeLimit;
    if (!tl) return;
    const started = performance.now();
    const turnMs = tl.perTurnSec * 1000;
    const bankAtStart = this.bankMs;
    const update = () => {
      const elapsed = performance.now() - started;
      const turn = Math.max(0, turnMs - elapsed);
      const bank = Math.max(0, bankAtStart - Math.max(0, elapsed - turnMs));
      this.bankMs = bank;
      this.clock = { turn, bank };
      // 時間切れはツモ切り・パス（アガリやめの確認は続行しない＝やめる）
      if (turn === 0 && bank === 0) this.choose(defaultAction(req));
    };
    this.tick = setInterval(update, 100);
    update();
  }

  private stopClock(): void {
    if (this.tick !== null) clearInterval(this.tick);
    this.tick = null;
    this.clock = null;
  }

  /** 自動操作の切り替え。選択を待っている間にオンにしたら、その場で適用する */
  setAuto(key: keyof AutoPlay, on: boolean): void {
    this.auto = { ...this.auto, [key]: on };
    const req = this.prompt;
    if (!req) return;
    const a = autoAction(req, this.auto);
    if (a) this.choose(a);
  }

  choose(action: PlayerAction): void {
    const answer = this.answer;
    if (!answer) return;
    this.stopClock();
    this.answer = null;
    this.prompt = null;
    answer(action);
  }

  next(): void {
    const p = this.proceed;
    this.proceed = null;
    p?.();
  }

  private persist(): void {
    if (this.state.pending.kind === 'gameEnd') return;
    const ok = saveGame({
      version: 1,
      paifu: this.runner.paifu(),
      humanSeat: this.humanSeat,
      levels: this.setup.levels,
      savedAt: Date.now(),
    });
    this.saveFailed = !ok;
  }

  dispose(): void {
    this.disposed = true;
    this.stopLoading.abort();
    this.stopClock();
    this.runner.stop();
    this.players.forEach((p) => p.dispose?.());
    this.miaiPool?.dispose();
    // 待っている Promise を解放する（stop 済みなので行動は適用されない）
    this.next();
    this.answer = null;
    this.prompt = null;
  }
}
