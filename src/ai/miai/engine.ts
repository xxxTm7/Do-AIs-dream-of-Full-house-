/**
 * 1 局（対局全体）で使う Miai の推論の置き場。席ごとのセッションを、いくつかの Worker に振り分ける。
 */
import type { SessionOptions } from './host';
import type { MjaiEvent, MjaiResult } from './mjai';
import type { MiaiRequest, MiaiResponse } from './protocol';

/** 推論を実際に動かす先（ブラウザでは Web Worker、Node では同じスレッド） */
export interface MiaiBackend {
  load(model: Uint8Array): Promise<void>;
  open(session: number, options: SessionOptions): Promise<void>;
  feed(session: number, events: MjaiEvent[], withOutcome?: boolean): Promise<MjaiResult>;
  probe(session: number, events: MjaiEvent[], withOutcome?: boolean): Promise<MjaiResult>;
  close(session: number): void;
  dispose(): void;
}

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
type Payload = WithoutId<MiaiRequest>;

/** Web Worker（worker.ts）で動かす */
export class WorkerBackend implements MiaiBackend {
  private readonly worker: Worker;
  private nextId = 1;
  private readonly waiting = new Map<
    number,
    { resolve: (r: MjaiResult | null) => void; reject: (e: Error) => void }
  >();
  private broken: Error | null = null;

  constructor() {
    this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    this.worker.onmessage = (ev: MessageEvent<MiaiResponse>) => {
      const w = this.waiting.get(ev.data.id);
      if (!w) return;
      this.waiting.delete(ev.data.id);
      if (ev.data.ok) w.resolve(ev.data.result);
      else w.reject(new Error(ev.data.error));
    };
    this.worker.onerror = (ev) =>
      this.fail(new Error(`Miai の Worker でエラー: ${ev.message || '読み込みに失敗'}`));
  }

  private fail(e: Error): void {
    this.broken = e;
    for (const w of this.waiting.values()) w.reject(e);
    this.waiting.clear();
  }

  private send(payload: Payload, transfer: Transferable[] = []): Promise<MjaiResult | null> {
    if (this.broken) return Promise.reject(this.broken);
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.waiting.set(id, { resolve, reject });
      this.worker.postMessage({ ...payload, id } as MiaiRequest, transfer);
    });
  }

  async load(model: Uint8Array): Promise<void> {
    // Worker ごとに写しを渡す（呼び出し側のバイト列はそのまま残る）
    const copy = model.slice().buffer;
    await this.send({ kind: 'load', model: copy }, [copy]);
  }

  async open(session: number, options: SessionOptions): Promise<void> {
    await this.send({ kind: 'open', session, options });
  }

  async feed(session: number, events: MjaiEvent[], withOutcome = false): Promise<MjaiResult> {
    return (await this.send({ kind: 'feed', session, events, withOutcome }))!;
  }

  async probe(session: number, events: MjaiEvent[], withOutcome = false): Promise<MjaiResult> {
    return (await this.send({ kind: 'probe', session, events, withOutcome }))!;
  }

  close(session: number): void {
    if (!this.broken) void this.send({ kind: 'close', session }).catch(() => undefined);
  }

  dispose(): void {
    this.fail(new Error('Miai の Worker を終了した'));
    this.worker.terminate();
  }
}

export type MiaiStatus =
  | { phase: 'loading'; loaded: number; total: number | null }
  | { phase: 'ready' }
  | { phase: 'failed'; error: string };

/** 一度に使う Worker の数。席ごとに並行して考えられるが、Worker ごとにモデル（約50MB）を持つ */
export function workerCount(seats: number): number {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const cores = nav?.hardwareConcurrency ?? 2;
  const memory = (nav as { deviceMemory?: number } | undefined)?.deviceMemory;
  if (memory !== undefined && memory < 4) return 1;
  return Math.max(1, Math.min(seats, cores - 1));
}

/**
 * 対局 1 回分の Miai。席 s のセッションは backends[i % n] に置く。
 * モデルの読み込みに失敗したら ready は false になり、各席は代わりの AI で打つ。
 */
export class MiaiPool {
  readonly ready: Promise<boolean>;
  private readonly bySession = new Map<number, MiaiBackend>();
  private disposed = false;

  constructor(
    private readonly backends: MiaiBackend[],
    model: () => Promise<Uint8Array>,
    private readonly onStatus: (s: MiaiStatus) => void = () => undefined,
  ) {
    this.ready = (async () => {
      try {
        const bytes = await model();
        await Promise.all(backends.map((b) => b.load(bytes)));
        if (this.disposed) return false;
        this.onStatus({ phase: 'ready' });
        return true;
      } catch (e) {
        if (!this.disposed)
          this.onStatus({ phase: 'failed', error: e instanceof Error ? e.message : String(e) });
        return false;
      }
    })();
  }

  /** セッション（席）を開く。同じ番号で開き直すと、前のセッションは捨てる */
  async open(session: number, options: SessionOptions): Promise<void> {
    const b = this.backendFor(session);
    await b.open(session, options);
  }

  feed(session: number, events: MjaiEvent[], withOutcome = false): Promise<MjaiResult> {
    return this.backendFor(session).feed(session, events, withOutcome);
  }

  probe(session: number, events: MjaiEvent[], withOutcome = false): Promise<MjaiResult> {
    return this.backendFor(session).probe(session, events, withOutcome);
  }

  private backendFor(session: number): MiaiBackend {
    let b = this.bySession.get(session);
    if (!b) {
      b = this.backends[this.bySession.size % this.backends.length]!;
      this.bySession.set(session, b);
    }
    return b;
  }

  dispose(): void {
    this.disposed = true;
    for (const b of this.backends) b.dispose();
  }
}
