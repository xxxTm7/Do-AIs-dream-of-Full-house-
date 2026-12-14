import { describe, expect, it } from 'vitest';
import type { PlayerAction } from '../../engine/actions';
import { newGame } from '../../engine/game';
import { apply } from '../../engine/reducer';
import type { TileId } from '../../engine/tile';
import { toPlayerView } from '../../engine/view';
import { STANDARD_4P } from '../../rules/presets';
import { AUTO_OFF, autoAction } from './auto-play';

const base = toPlayerView(
  apply(newGame(STANDARD_4P, 'auto'), { by: 'system', act: { type: 'startRound' } }).state,
  0,
);
const hand = base.round!.myHand;
const drawnTile = hand[0]! as TileId;
const req = (legal: PlayerAction[], drawn: TileId | null = drawnTile) => ({
  view: { ...base, round: { ...base.round!, myDrawn: drawn } },
  legal,
});
const discards: PlayerAction[] = [
  { type: 'discard', tile: hand[1]! },
  { type: 'discard', tile: drawnTile, riichi: true },
  { type: 'discard', tile: drawnTile },
];
const all = { win: true, noCalls: true, tsumogiri: true, kita: true };

describe('自動操作', () => {
  it('すべてオフなら何もしない', () => {
    expect(autoAction(req([{ type: 'ron' }, { type: 'pass' }]), AUTO_OFF)).toBeNull();
    expect(autoAction(req(discards), AUTO_OFF)).toBeNull();
  });

  it('自動和了: ロン・ツモを選ぶ。オフならロンできる鳴きは見送らない', () => {
    expect(autoAction(req([{ type: 'ron' }, { type: 'pass' }]), all)).toEqual({ type: 'ron' });
    expect(autoAction(req([{ type: 'tsumo' }, ...discards]), all)).toEqual({ type: 'tsumo' });
    expect(autoAction(req([{ type: 'ron' }, { type: 'pass' }]), { ...all, win: false })).toBeNull();
    expect(autoAction(req([{ type: 'tsumo' }, ...discards]), { ...all, win: false })).toBeNull();
  });

  it('鳴きなし: ポン・チー・カンを見送る', () => {
    const legal: PlayerAction[] = [
      { type: 'pon', tiles: [hand[2]!, hand[3]!] },
      { type: 'minkan' },
      { type: 'pass' },
    ];
    expect(autoAction(req(legal), { ...AUTO_OFF, noCalls: true })).toEqual({ type: 'pass' });
    expect(autoAction(req(legal), { ...AUTO_OFF, tsumogiri: true })).toBeNull();
  });

  it('ツモ切り: ツモった牌を立直なしで切る。鳴いた後（ツモ牌なし）は止まる', () => {
    expect(autoAction(req(discards), { ...AUTO_OFF, tsumogiri: true })).toEqual({
      type: 'discard',
      tile: drawnTile,
    });
    expect(autoAction(req(discards, null), { ...AUTO_OFF, tsumogiri: true })).toBeNull();
  });

  it('自動北抜き: 北を抜けるときは抜く。ツモ切りより先、和了の判断より後', () => {
    const legal: PlayerAction[] = [{ type: 'kita' }, ...discards];
    expect(autoAction(req(legal), { ...AUTO_OFF, kita: true })).toEqual({ type: 'kita' });
    expect(autoAction(req(legal), { ...AUTO_OFF, tsumogiri: true, kita: true })).toEqual({ type: 'kita' });
    expect(autoAction(req(legal), { ...AUTO_OFF, tsumogiri: true })).toEqual({
      type: 'discard',
      tile: drawnTile,
    });
    expect(autoAction(req(legal), AUTO_OFF)).toBeNull();
    // 和了できるときは自動和了がオフなら人間に聞く（北を抜いて和了を逃さない）
    expect(autoAction(req([{ type: 'tsumo' }, ...legal]), { ...AUTO_OFF, kita: true })).toBeNull();
  });

  it('九種九牌を宣言できるときは北抜きもツモ切りもしない', () => {
    const legal: PlayerAction[] = [{ type: 'kyuushu' }, { type: 'kita' }, ...discards];
    expect(autoAction(req(legal), { ...all, win: false })).toBeNull();
  });

  it('アガリやめの確認は自動にしない', () => {
    expect(autoAction(req([{ type: 'yame' }, { type: 'continue' }]), all)).toBeNull();
  });
});
