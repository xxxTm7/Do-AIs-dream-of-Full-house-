import { describe, expect, it } from 'vitest';
import { STANDARD_4P } from '../../rules/presets';
import type { RuleConfig } from '../../rules/types';
import type { ScoringMeld } from '../meld';
import { parseTiles, kindOf, type TileId } from '../tile';
import { doraKindOf } from './dora';
import { basePoints, scoreWin } from './score';
import type { WinContext } from './win-context';

/**
 * hand: 和了牌を除く手牌、win: 和了牌（表記は1枚）。
 * 牌 ID はテスト内で重複しないよう、和了牌は手牌と同じ表記の続きとして割り当てる。
 */
function ctx(
  hand: string,
  win: string,
  opts: Partial<WinContext> & { meldStr?: [ScoringMeld['type'], string][] } = {},
): WinContext {
  const { meldStr = [], ...rest } = opts;
  const ids = mergeParse(
    hand,
    win,
    meldStr.map((m) => m[1]),
  );
  return {
    concealed: [...ids.hand, ids.win],
    melds: meldStr.map(([type], i) => ({ type, tiles: ids.melds[i]! })),
    winningTile: ids.win,
    tsumo: false,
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
    ...rest,
  };
}

/** 手牌・和了牌・副露をまとめて parseTiles し、ID の重複を避ける */
function mergeParse(
  hand: string,
  win: string,
  melds: string[],
): { hand: TileId[]; win: TileId; melds: TileId[][] } {
  const parts = [hand, win, ...melds];
  const ids = parseTiles(parts.join(''));
  const sizes = parts.map((p) => parseTiles(p).length);
  const out: TileId[][] = [];
  let i = 0;
  for (const n of sizes) {
    out.push(ids.slice(i, i + n));
    i += n;
  }
  return { hand: out[0]!, win: out[1]![0]!, melds: out.slice(2) };
}

const rules = (over: Partial<RuleConfig> = {}): RuleConfig => ({ ...structuredClone(STANDARD_4P), ...over });

const score = (c: WinContext, r: RuleConfig = rules()) => scoreWin(c, r);
const yakuIds = (c: WinContext, r?: RuleConfig) =>
  score(c, r)
    ?.yaku.map((y) => y.id)
    .sort();

describe('基本点と支払い', () => {
  it('符と翻から基本点', () => {
    expect(basePoints(1, 30, STANDARD_4P)).toEqual({ base: 240, limit: 'none' });
    expect(basePoints(4, 40, STANDARD_4P)).toEqual({ base: 2000, limit: 'mangan' });
    expect(basePoints(6, 30, STANDARD_4P).limit).toBe('haneman');
    expect(basePoints(8, 30, STANDARD_4P).limit).toBe('baiman');
    expect(basePoints(11, 30, STANDARD_4P).limit).toBe('sanbaiman');
    expect(basePoints(13, 30, STANDARD_4P)).toEqual({ base: 8000, limit: 'kazoeYakuman' });
    expect(basePoints(13, 30, { kiriageMangan: false, kazoeYakuman: false })).toEqual({
      base: 6000,
      limit: 'sanbaiman',
    });
  });

  it('切り上げ満貫は設定で切り替え（4翻30符・3翻60符）', () => {
    expect(basePoints(4, 30, STANDARD_4P)).toEqual({ base: 1920, limit: 'none' });
    expect(basePoints(4, 30, { kiriageMangan: true, kazoeYakuman: true }).limit).toBe('mangan');
    expect(basePoints(3, 60, { kiriageMangan: true, kazoeYakuman: true }).limit).toBe('mangan');
  });
});

