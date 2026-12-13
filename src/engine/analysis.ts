import { isAgari } from './hand/agari';
import { scoreWin, type ScoreResult } from './hand/score';
import { shanten } from './hand/shanten';
import { waits } from './hand/wait';
import type { WinContext } from './hand/win-context';
import { isOpenMeld } from './meld';
import { seatWindOf, type ClaimSource, type GameState, type PlayerRoundState, type Seat } from './state';
import { countsOfIds, isYaochu, kindOf, YAOCHU_KINDS, type TileId, type TileKind } from './tile';

/** 手牌＋ツモ牌 */
export const allHandTiles = (p: PlayerRoundState): TileId[] =>
  p.drawn === null ? [...p.hand] : [...p.hand, p.drawn];

export const isMenzen = (p: PlayerRoundState): boolean => p.melds.every((m) => !isOpenMeld(m));

/** 13枚形（3n+1）の手牌の待ち */
export function waitsOf(tiles: readonly TileId[], meldCount: number): TileKind[] {
  return waits(countsOfIds(tiles), meldCount);
}

export function isTenpai(tiles: readonly TileId[], meldCount: number): boolean {
  return shanten(countsOfIds(tiles), meldCount) === 0 && waitsOf(tiles, meldCount).length > 0;
}

/** 捨て牌フリテン・同巡内フリテン・立直後フリテンのいずれか */
export function isFuriten(p: PlayerRoundState): boolean {
  if (p.temporaryFuriten || p.riichiFuriten) return true;
  const w = new Set<number>(waitsOf(p.hand, p.melds.length));
  return p.discards.some((d) => w.has(kindOf(d.tile)));
}

/** 第一巡（自分がまだ打牌しておらず、誰も鳴いていない） */
export const isFirstTurn = (s: GameState, seat: Seat): boolean =>
  !s.round!.interrupted && s.round!.players[seat]!.discards.length === 0;

export interface WinFlags {
  tsumo: boolean;
  rinshan?: boolean;
  chankan?: boolean;
}

export function winContextFor(s: GameState, seat: Seat, winningTile: TileId, flags: WinFlags): WinContext {
  const r = s.round!;
  const p = r.players[seat]!;
  const concealed = flags.tsumo ? [...p.hand, winningTile] : [...p.hand, winningTile];
  const first = isFirstTurn(s, seat);
  const isDealer = seat === s.table.dealer;
  return {
    concealed,
    melds: p.melds,
    winningTile,
    tsumo: flags.tsumo,
    seatWind: seatWindOf(seat, s.table.dealer, s.rules.players),
    roundWind: s.table.roundWind,
    isDealer,
    riichi: p.riichi ? (p.riichi.double ? 'double' : 'riichi') : 'none',
    ippatsu: p.riichi?.ippatsu ?? false,
    haitei: flags.tsumo && r.live.length === 0 && !flags.rinshan,
    houtei: !flags.tsumo && r.live.length === 0,
    rinshan: flags.rinshan ?? false,
    chankan: flags.chankan ?? false,
    tenhou: flags.tsumo && first && isDealer,
    chiihou: flags.tsumo && first && !isDealer,
    doraIndicators: r.dead.indicators.slice(0, r.revealedIndicators),
    uraIndicators: r.dead.uraIndicators.slice(0, r.revealedIndicators),
    kita: p.kita,
  };
}

/** ツモ和了の点数（できなければ null）。ツモ牌は p.drawn */
export function tsumoScore(s: GameState, seat: Seat): ScoreResult | null {
  const r = s.round!;
  const p = r.players[seat]!;
  if (p.drawn === null) return null;
  if (!isAgari(countsOfIds(allHandTiles(p)), p.melds.length)) return null;
  return scoreWin(winContextFor(s, seat, p.drawn, { tsumo: true, rinshan: r.rinshanDraw }), s.rules);
}

/** ロンの点数（できなければ null）。フリテンも考慮する */
export function ronScore(s: GameState, seat: Seat, tile: TileId, source: ClaimSource): ScoreResult | null {
  const p = s.round!.players[seat]!;
  if (!isAgari(countsOfIds([...p.hand, tile]), p.melds.length)) return null;
  if (isFuriten(p)) return null;
  const ctx = winContextFor(s, seat, tile, {
    tsumo: false,
    chankan: source === 'kakan' || source === 'ankan',
  });
  if (source === 'ankan') {
    // 暗槓に対する槍槓は国士無双のみ
    const result = scoreWin(ctx, s.rules);
    return result && result.yakuman.some((y) => y.id === 'kokushi' || y.id === 'kokushi13') ? result : null;
  }
  return scoreWin(ctx, s.rules);
}

/** 打牌された牌が和了形を完成させるか（役の有無・フリテンを問わない。見逃しフリテンの判定用） */
export function completesHand(p: PlayerRoundState, tile: TileId): boolean {
  return isAgari(countsOfIds([...p.hand, tile]), p.melds.length);
}

/** 九種九牌の条件（么九牌が9種類以上） */
export function yaochuKindCount(tiles: readonly TileId[]): number {
  const kinds = new Set(tiles.map(kindOf));
  return YAOCHU_KINDS.filter((k) => kinds.has(k)).length;
}

/** 流し満貫の条件: 河がすべて么九牌で、1枚も鳴かれていない */
export function isNagashi(p: PlayerRoundState): boolean {
  return (
    p.discards.length > 0 && p.discards.every((d) => isYaochu(kindOf(d.tile)) && d.calledBy === undefined)
  );
}
