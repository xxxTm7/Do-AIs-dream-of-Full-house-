import type { RedFiveCounts } from '../engine/tile';

/**
 * ルール設定。すべての項目を設定画面から変更できる（M6）。
 * 初期値は presets.ts。値の意味は docs/design.md と開発指示書4章に従う。
 */
export interface RuleConfig {
  schemaVersion: 1;
  players: 3 | 4;
  length: 'tonpuu' | 'hanchan';
  startingPoints: number;
  returnPoints: number;
  /** 1位から順のウマ。千点単位（+15 は 15,000点相当） */
  uma: number[];
  extension: { enabled: boolean; targetPoints: number };
  redFives: RedFiveCounts;
  minHan: number;
  kuitan: boolean;
  atozuke: boolean;
  kuikae: boolean;
  ippatsu: boolean;
  uraDora: boolean;
  kanDora: boolean;
  kanUra: boolean;
  /** 明槓・加槓の槓ドラをめくるタイミング（暗槓は常に即乗り） */
  openKanDoraTiming: 'afterDiscard' | 'immediate';
  tenpaiRenchan: boolean;
  keishikiTenpai: boolean;
  agariYame: boolean;
  tenpaiYame: boolean;
  /** 0点未満で終了（ちょうど0点は続行） */
  tobi: boolean;
  multiRon: { double: boolean; triple: 'abortiveDraw' | 'allWin' | 'headBump' };
  kiriageMangan: boolean;
  kazoeYakuman: boolean;
  nagashiMangan: boolean;
  multipleYakuman: boolean;
  /** 四暗刻単騎・国士無双十三面・純正九蓮宝燈・大四喜を単独でダブル役満にする */
  doubleYakumanHands: boolean;
  kokushiChankanOnAnkan: boolean;
  pao: { daisangen: boolean; daisuushii: boolean };
  furitenRiichi: boolean;
  openRiichi: boolean;
  honbaPoints: number;
  notenPenaltyTotal: number;
  abortiveDraws: {
    kyuushu: boolean;
    suukaikan: boolean;
    suufon: boolean;
    suuchaRiichi: boolean;
  };
  /** 王牌のうち嶺上牌の枚数（四麻4、三麻8） */
  rinshanCount: number;
  sanma: { kita: boolean; tsumoLoss: boolean } | null;
  timeLimit: { perTurnSec: number; bankSec: number } | null;
}