describe('通常役と点数', () => {
  it('平和・断幺九・門前ツモ 3翻20符 子ツモ 700/1300', () => {
    const r = score(ctx('234m567m234p67s55p', '8s', { tsumo: true }))!;
    expect(r.yaku.map((y) => y.id).sort()).toEqual(['menzenTsumo', 'pinfu', 'tanyao']);
    expect([r.han, r.fu]).toEqual([3, 20]);
    expect(r.payment.tsumo).toEqual({ dealer: 1300, nonDealer: 700 });
  });

  it('平和・断幺九 ロン 2翻30符 2000', () => {
    const r = score(ctx('234m567m234p67s55p', '8s'))!;
    expect([r.han, r.fu, r.payment.ron]).toEqual([2, 30, 2000]);
  });

  it('七対子 2翻25符 子ロン1600', () => {
    const r = score(ctx('1133557799m112p', '2p'))!;
    expect(r.yaku.map((y) => y.id)).toEqual(['chiitoitsu']);
    expect([r.han, r.fu, r.payment.ron]).toEqual([2, 25, 1600]);
  });

  it('場風の暗刻・嵌張 1翻40符 子ロン1300', () => {
    const r = score(ctx('111z123m456p79s22p', '8s'))!;
    expect(r.yaku.map((y) => y.id)).toEqual(['roundWind']);
    expect([r.han, r.fu, r.payment.ron]).toEqual([1, 40, 1300]);
  });

  it('親の1翻30符ロンは1500', () => {
    const r = score(
      ctx('123m456p79s22p', '8s', { isDealer: true, seatWind: 0, meldStr: [['pon', '777z']] }),
    )!;
    expect(r.yaku.map((y) => y.id)).toEqual(['chun']);
    // 20 + 中の明刻4 + 嵌張2 = 26 → 30符
    expect([r.han, r.fu, r.payment.ron]).toEqual([1, 30, 1500]);
  });

  it('喰い平和形のロンは30符', () => {
    const r = score(ctx('234m567m67s55p', '8s', { meldStr: [['chi', '234p']] }))!;
    expect(r.yaku.map((y) => y.id)).toEqual(['tanyao']);
    expect([r.han, r.fu]).toEqual([1, 30]);
  });

  it('喰いタンなしなら副露の断幺九は役にならない', () => {
    expect(
      score(ctx('234m567m67s55p', '8s', { meldStr: [['chi', '234p']] }), rules({ kuitan: false })),
    ).toBeNull();
  });

  it('三色同順・混全帯幺九 4翻40符 満貫8000', () => {
    const r = score(ctx('123m123p123s89m55z', '7m'))!;
    expect(r.yaku.map((y) => y.id).sort()).toEqual(['chanta', 'sanshoku']);
    expect([r.han, r.fu, r.payment.ron]).toEqual([4, 40, 8000]);
  });

  it('二盃口は七対子より高く評価される', () => {
    const r = score(ctx('223344m556677p8s', '8s'))!;
    expect(r.yaku.map((y) => y.id).sort()).toEqual(['ryanpeikou', 'tanyao']);
    expect(r.payment.ron).toBe(8000);
  });

  it('一気通貫・混一色（門前）', () => {
    expect(yakuIds(ctx('123456789m11z22z', '2z', { seatWind: 2, roundWind: 0 }))).toEqual([
      'honitsu',
      'ittsu',
    ]);
  });

  it('清一色＋七対子 8翻 倍満16000', () => {
    const r = score(ctx('1122445577889m', '9m'))!;
    expect(r.yaku.map((y) => y.id).sort()).toEqual(['chiitoitsu', 'chinitsu']);
    expect(r.payment.ron).toBe(16000);
  });

  it('七対子にも読める手は、高い方（清一色・二盃口・平和）で数える', () => {
    const r = score(ctx('1122335577889m', '9m'))!;
    expect(r.yaku.map((y) => y.id).sort()).toEqual(['chinitsu', 'pinfu', 'ryanpeikou']);
    expect(r.han).toBe(10);
  });

  it('対々和・三暗刻・役牌（双碰ロンで1つは明刻）5翻 満貫', () => {
    const r = score(ctx('111m222p333s44z55z', '5z'))!;
    expect(r.yaku.map((y) => y.id).sort()).toEqual(['haku', 'sanankou', 'toitoi']);
    expect(r.payment.ron).toBe(8000);
  });

  it('三色同刻・小三元・混老頭', () => {
    expect(yakuIds(ctx('111m111p111s5z', '5z', { meldStr: [['pon', '777z']] }))).toEqual(
      expect.arrayContaining(['sanshokuDoukou', 'toitoi']),
    );
    expect(yakuIds(ctx('555z666z77z123m45p', '6p'))).toEqual(
      expect.arrayContaining(['shousangen', 'haku', 'hatsu']),
    );
    expect(yakuIds(ctx('111m999p111z22z99s', '9s', { seatWind: 1 }))).toEqual(
      expect.arrayContaining(['honroutou', 'toitoi']),
    );
  });

  it('純全帯幺九', () => {
    expect(yakuIds(ctx('123m789m123p99s78s', '9s'))).toEqual(expect.arrayContaining(['junchan']));
  });

  it('連風牌の雀頭は4符', () => {
    // 親（東家）・東場。東の雀頭 + 4面子すべて順子 + 嵌張ロン: 20+10+4+2 = 36 → 40符
    const r = score(
      ctx('123m456m789p13s11z', '2s', { isDealer: true, seatWind: 0, roundWind: 0, riichi: 'riichi' }),
    )!;
    expect(r.fu).toBe(40);
  });

  it('暗槓の幺九牌は32符', () => {
    const r = score(ctx('123m456p33p55s', '5s', { meldStr: [['ankan', '1111z']], riichi: 'riichi' }))!;
    // 20 + 門前ロン10 + 暗槓(東)32 + 双碰ロンの明刻(5索)2 = 64 → 70符
    expect(r.fu).toBe(70);
    expect(r.yaku.map((y) => y.id)).toEqual(expect.arrayContaining(['riichi', 'roundWind']));
  });

  it('役がなければ和了できない（ドラは役にならない）', () => {
    const c = ctx('123m456p789s234s9p', '9p');
    expect(score(c)).toBeNull();
    expect(score({ ...c, doraIndicators: parseTiles('8p') })).toBeNull();
  });

  it('翻縛り2翻なら1翻の手は和了できない', () => {
    expect(score(ctx('111z123m456p79s22p', '8s'), rules({ minHan: 2 }))).toBeNull();
  });
});

