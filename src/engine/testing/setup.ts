import type { RuleConfig } from '../../rules/types';
import { newGame } from '../game';
import type { GameState, PlayerRoundState, Seat } from '../state';
import { parseKinds, type TileId } from '../tile';
import { buildTileSet, deadWallSize } from '../wall';

/**
 * テスト用に、手牌とツモ順を指定した局の状態を作る。
 * hands: 各席の13枚（表記）。draws: 親の最初のツモから順にツモる牌。残りは任意の順で山と王牌に入る。
 * '0' は赤5。通常の5は赤以外のコピーを使う。末尾の '*N' は残りの牌から N 枚を補う。
 */
export function setupRound(
  rules: RuleConfig,
  hands: string[],
  draws: string[],
  opts: { dealer?: Seat; scores?: number[]; indicators?: string } = {},
): GameState {
  const s = newGame(rules, 'setup');
  const dealer = opts.dealer ?? 0;
  s.table.dealer = dealer;
  if (opts.scores) s.scores = opts.scores;
  const pool = new Set<number>(buildTileSet(rules));
  const take = (notation: string): TileId[] =>
    [...notation.matchAll(/[0-9]+[mpsz]/g)].flatMap((g) => {
      const suit = g[0].at(-1)!;
      return [...g[0].slice(0, -1)].map((ch) => {
        const red = ch === '0';
        const kind = parseKinds(`${red ? 5 : ch}${suit}`)[0]!;
        const copies = red ? [0] : [1, 2, 3, 0];
        for (const c of copies) {
          const id = kind * 4 + c;
          const isFive = kind === 4 || kind === 13 || kind === 22;
          if (!red && isFive && c === 0 && rules.redFives) {
            // 赤のコピーは '0' 指定時のみ使う
            continue;
          }
          if (pool.has(id)) {
            pool.delete(id);
            return id as TileId;
          }
        }
        throw new Error(`牌が足りない: ${ch}${suit}`);
      });
    });
  const fillers = hands.map((h) => Number(/\*(\d+)$/.exec(h)?.[1] ?? 0));
  const handIds = hands.map((h) => take(h.replace(/\*\d+$/, '')));
  const drawIds = draws.flatMap(take);
  const indicator = opts.indicators ? take(opts.indicators) : [];
  // 補う牌は字牌・数牌が偏らないよう、種類をまたいで1枚ずつ取る
  const byKind = [...pool].sort((a, b) => (a & 3) - (b & 3) || a - b);
  handIds.forEach((ids, i) => {
    for (let n = 0; n < fillers[i]!; n++) {
      const t = byKind.shift()!;
      pool.delete(t);
      ids.push(t as TileId);
    }
  });
  handIds.forEach((ids, i) => {
    if (ids.length !== 13) throw new Error(`席${i}の手牌が${ids.length}枚（13枚必要）: ${hands[i]}`);
  });
  const rest = [...pool] as TileId[];
  const deadSize = deadWallSize(rules);
  const dead = [...indicator, ...rest.splice(0, deadSize - indicator.length)];
  const live = [...drawIds.slice(1), ...rest];
  const players: PlayerRoundState[] = handIds.map((hand) => ({
    hand,
    drawn: null,
    melds: [],
    discards: [],
    kita: [],
    riichi: null,
    temporaryFuriten: false,
    riichiFuriten: false,
    kuikae: [],
    pao: {},
  }));
  players[dealer]!.drawn = drawIds[0]!;
  const rc = rules.rinshanCount;
  s.round = {
    dice: [3, 4],
    live,
    dead: {
      indicators: dead.slice(0, 5),
      uraIndicators: dead.slice(5, 10),
      rinshan: dead.slice(10, 10 + rc),
    },
    revealedIndicators: 1,
    pendingKanDora: 0,
    kans: [],
    players,
    interrupted: false,
    rinshanDraw: false,
    suukaikanPending: false,
  };
  s.roundSeq = 1;
  s.pending = { kind: 'turn', seat: dealer, afterCall: false };
  return s;
}
