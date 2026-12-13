import { InvariantError } from './errors';
import type { GameState } from './state';
import { buildTileSet } from './wall';

/**
 * 状態の整合性を検査する（テスト・自動対局用）。違反があれば InvariantError。
 * - ルールの牌セットの全牌が、山・王牌・手牌・ツモ牌・河のどこか1か所にだけある
 * - 手番の席だけがツモ牌を持つ
 */
export function checkInvariants(state: GameState): void {
  const r = state.round;
  if (!r) return;
  const seen = new Map<number, string>();
  const put = (id: number, where: string) => {
    const prev = seen.get(id);
    if (prev !== undefined) throw new InvariantError(`牌${id}が${prev}と${where}に重複`);
    seen.set(id, where);
  };
  r.live.forEach((t) => put(t, '山'));
  r.dead.rinshan.forEach((t) => put(t, '嶺上'));
  r.dead.indicators.forEach((t) => put(t, 'ドラ表示'));
  r.dead.uraIndicators.forEach((t) => put(t, '裏ドラ表示'));
  r.players.forEach((p, i) => {
    p.hand.forEach((t) => put(t, `席${i}の手牌`));
    if (p.drawn !== null) put(p.drawn, `席${i}のツモ牌`);
    p.discards.forEach((d) => put(d.tile, `席${i}の河`));
    if (p.hand.length !== 13) throw new InvariantError(`席${i}の手牌が${p.hand.length}枚`);
  });
  const expected = buildTileSet(state.rules);
  if (seen.size !== expected.length) {
    throw new InvariantError(`牌の総数が${seen.size}枚（期待値 ${expected.length}）`);
  }
  for (const id of expected) {
    if (!seen.has(id)) throw new InvariantError(`牌${id}が見つからない`);
  }
  r.players.forEach((p, i) => {
    const isTurn = r.pending.kind === 'turn' && r.pending.seat === i;
    if (isTurn !== (p.drawn !== null) && r.pending.kind === 'turn') {
      throw new InvariantError(`席${i}のツモ牌の有無が手番と矛盾`);
    }
  });
}
