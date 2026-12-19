import type { GameEvent } from '../engine/actions';
import type { Seat } from '../engine/state';
import type { PlayerView } from '../engine/view';
import type { RuleConfig } from '../rules/types';
import type { MiaiPool } from '../ai/miai/engine';
import { chooseAction, MjaiConverter, type MjaiEvent, type MjaiResult } from '../ai/miai/mjai';
import type { Decision, DecisionContext, DecisionRequest, Player } from './player';

/** Mikiri の bot（mikiri.json）。B は順位点を均等に見る */
export const MIAI_BOT = 'B';
/** 候補の数。こちらのルールで反則になる候補を飛ばせるよう多めにもらう */
const TOP_K = 32;

/**
 * 上級の AI。Miai（Mikiri）に対局のイベントを逐次送り、判断のときは候補から合法手を選ぶ。
 * 読み込みに失敗したとき、セッションが壊れたとき、Miai が判断しない場面（アガリやめ、ルールの違い）は
 * fallback（従来の上級 AI）が打つ。
 */
export class MiaiPlayer implements Player {
  private readonly conv: MjaiConverter;
  /** 送ったイベントの処理の連なり。判断はこれが終わるのを待つ */
  private queue: Promise<void>;
  /** 直近に送ったイベントの結果（その席が判断する場面なら acted が true） */
  private last: MjaiResult | null = null;
  /** この局はセッションが使えない（エラー）。次の局の start_kyoku で開き直す */
  private broken = false;
  private usable = true;
  private disposed = false;

  constructor(
    private readonly seat: Seat,
    rules: RuleConfig,
    private readonly pool: MiaiPool,
    private readonly fallback: Player,
    /**
     * 対局の再開時。round はその局のそれまでのイベント（paifuToMjai の結果を currentRound で切ったもの）、
     * view は再開した時点の視点（槍槓などの判断の途中で保存されていたときに、宣言を二重に送らないため）
     */
    resume: { round: MjaiEvent[]; view: PlayerView | null } = { round: [], view: null },
  ) {
    this.conv = new MjaiConverter(seat, rules.players, rules.redFives);
    const restore = resume.round;
    if (resume.view && restore.length > 0) this.conv.declare(resume.view);
    this.eastOnly = rules.length === 'tonpuu';
    this.queue = (async () => {
      this.usable = await pool.ready;
      if (!this.usable || this.disposed) return;
      await this.reopen(restore);
    })().catch(() => {
      this.usable = false;
    });
  }

  private readonly eastOnly: boolean;

  /** セッションを開き直し、対局の始まりと（あれば）局の途中までを送る */
  private async reopen(round: MjaiEvent[]): Promise<void> {
    await this.pool.open(this.seat, { seat: this.seat, eastOnly: this.eastOnly, bot: MIAI_BOT, topK: TOP_K });
    this.broken = false;
    await this.send([...this.conv.gameStart(), ...round]);
  }

  /** 対局の進行を受け取る（この席向けに伏せたイベントと、適用後の視点） */
  observe(events: GameEvent[], view: PlayerView): void {
    const mjai: MjaiEvent[] = [];
    for (const ev of events) mjai.push(...this.conv.convert(ev));
    mjai.push(...this.conv.declare(view));
    if (mjai.length === 0) return;
    this.queue = this.queue.then(() => this.send(mjai));
  }

  private async send(events: MjaiEvent[]): Promise<void> {
    if (!this.usable || this.disposed) return;
    if (this.broken) {
      // 局の途中で壊れたら、次の局の始まりからセッションを作り直す
      const start = events.findIndex((e) => e.type === 'start_kyoku');
      if (start < 0) return;
      try {
        await this.reopen(events.slice(start));
      } catch {
        this.broken = true;
      }
      return;
    }
    try {
      this.last = await this.pool.feed(this.seat, events);
    } catch {
      this.last = null;
      this.broken = true;
    }
  }

  async decide(req: DecisionRequest, ctx: DecisionContext): Promise<Decision> {
    if (req.view.pending.kind !== 'yame') {
      await this.queue;
      const last = this.last;
      if (this.usable && !this.broken && last?.acted) {
        const chosen = chooseAction(last.top_k, req.legal, req.view);
        if (chosen) return { action: chosen.action };
      }
    }
    const d = await this.fallback.decide(req, ctx);
    const why =
      req.view.pending.kind === 'yame'
        ? null
        : !this.usable
          ? 'Miai を読み込めず従来の上級 AI で代打ち'
          : 'Miai が判断できず従来の上級 AI で代打ち';
    return why ? { ...d, note: d.note ? `${why}（${d.note}）` : why } : d;
  }

  dispose(): void {
    this.disposed = true;
    this.fallback.dispose?.();
  }
}