describe('状況役', () => {
  const base = () => ctx('123m456p789s234s9p', '9p');
  it('立直・一発・裏ドラ', () => {
    const r = score({ ...base(), riichi: 'riichi', ippatsu: true, uraIndicators: parseTiles('8p') })!;
    expect(r.yaku.map((y) => y.id).sort()).toEqual(['ippatsu', 'riichi']);
    expect(r.dora.ura).toBe(2);
  });
  it('一発なしのルールでは一発がつかない', () => {
    const r = score({ ...base(), riichi: 'riichi', ippatsu: true }, rules({ ippatsu: false }))!;
    expect(r.yaku.map((y) => y.id)).toEqual(['riichi']);
  });
  it('裏ドラなしのルール・立直なしでは裏ドラを数えない', () => {
    expect(
      score({ ...base(), riichi: 'riichi', uraIndicators: parseTiles('8p') }, rules({ uraDora: false }))!.dora
        .ura,
    ).toBe(0);
  });
  it('ダブル立直・海底・河底・嶺上・槍槓', () => {
    expect(yakuIds({ ...base(), riichi: 'double' })).toEqual(['doubleRiichi']);
    expect(yakuIds({ ...base(), houtei: true })).toEqual(['houtei']);
    expect(yakuIds({ ...base(), chankan: true })).toEqual(['chankan']);
    expect(yakuIds({ ...base(), tsumo: true, haitei: true })).toEqual(['haitei', 'menzenTsumo']);
    expect(yakuIds({ ...base(), tsumo: true, haitei: true, rinshan: true })).toEqual([
      'menzenTsumo',
      'rinshan',
    ]);
  });
});

