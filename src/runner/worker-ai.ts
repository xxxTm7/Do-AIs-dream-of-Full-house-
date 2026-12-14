import { READY_ID, type WorkerRequest, type WorkerResponse } from '../ai/protocol';
import type { AiLevel } from '../ai/types';
import { DEFAULT_AI_BUDGET } from './local-ai';
import {
  defaultAction,
  type Decision,
  type DecisionContext,
  type DecisionRequest,
  type Player,
} from './player';

/** 壁時計の安全装置。通常は計算量の上限で先に止まる */
export const AI_TIMEOUT_MS = 500;
/** Worker の起動（スクリプトの読み込み）を待つ上限 */
export const AI_STARTUP_TIMEOUT_MS = 10_000;

/** Web Worker 上で考える AI（ブラウザ用） */
export class WorkerAiPlayer implements Player {
  private worker: Worker | null = null;
  private ready: Promise<boolean> | null = null;
  private markReady: ((ok: boolean) => void) | null = null;
  private nextId = 1;
  private readonly waiting = new Map<number, (res: WorkerResponse) => void>();

  constructor(
    private readonly level: AiLevel,
    private readonly seatSeed: string,
    private readonly budget = DEFAULT_AI_BUDGET[level],
    private readonly timeoutMs = AI_TIMEOUT_MS,
  ) {}

  private ensureWorker(): Worker {
    if (this.worker) return this.worker;
    const w = new Worker(new URL('../ai/worker.ts', import.meta.url), { type: 'module' });
    this.ready = new Promise<boolean>((resolve) => {
      this.markReady = resolve;
      setTimeout(() => resolve(false), AI_STARTUP_TIMEOUT_MS);
    });
    w.onerror = () => this.markReady?.(false);
    w.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      if (ev.data.id === READY_ID) {
        this.markReady?.(true);
        return;
      }
      const resolve = this.waiting.get(ev.data.id);
      if (resolve) {
        this.waiting.delete(ev.data.id);
        resolve(ev.data);
      }
    };
    this.worker = w;
    return w;
  }

  async decide(req: DecisionRequest, ctx: DecisionContext): Promise<Decision> {
    const id = this.nextId++;
    const msg: WorkerRequest = {
      id,
      request: {
        view: req.view,
        legal: req.legal,
        level: this.level,
        seed: `${this.seatSeed}:${ctx.index}`,
        budget: this.budget,
      },
    };
    const worker = this.ensureWorker();
    // 起動待ちは思考時間に含めない
    if (!(await this.ready)) {
      this.restart();
      return { action: defaultAction(req), note: 'AI の Worker を起動できず既定の行動を選択' };
    }
    return new Promise<Decision>((resolve) => {
      const timer = setTimeout(() => {
        this.waiting.delete(id);
        // 応答しない Worker は作り直す
        this.restart();
        resolve({
          action: defaultAction(req),
          note: `AI が ${this.timeoutMs}ms 以内に応答せず既定の行動を選択`,
        });
      }, this.timeoutMs);
      this.waiting.set(id, (res) => {
        clearTimeout(timer);
        if (!res.ok) {
          resolve({ action: defaultAction(req), note: `AI でエラー: ${res.error}` });
        } else if (res.decision.cutoff) {
          resolve({ action: res.decision.action, note: 'AI 思考を計算量の上限で打ち切り' });
        } else {
          resolve({ action: res.decision.action });
        }
      });
      worker.postMessage(msg);
    });
  }

  private restart(): void {
    this.worker?.terminate();
    this.worker = null;
    this.ready = null;
    this.markReady = null;
  }

  dispose(): void {
    this.restart();
    this.waiting.clear();
  }
}
