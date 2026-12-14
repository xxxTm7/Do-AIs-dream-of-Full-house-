import { InvariantError } from './errors';
import type { GameState } from './state';
import { buildTileSet } from './wall';

/**
 * 状態の整合性を検査する（テスト・自動対局用）。違反があれば InvariantError。
 * - ルールの牌セットの全牌が、山・王牌・手牌・ツモ牌・副露・抜き北・河・保留中の牌のどこか1か所にだけある
 * - 各席の手牌枚数が副露数と手番に見合っている
 * - 点数の合計（供託を含む）が保存されている
 */
export function checkInvariants(state: GameState): void {
  const total = state.scores.reduce((a, b) => a + b, 0) + state.table.riichiSticks * 1000;
  if (total !== state.rules.startingPoints * state.rules.players) {
    throw new InvariantError(`点数の合計が${total}`);
  }
  const r = state.round;
  const pending = state.pending;
  if (!r || pending.kind === 'roundEnd' || pending.kind === 'yame' || pending.kind === 'gameEnd') return;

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
    p.melds.forEach((m) => m.tiles.forEach((t) => put(t, `席${i}の副露`)));
    p.kita.forEach((t) => put(t, `席${i}の抜き北`));
    p.discards.filter((d) => d.calledBy === undefined).forEach((d) => put(d.tile, `席${i}の河`));
  });
  if (pending.kind === 'claim' && (pending.source === 'kakan' || pending.source === 'kita')) {
    put(pending.tile, '保留中');
  }
  const expected = buildTileSet(state.rules);
  if (seen.size !== expected.length) {
    throw new InvariantError(`牌の総数が${seen.size}枚（期待値 ${expected.length}）`);
  }
  for (const id of expected) {
    if (!seen.has(id)) throw new InvariantError(`牌${id}が見つからない`);
  }

  r.players.forEach((p, i) => {
    const holder =
      (pending.kind === 'turn' && pending.seat === i) ||
      (pending.kind === 'claim' && pending.source === 'ankan' && pending.from === i);
    const count = p.hand.length + (p.drawn === null ? 0 : 1);
    const want = 13 - 3 * p.melds.length + (holder ? 1 : 0);
    if (count !== want) throw new InvariantError(`席${i}の手牌が${count}枚（期待値 ${want}）`);
  });
}