describe('ドラ', () => {
  it('表示牌の次がドラ（数牌は9→1、風牌は北→東、三元牌は中→白）', () => {
    const k = (s: string) => kindOf(parseTiles(s)[0]!);
    expect(doraKindOf(parseTiles('9m')[0]!, 4)).toBe(k('1m'));
    expect(doraKindOf(parseTiles('4z')[0]!, 4)).toBe(k('1z'));
    expect(doraKindOf(parseTiles('7z')[0]!, 4)).toBe(k('5z'));
    expect(doraKindOf(parseTiles('3p')[0]!, 4)).toBe(k('4p'));
  });
  it('三麻では1萬→9萬、9萬→1萬', () => {
    expect(doraKindOf(parseTiles('1m')[0]!, 3)).toBe(8);
    expect(doraKindOf(parseTiles('9m')[0]!, 3)).toBe(0);
  });
  it('赤ドラとドラを数える', () => {
    const r = score(ctx('234m067m234p67s55p', '8s', { doraIndicators: parseTiles('4p') }))!;
    expect(r.dora).toEqual({ dora: 2, aka: 1, ura: 0, kita: 0 });
    expect(r.han).toBe(2 + 3);
  });
});

describe('役満', () => {
  it('国士無双十三面待ちはダブル役満（設定で単独役満）', () => {
    const c = ctx('19m19p19s1234567z', '1m');
    expect(score(c)!.payment.ron).toBe(64000);
    expect(score(c, rules({ doubleYakumanHands: false }))!.payment.ron).toBe(32000);
    expect(score(ctx('19m19p19s1234566z', '7z'))!.yakuman.map((y) => y.id)).toEqual(['kokushi']);
  });

  it('四暗刻単騎はダブル役満、双碰ロンは四暗刻にならない、双碰ツモは四暗刻', () => {
    expect(score(ctx('111m222p333s444z5z', '5z'))!.payment.ron).toBe(64000);
    expect(score(ctx('111m222p333s44z55z', '5z'))!.yakuman).toEqual([]);
    const t = score(ctx('111m222p333s44z55z', '5z', { tsumo: true }))!;
    expect(t.yakuman.map((y) => y.id)).toEqual(['suuankou']);
    expect(t.payment.tsumo).toEqual({ dealer: 16000, nonDealer: 8000 });
  });

  it('複合役満（大三元＋字一色＋四暗刻単騎）は倍数を合算、設定で最大のみ', () => {
    const c = ctx('555z666z777z111z2z', '2z');
    const r = score(c)!;
    expect(r.yakuman.map((y) => y.id).sort()).toEqual(['daisangen', 'suuankouTanki', 'tsuuiisou']);
    expect(r.yakumanMultiplier).toBe(4);
    expect(r.payment.ron).toBe(128000);
    expect(score(c, rules({ multipleYakuman: false }))!.yakumanMultiplier).toBe(2);
  });

  it('純正九蓮宝燈はダブル、九蓮宝燈は単独', () => {
    expect(score(ctx('1112345678999m', '5m', { tsumo: true }))!.yakuman.map((y) => y.id)).toEqual([
      'junseiChuuren',
    ]);
    expect(score(ctx('1123456789999m', '1m'))!.yakuman.map((y) => y.id)).toEqual(['chuuren']);
  });

  it('緑一色・清老頭・大四喜・小四喜・字一色七対子', () => {
    expect(score(ctx('223344s666s888s6z', '6z'))!.yakuman.map((y) => y.id)).toContain('ryuuiisou');
    expect(score(ctx('111m999m111p999p1s', '1s'))!.yakuman.map((y) => y.id)).toContain('chinroutou');
    expect(score(ctx('111z222z333z444z5m', '5m'))!.yakuman.map((y) => y.id)).toContain('daisuushii');
    expect(score(ctx('111z222z333z44z23m', '4m'))!.yakuman.map((y) => y.id)).toEqual(['shousuushii']);
    expect(score(ctx('1122334455667z', '7z'))!.yakuman.map((y) => y.id)).toEqual(['tsuuiisou']);
  });

  it('天和・地和（ツモのみ）', () => {
    const c = ctx('234m567m234p67s55p', '8s', { tsumo: true, isDealer: true, seatWind: 0, tenhou: true });
    expect(score(c)!.yakuman.map((y) => y.id)).toEqual(['tenhou']);
    expect(score(c)!.payment.tsumo.nonDealer).toBe(16000);
  });
});
