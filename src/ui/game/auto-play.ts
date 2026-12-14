import type { PlayerAction } from '../../engine/actions';
import type { DecisionRequest } from '../../runner/player';

/** 対局中の自動操作の切り替え（その局の間だけ有効。局が始まるたびにオフに戻る） */
export interface AutoPlay {
  /** ロン・ツモができるときは自動で和了する */
  win: boolean;
  /** ポン・チー・カン（他家の打牌への鳴き）を自動で見送る。ロンは見送らない */
  noCalls: boolean;
  /** 自分のツモ番で、ツモった牌をそのまま切る。和了できるとき（自動和了でないとき）と鳴いた後は止まる */
  tsumogiri: boolean;
  /** 三麻: 北を引いたら自動で抜く（北抜きのあるルールのときだけ使う） */
  kita: boolean;
}

export const AUTO_OFF: AutoPlay = { win: false, noCalls: false, tsumogiri: false, kita: false };

/**
 * 自動で選ぶ行動。人間に聞くべきときは null。
 * アガリやめ・テンパイやめの確認と九種九牌は自動にしない。
 */
export function autoAction(req: DecisionRequest, auto: AutoPlay): PlayerAction | null {
  const { legal } = req;
  const find = (t: PlayerAction['type']) => legal.find((a) => a.type === t);
  if (find('yame') || find('continue')) return null;

  const win = find('ron') ?? find('tsumo');
  if (win) return auto.win ? win : null;

  const pass = find('pass');
  if (pass) return auto.noCalls ? pass : null;

  // 九種九牌を宣言できるときは人間に聞く（北抜き・ツモ切りで選択肢を消さない）
  if (find('kyuushu')) return null;

  // 北抜きはツモ切りより先に行う（抜いた後の嶺上牌でもう一度ここに来る）
  const kita = find('kita');
  if (kita && auto.kita) return kita;

  if (auto.tsumogiri) {
    const drawn = req.view.round?.myDrawn ?? null;
    if (drawn === null) return null;
    return legal.find((a) => a.type === 'discard' && a.riichi !== true && a.tile === drawn) ?? null;
  }
  return null;
}
