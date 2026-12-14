import type { RuleConfig } from '../../rules/types';
import { isOpenMeld } from '../meld';
import { asKind, countsOfIds, isHonor, isYaochu, kindOf, NUM_KINDS, type TileKind } from '../tile';
import { decompose, isChiitoi, isKokushi } from './agari';
import type { WinContext } from './win-context';

export type YakuId =
  | 'riichi'
  | 'doubleRiichi'
  | 'ippatsu'
  | 'menzenTsumo'
  | 'tanyao'
  | 'pinfu'
  | 'iipeikou'
  | 'ryanpeikou'
  | 'haku'
  | 'hatsu'
  | 'chun'
  | 'roundWind'
  | 'seatWind'
  | 'rinshan'
  | 'chankan'
  | 'haitei'
  | 'houtei'
  | 'sanshoku'
  | 'ittsu'
  | 'chanta'
  | 'junchan'
  | 'toitoi'
  | 'sanankou'
  | 'sanshokuDoukou'
  | 'sankantsu'
  | 'shousangen'
  | 'honroutou'
  | 'honitsu'
  | 'chinitsu'
  | 'chiitoitsu';

export type YakumanId =
  | 'tenhou'
  | 'chiihou'
  | 'kokushi'
  | 'kokushi13'
  | 'suuankou'
  | 'suuankouTanki'
  | 'daisangen'
  | 'tsuuiisou'
  | 'ryuuiisou'
  | 'chinroutou'
  | 'suukantsu'
  | 'shousuushii'
  | 'daisuushii'
  | 'chuuren'
  | 'junseiChuuren';

export const YAKU_NAMES: Record<YakuId, string> = {
  riichi: '立直',
  doubleRiichi: 'ダブル立直',
  ippatsu: '一発',
  menzenTsumo: '門前清自摸和',
  tanyao: '断幺九',
  pinfu: '平和',
  iipeikou: '一盃口',
  ryanpeikou: '二盃口',
  haku: '役牌 白',
  hatsu: '役牌 發',
  chun: '役牌 中',
  roundWind: '場風',
  seatWind: '自風',
  rinshan: '嶺上開花',
  chankan: '槍槓',
  haitei: '海底摸月',
  houtei: '河底撈魚',
  sanshoku: '三色同順',
  ittsu: '一気通貫',
  chanta: '混全帯幺九',
  junchan: '純全帯幺九',
  toitoi: '対々和',
  sanankou: '三暗刻',
  sanshokuDoukou: '三色同刻',
  sankantsu: '三槓子',
  shousangen: '小三元',
  honroutou: '混老頭',
  honitsu: '混一色',
  chinitsu: '清一色',
  chiitoitsu: '七対子',
};

export const YAKUMAN_NAMES: Record<YakumanId, string> = {
  tenhou: '天和',
  chiihou: '地和',
  kokushi: '国士無双',
  kokushi13: '国士無双十三面待ち',
  suuankou: '四暗刻',
  suuankouTanki: '四暗刻単騎',
  daisangen: '大三元',
  tsuuiisou: '字一色',
  ryuuiisou: '緑一色',
  chinroutou: '清老頭',
  suukantsu: '四槓子',
  shousuushii: '小四喜',
  daisuushii: '大四喜',
  chuuren: '九蓮宝燈',
  junseiChuuren: '純正九蓮宝燈',
};

/** 単独でダブル役満になりうる役（rules.doubleYakumanHands で切り替え） */
const DOUBLE_YAKUMAN: ReadonlySet<YakumanId> = new Set([
  'kokushi13',
  'suuankouTanki',
  'junseiChuuren',
  'daisuushii',
]);

export interface YakuEntry {
  id: YakuId;
  name: string;
  han: number;
}

export interface YakumanEntry {
  id: YakumanId;
  name: string;
  multiplier: 1 | 2;
}

export type WaitType = 'ryanmen' | 'kanchan' | 'penchan' | 'shanpon' | 'tanki';

export interface Block {
  type: 'shuntsu' | 'koutsu' | 'kantsu';
  kind: TileKind;
  /** 副露、またはロンで完成した刻子（符と暗刻の判定上は明刻扱い） */
  open: boolean;
}

