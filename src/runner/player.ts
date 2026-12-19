import type { GameEvent, PlayerAction } from '../engine/actions';
import type { PlayerView } from '../engine/view';
import type { DecisionRequest } from '../ai/types';

export type { DecisionRequest };

/** 判断の文脈。index は牌譜上の行動番号で、AI の乱数の派生に使う */
export interface DecisionContext {
  index: number;
}

export interface Decision {
  action: PlayerAction;
  /** 牌譜に残す注記（思考の打ち切り、時間切れなど） */
  note?: string;
}

/** 人間と AI に共通の席のインターフェース。受け取るのは PlayerView と合法手だけ */
export interface Player {
  decide(req: DecisionRequest, ctx: DecisionContext): Promise<Decision>;
  /**
   * 行動が適用されるたびに呼ぶ（任意）。events はこの席向けに伏せたもの、view は適用後の視点。
   * 対局の流れを自分で追う AI（Miai）が使う。待たずに返す
   */
  observe?(events: GameEvent[], view: PlayerView): void;
  dispose?(): void;
}

/** 応答がない・不正なときの代わりの行動。パス、ツモ切り、アガリやめの順に選ぶ */
export function defaultAction(req: DecisionRequest): PlayerAction {
  const { legal, view } = req;
  const pass = legal.find((a) => a.type === 'pass');
  if (pass) return pass;
  const drawn = view.round?.myDrawn ?? null;
  const tsumogiri = legal.find((a) => a.type === 'discard' && !a.riichi && a.tile === drawn);
  if (tsumogiri) return tsumogiri;
  const discard = legal.find((a) => a.type === 'discard' && !a.riichi);
  if (discard) return discard;
  const yame = legal.find((a) => a.type === 'yame');
  if (yame) return yame;
  const first = legal[0];
  if (!first) throw new Error('合法手がない');
  return first;
}
