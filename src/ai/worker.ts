/// <reference lib="webworker" />
import { decide } from './decide';
import { READY_ID, type WorkerRequest, type WorkerResponse } from './protocol';

// AI の思考を UI スレッドから切り離す。受け取るのは PlayerView と合法手だけ
const ctx = self as unknown as DedicatedWorkerGlobalScope;

ctx.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const { id, request } = ev.data;
  let res: WorkerResponse;
  try {
    res = { id, ok: true, decision: decide(request) };
  } catch (e) {
    res = { id, ok: false, error: String(e) };
  }
  ctx.postMessage(res);
};

const ready: WorkerResponse = {
  id: READY_ID,
  ok: true,
  decision: { action: { type: 'pass' }, cutoff: false },
};
ctx.postMessage(ready);