/** 和了形の解釈1通り */
export type Interpretation =
  | { shape: 'normal'; blocks: Block[]; pair: TileKind; wait: WaitType }
  | { shape: 'chiitoi' }
  | { shape: 'kokushi'; thirteenWait: boolean };

export interface YakuResult {
  yaku: YakuEntry[];
  yakuman: YakumanEntry[];
  fu: number;
}

const DRAGONS = [31, 32, 33] as const;
const WINDS = [27, 28, 29, 30] as const;
const GREEN: ReadonlySet<number> = new Set([19, 20, 21, 23, 25, 32]); // 2,3,4,6,8索と發

const isTripletLike = (b: Block): boolean => b.type !== 'shuntsu';

/** 和了形としてありうる全解釈。和了形でなければ空 */
export function interpretations(ctx: WinContext): Interpretation[] {
  const counts = countsOfIds(ctx.concealed);
  const win = kindOf(ctx.winningTile);
  const out: Interpretation[] = [];
  if (ctx.melds.length === 0 && isKokushi(counts)) {
    out.push({ shape: 'kokushi', thirteenWait: counts[win] === 2 });
  }
  if (ctx.melds.length === 0 && isChiitoi(counts)) out.push({ shape: 'chiitoi' });

  const meldBlocks: Block[] = ctx.melds.map((m) => {
    const k = Math.min(...m.tiles.map(kindOf));
    if (m.type === 'chi') return { type: 'shuntsu', kind: asKind(k), open: true };
    if (m.type === 'pon') return { type: 'koutsu', kind: asKind(k), open: true };
    return { type: 'kantsu', kind: asKind(k), open: isOpenMeld(m) };
  });

  for (const d of decompose(counts, ctx.melds.length)) {
    const seen = new Set<string>();
    const push = (wait: WaitType, index: number) => {
      const closed: Block[] = d.mentsu.map((m) => ({ type: m.type, kind: m.kind, open: false }));
      if (wait === 'shanpon' && !ctx.tsumo) closed[index]!.open = true;
      const key = `${wait}:${index === -1 ? 'p' : `${d.mentsu[index]!.type}${d.mentsu[index]!.kind}`}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push({ shape: 'normal', blocks: [...meldBlocks, ...closed], pair: d.pair, wait });
    };
    if (d.pair === win) push('tanki', -1);
    d.mentsu.forEach((m, i) => {
      if (m.type === 'koutsu') {
        if (m.kind === win) push('shanpon', i);
        return;
      }
      const pos = win - m.kind;
      if (pos < 0 || pos > 2) return;
      if (pos === 1) push('kanchan', i);
      else if (pos === 0) push(m.kind % 9 === 6 ? 'penchan' : 'ryanmen', i);
      else push(m.kind % 9 === 0 ? 'penchan' : 'ryanmen', i);
    });
  }
  return out;
}

/** 全牌（副露を含む）の種類ごとの枚数 */
function allCounts(ctx: WinContext): number[] {
  return countsOfIds([...ctx.concealed, ...ctx.melds.flatMap((m) => m.tiles)]);
}

function kindsPresent(counts: readonly number[]): TileKind[] {
  const out: TileKind[] = [];
  for (let k = 0; k < NUM_KINDS; k++) if ((counts[k] ?? 0) > 0) out.push(asKind(k));
  return out;
}

export function evaluate(ctx: WinContext, interp: Interpretation, rules: RuleConfig): YakuResult {
  const menzen = ctx.melds.every((m) => !isOpenMeld(m));
  const counts = allCounts(ctx);
  const kinds = kindsPresent(counts);
  const yakuman = evaluateYakuman(ctx, interp, kinds, counts, menzen, rules);
  if (yakuman.length > 0) return { yaku: [], yakuman, fu: 0 };

  const yaku: YakuEntry[] = [];
  const add = (id: YakuId, han: number) => yaku.push({ id, name: YAKU_NAMES[id], han });
  const roundWindKind = 27 + ctx.roundWind;
  const seatWindKind = 27 + ctx.seatWind;

  // 状況役
  if (ctx.riichi === 'double') add('doubleRiichi', 2);
  else if (ctx.riichi === 'riichi') add('riichi', 1);
  if (ctx.riichi !== 'none' && ctx.ippatsu && rules.ippatsu) add('ippatsu', 1);
  if (menzen && ctx.tsumo) add('menzenTsumo', 1);
  if (ctx.rinshan) add('rinshan', 1);
  if (ctx.chankan) add('chankan', 1);
  if (ctx.tsumo && ctx.haitei && !ctx.rinshan) add('haitei', 1);
  if (!ctx.tsumo && ctx.houtei) add('houtei', 1);

  // 牌姿によらない役
  if (kinds.every((k) => !isYaochu(k)) && (menzen || rules.kuitan)) add('tanyao', 1);
  const suits = new Set(kinds.filter((k) => !isHonor(k)).map((k) => Math.floor(k / 9)));
  const hasHonor = kinds.some(isHonor);
  if (suits.size === 1) {
    if (hasHonor) add('honitsu', menzen ? 3 : 2);
    else add('chinitsu', menzen ? 6 : 5);
  }
  if (kinds.every(isYaochu) && hasHonor && suits.size > 0) add('honroutou', 2);

  if (interp.shape === 'chiitoi') {
    add('chiitoitsu', 2);
    return { yaku, yakuman: [], fu: 25 };
  }
  if (interp.shape !== 'normal') return { yaku, yakuman: [], fu: 0 };

  const { blocks, pair, wait } = interp;
  const shuntsu = blocks.filter((b) => b.type === 'shuntsu');
  const triplets = blocks.filter(isTripletLike);
  const concealedTriplets = triplets.filter((b) => !b.open).length;
  const kans = blocks.filter((b) => b.type === 'kantsu').length;
  const isYakuhaiKind = (k: number) => DRAGONS.includes(k as 31) || k === roundWindKind || k === seatWindKind;

  // 平和
  const pinfu = menzen && shuntsu.length === 4 && !isYakuhaiKind(pair) && wait === 'ryanmen';
  if (pinfu) add('pinfu', 1);

  // 一盃口・二盃口
  if (menzen) {
    const byKind = new Map<number, number>();
    for (const b of shuntsu) byKind.set(b.kind, (byKind.get(b.kind) ?? 0) + 1);
    let dup = 0;
    for (const n of byKind.values()) dup += Math.floor(n / 2);
    if (dup >= 2) add('ryanpeikou', 3);
    else if (dup === 1) add('iipeikou', 1);
  }

  // 役牌
  for (const b of triplets) {
    if (b.kind === 31) add('haku', 1);
    if (b.kind === 32) add('hatsu', 1);
    if (b.kind === 33) add('chun', 1);
    if (b.kind === roundWindKind) add('roundWind', 1);
    if (b.kind === seatWindKind) add('seatWind', 1);
  }

  const shuntsuKinds = new Set(shuntsu.map((b) => b.kind));
  for (let n = 0; n < 7; n++) {
    if (shuntsuKinds.has(asKind(n)) && shuntsuKinds.has(asKind(9 + n)) && shuntsuKinds.has(asKind(18 + n))) {
      add('sanshoku', menzen ? 2 : 1);
      break;
    }
  }
  for (let s = 0; s < 3; s++) {
    const b = s * 9;
    if (shuntsuKinds.has(asKind(b)) && shuntsuKinds.has(asKind(b + 3)) && shuntsuKinds.has(asKind(b + 6))) {
      add('ittsu', menzen ? 2 : 1);
      break;
    }
  }
  const tripletKinds = new Set(triplets.map((b) => b.kind));
  for (let n = 0; n < 9; n++) {
    if (tripletKinds.has(asKind(n)) && tripletKinds.has(asKind(9 + n)) && tripletKinds.has(asKind(18 + n))) {
      add('sanshokuDoukou', 2);
      break;
    }
  }

  if (triplets.length === 4) add('toitoi', 2);
  if (concealedTriplets === 3) add('sanankou', 2);
  if (kans === 3) add('sankantsu', 2);

  const dragonTriplets = triplets.filter((b) => DRAGONS.includes(b.kind as 31)).length;
  if (dragonTriplets === 2 && DRAGONS.includes(pair as 31)) add('shousangen', 2);

  // 混全帯幺九・純全帯幺九（順子が1つ以上必要。全て幺九牌なら混老頭側で扱う）
  const blockHasYaochu = (b: Block) =>
    b.type === 'shuntsu' ? b.kind % 9 === 0 || b.kind % 9 === 6 : isYaochu(b.kind);
  if (shuntsu.length > 0 && blocks.every(blockHasYaochu) && isYaochu(pair)) {
    if (hasHonor) add('chanta', menzen ? 2 : 1);
    else add('junchan', menzen ? 3 : 2);
  }

  return { yaku, yakuman: [], fu: calcFu(ctx, interp, menzen, pinfu, roundWindKind, seatWindKind) };
}

function calcFu(
  ctx: WinContext,
  interp: Extract<Interpretation, { shape: 'normal' }>,
  menzen: boolean,
  pinfu: boolean,
  roundWindKind: number,
  seatWindKind: number,
): number {
  if (pinfu && ctx.tsumo) return 20;
  let fu = 20;
  if (menzen && !ctx.tsumo) fu += 10;
  if (ctx.tsumo && !pinfu) fu += 2;
  for (const b of interp.blocks) {
    if (b.type === 'shuntsu') continue;
    let f = isYaochu(b.kind) ? 4 : 2;
    if (!b.open) f *= 2;
    if (b.type === 'kantsu') f *= 4;
    fu += f;
  }
  const p = interp.pair;
  if (DRAGONS.includes(p as 31)) fu += 2;
  if (p === roundWindKind) fu += 2;
  if (p === seatWindKind) fu += 2;
  if (interp.wait === 'kanchan' || interp.wait === 'penchan' || interp.wait === 'tanki') fu += 2;
  // 喰い平和形のロン（20符）は30符
  if (fu === 20 && !menzen) fu = 30;
  return Math.ceil(fu / 10) * 10;
}

function evaluateYakuman(
  ctx: WinContext,
  interp: Interpretation,
  kinds: TileKind[],
  counts: readonly number[],
  menzen: boolean,
  rules: RuleConfig,
): YakumanEntry[] {
  const out: YakumanEntry[] = [];
  const add = (id: YakumanId) =>
    out.push({
      id,
      name: YAKUMAN_NAMES[id],
      multiplier: DOUBLE_YAKUMAN.has(id) && rules.doubleYakumanHands ? 2 : 1,
    });

  if (ctx.tenhou && ctx.tsumo) add('tenhou');
  if (ctx.chiihou && ctx.tsumo) add('chiihou');
  if (kinds.every(isHonor)) add('tsuuiisou');
  if (kinds.every((k) => GREEN.has(k))) add('ryuuiisou');
  if (kinds.every((k) => isYaochu(k) && !isHonor(k))) add('chinroutou');

  if (interp.shape === 'kokushi') {
    add(interp.thirteenWait ? 'kokushi13' : 'kokushi');
    return out;
  }
  if (interp.shape !== 'normal') return out;

  const triplets = interp.blocks.filter(isTripletLike);
  const concealed = triplets.filter((b) => !b.open).length;
  if (concealed === 4) add(interp.wait === 'tanki' ? 'suuankouTanki' : 'suuankou');
  const dragon = triplets.filter((b) => DRAGONS.includes(b.kind as 31)).length;
  if (dragon === 3) add('daisangen');
  const wind = triplets.filter((b) => WINDS.includes(b.kind as 27)).length;
  if (wind === 4) add('daisuushii');
  else if (wind === 3 && WINDS.includes(interp.pair as 27)) add('shousuushii');
  if (interp.blocks.filter((b) => b.type === 'kantsu').length === 4) add('suukantsu');

  // 九蓮宝燈: 門前（暗槓も不可）・一色で 1112345678999 + 1枚
  if (menzen && ctx.melds.length === 0) {
    const suit = Math.floor((kinds[0] ?? 27) / 9);
    if (suit < 3 && kinds.every((k) => Math.floor(k / 9) === suit)) {
      const c = Array.from({ length: 9 }, (_, i) => counts[suit * 9 + i] ?? 0);
      const base = [3, 1, 1, 1, 1, 1, 1, 1, 3];
      if (c.every((n, i) => n >= base[i]!)) {
        const before = [...c];
        before[kindOf(ctx.winningTile) - suit * 9]!--;
        add(before.every((n, i) => n === base[i]) ? 'junseiChuuren' : 'chuuren');
      }
    }
  }
  return out;
}
