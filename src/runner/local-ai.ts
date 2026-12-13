import { decide } from '../ai/decide';
import type { AiLevel } from '../ai/types';
import type { Decision, DecisionContext, DecisionRequest, Player } from './player';

/** AI の思考量の既定値（シャンテン数の評価回数） */
export const DEFAULT_AI_BUDGET: Record<AiLevel, number> = {
  intro: 2000,
  beginner: 4000,
  intermediate: 8000,
  advanced: 20000,
};

/** 同じスレッドで動く AI。自動対局とテスト、Worker が使えない環境で使う */
export class LocalAiPlayer implements Player {
  constructor(
    private readonly level: AiLevel,
    private readonly seatSeed: string,
    private readonly budget = DEFAULT_AI_BUDGET[level],
  ) {}

  decide(req: DecisionRequest, ctx: DecisionContext): Promise<Decision> {
    const d = decide({
      view: req.view,
      legal: req.legal,
      level: this.level,
      seed: `${this.seatSeed}:${ctx.index}`,
      budget: this.budget,
    });
    return Promise.resolve(
      d.cutoff ? { action: d.action, note: 'AI 思考を計算量の上限で打ち切り' } : { action: d.action },
    );
  }
}
