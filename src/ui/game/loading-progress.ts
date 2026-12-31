/**
 * 対局を始める前の読み込みの進み具合。ロード画面の百分率と、14 枚の牌のうち何枚を表にするかに使う。
 */
export interface LoadingSteps {
  /** モデル（約50MB）の届いた割合（0〜1） */
  model: number;
  /** 推論エンジンにモデルを載せ終えたか */
  engine: boolean;
  /** 途中の局からの再開で、それまでの進行を Miai に伝え終えた数と、伝える数（1 席あたり） */
  sent: number;
  events: number;
  /** 始められるか（AI の用意ができ、対局画面の卓も描き終えた） */
  done: boolean;
}

const HAND = 14;
/** モデルの読み込みは、途中の局の何件分にあたるか（モデルが端末に残っているときの実測: 約 1 秒と、1 件 0.1 秒） */
const MODEL_COST = 10;

/** 0〜1。始められるときだけ 1 になる（途中で Miai を使えなくなった席は、伝え終えないまま代わりの AI が打つ） */
export function loadingProgress({ model, engine, sent, events, done }: LoadingSteps): number {
  if (done) return 1;
  // モデルが届き終えると聴牌（13 枚）。14 枚目は、始められるようになるまでめくらない
  const load = engine ? 1 : (model * (HAND - 1)) / HAND;
  const share = events / (events + MODEL_COST);
  return Math.min(0.99, (1 - share) * load + (events > 0 ? share * (sent / events) : 0));
}

export function openTiles(progress: number): number {
  // 13/14 の 14 倍が 13 を割らないよう、丸めの誤差の分を足す
  return Math.floor(progress * HAND + 1e-9);
}
