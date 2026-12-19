import type { MiaiBackend } from './engine';
import { MiaiHost, type MikiriFactory, type SessionOptions } from './host';
import type { MjaiEvent, MjaiResult } from './mjai';

/** 同じスレッドで動かす（Node の自動対局・テスト用） */
export class InProcessBackend implements MiaiBackend {
  private host: MiaiHost | null = null;

  constructor(private readonly factory: MikiriFactory) {}

  async load(model: Uint8Array): Promise<void> {
    this.host?.dispose();
    this.host = await MiaiHost.create(this.factory, model);
  }

  private need(): MiaiHost {
    if (!this.host) throw new Error('Miai: モデルを読み込む前に呼ばれた');
    return this.host;
  }

  open(session: number, options: SessionOptions): Promise<void> {
    this.need().open(session, options);
    return Promise.resolve();
  }

  feed(session: number, events: MjaiEvent[], withOutcome = false): Promise<MjaiResult> {
    return Promise.resolve(this.need().feed(session, events, withOutcome));
  }

  probe(session: number, events: MjaiEvent[], withOutcome = false): Promise<MjaiResult> {
    return Promise.resolve(this.need().probe(session, events, withOutcome));
  }

  close(session: number): void {
    this.host?.close(session);
  }

  dispose(): void {
    this.host?.dispose();
    this.host = null;
  }
}
