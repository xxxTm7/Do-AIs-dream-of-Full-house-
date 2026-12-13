import { YAKU_NAMES, YAKUMAN_NAMES, type YakuId, type YakumanId } from '../../engine/hand/yaku';

export interface YakuRow {
  name: string;
  /** 門前の翻数 */
  closed: number;
  /** 副露時の翻数（0 は副露不可） */
  open: number;
  note: string;
}

const y = (id: YakuId, closed: number, open: number, note: string): YakuRow => ({
  name: YAKU_NAMES[id],
  closed,
  open,
  note,
});

/** 役の一覧（ルール設定で変わる部分は注記） */
export const YAKU_ROWS: YakuRow[] = [
  y('riichi', 1, 0, 'テンパイで1000点を出して宣言'),
  y('ippatsu', 1, 0, '立直後、1巡以内に鳴きなしで和了'),
  y('menzenTsumo', 1, 0, '門前でツモ和了'),
  y('tanyao', 1, 1, '数牌の2〜8だけ（副露は喰いタンありのとき）'),
  y('pinfu', 1, 0, '順子4つ・役牌でない雀頭・両面待ち'),
  y('iipeikou', 1, 0, '同じ順子2つ'),
  { name: '役牌（白・發・中・場風・自風）', closed: 1, open: 1, note: '刻子1つにつき1翻' },
  y('rinshan', 1, 1, '槓（三麻は北抜きも）の補充牌で和了'),
  y('chankan', 1, 1, '他家の加槓した牌で和了'),
  y('haitei', 1, 1, '最後のツモ牌で和了'),
  y('houtei', 1, 1, '最後の捨て牌で和了'),
  y('doubleRiichi', 2, 0, '最初の打牌で立直'),
  y('sanshoku', 2, 1, '萬・筒・索で同じ並びの順子'),
  y('ittsu', 2, 1, '同じ色の123・456・789'),
  y('chanta', 2, 1, 'すべての面子と雀頭に么九牌'),
  y('toitoi', 2, 2, '刻子4つ'),
  y('sanankou', 2, 2, '暗刻3つ'),
  y('sanshokuDoukou', 2, 2, '萬・筒・索で同じ数の刻子'),
  y('sankantsu', 2, 2, '槓子3つ'),
  y('shousangen', 2, 2, '三元牌の刻子2つと雀頭'),
  y('honroutou', 2, 2, '么九牌だけ'),
  y('chiitoitsu', 2, 0, '対子7つ（25符）'),
  y('junchan', 3, 2, 'すべての面子と雀頭に1・9'),
  y('honitsu', 3, 2, '1色の数牌と字牌'),
  y('ryanpeikou', 3, 0, '一盃口2つ'),
  y('chinitsu', 6, 5, '1色の数牌だけ'),
];

const m = (id: YakumanId, note: string, double = false) => ({ name: YAKUMAN_NAMES[id], note, double });

export const YAKUMAN_ROWS = [
  m('kokushi', '么九牌13種すべてと、そのどれか1つ'),
  m('kokushi13', '国士無双の13面待ち', true),
  m('suuankou', '暗刻4つ'),
  m('suuankouTanki', '四暗刻の単騎待ち', true),
  m('daisangen', '三元牌の刻子3つ（責任払いあり）'),
  m('tsuuiisou', '字牌だけ'),
  m('ryuuiisou', '2・3・4・6・8索と發だけ'),
  m('chinroutou', '1と9の数牌だけ'),
  m('suukantsu', '槓子4つ'),
  m('shousuushii', '風牌の刻子3つと雀頭'),
  m('daisuushii', '風牌の刻子4つ（責任払いあり）', true),
  m('chuuren', '1色で1112345678999＋1枚'),
  m('junseiChuuren', '九蓮宝燈の9面待ち', true),
  m('tenhou', '親の配牌で和了'),
  m('chiihou', '子の最初のツモで和了（鳴きが入る前）'),
];
