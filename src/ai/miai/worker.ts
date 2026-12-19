/// <reference lib="webworker" />
import factory from '../../../vendor/mikiri/mikiri.mjs';
import { MiaiHost, type MikiriFactory } from './host';
import type { MiaiRequest, MiaiResponse } from './protocol';

// Miai（Mikiri の WebAssembly 版）を UI スレッドから切り離して動かす。1 つのモデルに複数の席を載せる
const ctx = self as unknown as DedicatedWorkerGlobalScope;
let host: MiaiHost | null = null;

async function run(req: MiaiRequest): Promise<MiaiResponse> {
  try {
    switch (req.kind) {
      case 'load':
        host?.dispose();
        host = await MiaiHost.create(factory as MikiriFactory, new Uint8Array(req.model));
        return { id: req.id, ok: true, result: null };
      case 'open':
        need().open(req.session, req.options);
        return { id: req.id, ok: true, result: null };
      case 'feed':
        return { id: req.id, ok: true, result: need().feed(req.session, req.events, req.withOutcome) };
      case 'probe':
        return { id: req.id, ok: true, result: need().probe(req.session, req.events, req.withOutcome) };
      case 'close':
        host?.close(req.session);
        return { id: req.id, ok: true, result: null };
    }
  } catch (e) {
    return { id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

function need(): MiaiHost {
  if (!host) throw new Error('Miai: モデルを読み込む前に呼ばれた');
  return host;
}

// 依頼は届いた順に 1 つずつ処理する（load の完了前に feed が来ても順番を守る）
let queue: Promise<void> = Promise.resolve();
ctx.onmessage = (ev: MessageEvent<MiaiRequest>) => {
  const req = ev.data;
  queue = queue.then(async () => ctx.postMessage(await run(req)));
};
