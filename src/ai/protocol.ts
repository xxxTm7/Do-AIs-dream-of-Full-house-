import type { AiDecision, AiRequest } from './types';

export interface WorkerRequest {
  id: number;
  request: AiRequest;
}

/** 起動完了の通知は id 0 */
export const READY_ID = 0;

export type WorkerResponse =
  { id: number; ok: true; decision: AiDecision } | { id: number; ok: false; error: string };
