import type { Action, GameEvent, PlayerAction, SystemAction } from '../engine/actions';
import { legalActions, legalSystemActions, sameAction } from '../engine/legal';
import type { Paifu } from '../engine/paifu';
import { apply } from '../engine/reducer';
import type { GameState, Seat } from '../engine/state';
import { redactEvent, toPlayerView } from '../engine/view';
import { defaultAction, type Decision, type Player } from './player';

export interface RunnerNote {
  /** 牌譜上の行動番号 */
  index: number;
  seat: Seat;
  text: string;
}

export interface AppliedInfo {
  action: Action;
  /** 秘匿情報を含む生のイベント。UI に渡すときは席ごとに redactEvent を通す */
  events: GameEvent[];
  state: GameState;
}

export interface RunnerOptions {
  players: readonly Player[];
  /** 行動を適用するたびに呼ぶ（保存・演出）。Promise を返すと待つ */
  onApplied?: (info: AppliedInfo) => void | Promise<void>;
  /** 局の開始・次の局へ進む前に呼ぶ（結果表示で人間の操作を待つなど） */
  beforeSystem?: (state: GameState, act: SystemAction) => void | Promise<void>;
  /** 再開時の、それまでの行動と注記 */
  actions?: Action[];
  notes?: RunnerNote[];
}

/**
 * 対局の進行役。pending を読み、該当する席の Player に PlayerView と合法手を渡し、
 * 返ってきた行動が合法手に含まれることを確かめてから engine に渡す。
 */
export class GameRunner {
  private current: GameState;
  readonly actions: Action[];
  readonly notes: RunnerNote[];
  private stopped = false;

  constructor(
    state: GameState,
    private readonly opts: RunnerOptions,
  ) {
    this.current = state;
    this.actions = [...(opts.actions ?? [])];
    this.notes = [...(opts.notes ?? [])];
  }

  get state(): GameState {
    return this.current;
  }

  stop(): void {
    this.stopped = true;
  }

  paifu(): Paifu {
    return {
      version: 1,
      rules: this.current.rules,
      seed: this.current.seed,
      actions: [...this.actions],
      ...(this.notes.length > 0 ? { notes: this.notes.map((n) => ({ ...n })) } : {}),
    };
  }

  /** 対局が終わるか stop() されるまで進める */
  async run(): Promise<GameState> {
    while (!this.stopped && (await this.step())) {
      /* 続ける */
    }
    return this.current;
  }

  /** 1段階進める。終局していれば false */
  async step(): Promise<boolean> {
    const s = this.current;
    const p = s.pending;
    switch (p.kind) {
      case 'gameEnd':
        return false;
      case 'startRound':
      case 'roundEnd': {
        const act = legalSystemActions(s)[0]!;
        await this.opts.beforeSystem?.(s, act);
        if (this.stopped) return false;
        await this.commit({ by: 'system', act });
        return true;
      }
      case 'turn':
      case 'yame': {
        const act = await this.ask(p.seat, this.actions.length);
        if (this.stopped) return false;
        await this.commit({ by: p.seat, act });
        return true;
      }
      case 'claim': {
        const waiting = p.responders.filter((seat) => !p.responses.some((r) => r.seat === seat));
        // 応答は同時に集め、席順に記録する（他家の応答は見えない）
        const base = this.actions.length;
        const acts = await Promise.all(waiting.map((seat, i) => this.ask(seat, base + i)));
        if (this.stopped) return false;
        for (let i = 0; i < waiting.length; i++) {
          await this.commit({ by: waiting[i]!, act: acts[i]! });
        }
        return true;
      }
    }
  }

  private async ask(seat: Seat, index: number): Promise<PlayerAction> {
    const s = this.current;
    const legal = legalActions(s, seat);
    const req = { view: toPlayerView(s, seat), legal };
    const player = this.opts.players[seat];
    if (!player) throw new Error(`席 ${seat} のプレイヤーがいない`);
    let decision: Decision;
    try {
      decision = await player.decide(req, { index });
    } catch (e) {
      this.notes.push({ index, seat, text: `判断でエラー: ${String(e)}` });
      return defaultAction(req);
    }
    if (decision.note) this.notes.push({ index, seat, text: decision.note });
    const chosen = legal.find((a) => sameAction(a, decision.action));
    if (!chosen) {
      this.notes.push({
        index,
        seat,
        text: `不正な行動のため既定の行動に置き換え: ${JSON.stringify(decision.action)}`,
      });
      return defaultAction(req);
    }
    return chosen;
  }

  private async commit(action: Action): Promise<void> {
    const { state, events } = apply(this.current, action);
    this.current = state;
    this.actions.push(action);
    this.opts.players.forEach((p, seat) => {
      if (!p.observe) return;
      const s = seat as Seat;
      p.observe(
        events.map((e) => redactEvent(e, s)),
        toPlayerView(state, s),
      );
    });
    await this.opts.onApplied?.({ action, events, state });
  }
}
