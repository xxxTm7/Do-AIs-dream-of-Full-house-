/**
 * Mikiri（WebAssembly）の薄い包み。1 つのモデルに複数の席のセッションを載せる。
 * Web Worker（worker.ts）と Node（自動対局）の両方から使う。
 */
import type { MjaiEvent, MjaiResult } from './mjai';

/** vendor/mikiri/mikiri.mjs が返すモジュールのうち使う部分 */
export interface MikiriModule {
  HEAPU8: Uint8Array;
  _malloc(size: number): number;
  _free(ptr: number): void;
  _mikiri_last_error(): number;
  _mikiri_model_load_bytes(ptr: number, size: number): number;
  _mikiri_model_destroy(model: number): void;
  _mikiri_session_create_v2(model: number, seat: number, eastOnly: number, bot: number, topK: number): number;
  _mikiri_session_destroy(session: number): void;
  _mikiri_session_feed_json(session: number, json: number, withOutcome: number): number;
  _mikiri_session_probe_json(session: number, json: number, withOutcome: number): number;
  UTF8ToString(ptr: number): string;
  stringToUTF8(s: string, ptr: number, max: number): void;
  lengthBytesUTF8(s: string): number;
}

export type MikiriFactory = () => Promise<MikiriModule>;

export interface SessionOptions {
  seat: number;
  /** 東風戦 */
  eastOnly: boolean;
  /** mikiri.json の bot（A: トップ狙い, B: 均等, C: ラス回避） */
  bot: string;
  /** 返す候補の数 */
  topK: number;
}

export class MiaiHost {
  private readonly sessions = new Map<number, number>();

  private constructor(
    private readonly m: MikiriModule,
    private model: number,
  ) {}

  /** モデル（safetensors のバイト列）を読み込む。バイト列は WASM のメモリに写すので、呼び出し後に捨ててよい */
  static async create(factory: MikiriFactory, bytes: Uint8Array): Promise<MiaiHost> {
    const m = await factory();
    const buf = m._malloc(bytes.byteLength);
    if (!buf) throw new Error('Miai: モデルを置くメモリを確保できない');
    const model = (() => {
      try {
        m.HEAPU8.set(bytes, buf);
        return m._mikiri_model_load_bytes(buf, bytes.byteLength);
      } finally {
        m._free(buf);
      }
    })();
    if (!model) throw new Error(lastError(m));
    return new MiaiHost(m, model);
  }

  open(id: number, opts: SessionOptions): void {
    this.close(id);
    const session = this.withString(opts.bot, (bot) =>
      this.m._mikiri_session_create_v2(this.model, opts.seat, opts.eastOnly ? 1 : 0, bot, opts.topK),
    );
    if (!session) throw new Error(lastError(this.m));
    this.sessions.set(id, session);
  }

  /** イベントを順に送る。結果は最後に判断した時点のもの */
  feed(id: number, events: MjaiEvent[], withOutcome = false): MjaiResult {
    return this.call(id, events, withOutcome, (s, p, o) => this.m._mikiri_session_feed_json(s, p, o));
  }

  /** セッションを変えずに、続きのイベントを仮に送ったときの結果 */
  probe(id: number, events: MjaiEvent[], withOutcome = false): MjaiResult {
    return this.call(id, events, withOutcome, (s, p, o) => this.m._mikiri_session_probe_json(s, p, o));
  }

  close(id: number): void {
    const s = this.sessions.get(id);
    if (s) this.m._mikiri_session_destroy(s);
    this.sessions.delete(id);
  }

  dispose(): void {
    for (const id of [...this.sessions.keys()]) this.close(id);
    if (this.model) this.m._mikiri_model_destroy(this.model);
    this.model = 0;
  }

  private call(
    id: number,
    events: MjaiEvent[],
    withOutcome: boolean,
    fn: (session: number, json: number, outcome: number) => number,
  ): MjaiResult {
    const s = this.sessions.get(id);
    if (!s) throw new Error(`Miai: セッション ${id} がない`);
    const out = this.withString(JSON.stringify(events), (p) => fn(s, p, withOutcome ? 1 : 0));
    if (!out) throw new Error(lastError(this.m));
    return JSON.parse(this.m.UTF8ToString(out)) as MjaiResult;
  }

  private withString<T>(s: string, fn: (ptr: number) => T): T {
    const len = this.m.lengthBytesUTF8(s) + 1;
    const ptr = this.m._malloc(len);
    if (!ptr) throw new Error('Miai: メモリを確保できない');
    try {
      this.m.stringToUTF8(s, ptr, len);
      return fn(ptr);
    } finally {
      this.m._free(ptr);
    }
  }
}

function lastError(m: MikiriModule): string {
  const p = m._mikiri_last_error();
  return p ? m.UTF8ToString(p) : 'Miai: 推論エンジンの呼び出しに失敗';
}
