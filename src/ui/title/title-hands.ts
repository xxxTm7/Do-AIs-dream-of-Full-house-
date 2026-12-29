/**
 * タイトル画面に並べる役満: 表に出す牌の画像の名前（手前から奥へ）と、役の名前。
 */
import { scoreWin } from '../../engine/hand/score';
import { isRed, kindOf, tileId, type TileId, type TileKind } from '../../engine/tile';
import { STANDARD_4P } from '../../rules/presets';
import { tileImageName } from '../table/tile-face';
import type { ThemeId } from '../theme/themes';
import { yakumanSequence, type YakumanHand } from './yakuman-hands';

export interface TitleHand {
  /** 14 枚の牌の画像の名前。手前が字牌、奥が萬子で、いちばん奥の 1 枚が和了牌 */
  faces: string[];
  name: string;
}

/** 役満の名前は点数計算の結果から取る（四暗刻と字一色など、重なる場合は並べる） */
function nameOf(h: YakumanHand): string {
  const s = scoreWin(
    {
      concealed: [...h.hand, h.winning],
      melds: [],
      winningTile: h.winning,
      tsumo: h.tsumo,
      seatWind: 1,
      roundWind: 0,
      isDealer: false,
      riichi: 'none',
      ippatsu: false,
      haitei: false,
      houtei: false,
      rinshan: false,
      chankan: false,
      tenhou: false,
      chiihou: false,
      doraIndicators: [],
      uraIndicators: [],
      kita: [],
    },
    STANDARD_4P,
  );
  return s?.yakuman.map((y) => y.name).join('・') ?? '';
}

export function titleHand(h: YakumanHand): TitleHand {
  // 手前の大きな牌に字牌が来るよう、いつもの並び（萬子・筒子・索子・字牌）を奥から始める
  const order = [...h.hand].sort((a, b) => kindOf(b) - kindOf(a));
  return {
    faces: [...order, h.winning].map((t) => tileImageName(kindOf(t), isRed(t, STANDARD_4P.redFives))),
    name: nameOf(h),
  };
}

/** 種類の並び（最後が和了牌）を牌にする */
function fixed(kinds: number[], tsumo: boolean): YakumanHand {
  const used = new Map<number, number>();
  const ids = kinds.map((k): TileId => {
    const n = used.get(k) ?? 0;
    used.set(k, n + 1);
    return tileId(k as TileKind, n);
  });
  return { hand: ids.slice(0, -1), winning: ids.at(-1)!, tsumo };
}

const [M1, P1, S1, TON] = [0, 9, 18, 27];
const s = (n: number) => S1 + n - 1;
const [HAKU, HATSU, CHUN] = [31, 32, 33];

/**
 * 開いたときに最初に出す役満。静止画（src/assets/title/hand-*.webp）と同じ手にするため、デザインごとに決めておく:
 * 白は大三元、發は緑一色、中は国士無双
 */
export const OPENING: Record<ThemeId, YakumanHand> = {
  haku: fixed([CHUN, CHUN, CHUN, HATSU, HATSU, HATSU, HAKU, HAKU, HAKU, s(4), s(3), s(2), P1, P1], true),
  hatsu: fixed([HATSU, HATSU, HATSU, s(8), s(8), s(6), s(6), s(6), s(4), s(4), s(3), s(3), s(2), s(2)], true),
  chun: fixed(
    [CHUN, CHUN, HATSU, HAKU, TON + 3, TON + 2, TON + 1, TON, s(9), S1, P1 + 8, P1, M1 + 8, M1],
    true,
  ),
};

/** last（開いたときの手）の後に、ランダムな役満を流し続ける。押しても替わらなかったように見えないよう、同じ役は続けない */
export function* titleHands(last: TitleHand): Generator<TitleHand, never> {
  for (;;)
    for (const h of yakumanSequence(9)) {
      const next = titleHand(h);
      if (next.name !== last.name) yield (last = next);
    }
}
