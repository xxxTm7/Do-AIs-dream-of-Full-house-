import type { AiLevel } from '../../ai/types';
import type { PlayerAction } from '../../engine/actions';
import { newGame } from '../../engine/game';
import type { GameState, Seat } from '../../engine/state';
import { toPlayerView, type PlayerView } from '../../engine/view';
import type { RuleConfig } from '../../rules/types';
import { LocalAiPlayer } from '../../runner/local-ai';
import type { Decision, DecisionRequest, Player } from '../../runner/player';
import { GameRunner, type RunnerNote } from '../../runner/runner';
import { aiSeatSeed } from '../../runner/seed';
import { WorkerAiPlayer } from '../../runner/worker-ai';
import type { Action } from '../../engine/actions';
import { clearSave, saveGame } from '../../storage/save';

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

/** AI の行動の後の待ち時間（ms） */
const AI_PACE = { discard: 420, call: 650, other: 500 };

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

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
  private answer: ((a: PlayerAction) => void) | null = null;
  private proceed: (() => void) | null = null;
  private readonly runner: GameRunner;
  private readonly players: Player[];
  private disposed = false;

  constructor(setup: GameSetup, resume?: ResumeData) {
    this.setup = setup;
    this.humanSeat = setup.humanSeat;
    const initial = resume?.state ?? newGame(setup.rules, setup.seed);
    this.state = initial;
    const useWorker = typeof Worker !== 'undefined';
    this.players = setup.levels.map((level, seat) => {
      if (level === null) return new HumanPlayer(this);
      const seed = aiSeatSeed(setup.seed, seat);
      return useWorker ? new WorkerAiPlayer(level, seed) : new LocalAiPlayer(level, seed);
    });
    this.runner = new GameRunner(initial, {
      players: this.players,
      ...(resume ? { actions: resume.actions, notes: resume.notes } : {}),
      onApplied: async ({ action, state }) => {
        this.state = state;
        this.persist();
        if (action.by !== 'system' && action.by !== this.humanSeat) {
          const t = action.act.type;
          if (t === 'pass') return;
          await sleep(
            t === 'discard'
              ? AI_PACE.discard
              : t === 'pon' || t === 'chi' || t === 'minkan'
                ? AI_PACE.call
                : AI_PACE.other,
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

  async start(): Promise<void> {
    await this.runner.run();
    if (!this.disposed) {
      this.state = this.runner.state;
      if (this.state.pending.kind === 'gameEnd') clearSave();
    }
  }

  /** HumanPlayer から呼ばれる */
  ask(req: DecisionRequest, answer: (a: PlayerAction) => void): void {
    // 選択肢が1つだけの打牌（立直中のツモ切り）は自動で行う
    if (req.legal.length === 1 && req.legal[0]!.type === 'discard') {
      setTimeout(() => answer(req.legal[0]!), 380);
      return;
    }
    this.prompt = req;
    this.answer = answer;
  }

  choose(action: PlayerAction): void {
    const answer = this.answer;
    if (!answer) return;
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
    this.runner.stop();
    this.players.forEach((p) => p.dispose?.());
    // 待っている Promise を解放する（stop 済みなので行動は適用されない）
    this.next();
    this.answer = null;
    this.prompt = null;
  }
}
