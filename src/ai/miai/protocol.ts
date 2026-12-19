import type { SessionOptions } from './host';
import type { MjaiEvent, MjaiResult } from './mjai';

/** Miai の Worker への依頼。id は応答との対応づけ用 */
export type MiaiRequest =
  | { id: number; kind: 'load'; model: ArrayBuffer }
  | { id: number; kind: 'open'; session: number; options: SessionOptions }
  | { id: number; kind: 'feed' | 'probe'; session: number; events: MjaiEvent[]; withOutcome: boolean }
  | { id: number; kind: 'close'; session: number };

export type MiaiResponse =
  { id: number; ok: true; result: MjaiResult | null } | { id: number; ok: false; error: string };
