import type { ClaimAction, PlayerAction, SystemAction, TurnAction } from './actions';
import {
  allHandTiles,
  isFirstTurn,
  isMenzen,
  isTenpai,
  ronScore,
  tsumoScore,
  waitsOf,
  yaochuKindCount,
} from './analysis';
import { nextSeat, type ClaimSource, type GameState, type PlayerRoundState, type Seat } from './state';
import { isRed, kindOf, type TileId, type TileKind } from './tile';

const NORTH = 30;

/** 指定した席が今とれる行動の一覧。何もできなければ空 */
export function legalActions(state: GameState, seat: Seat): PlayerAction[] {
  const pending = state.pending;
  switch (pending.kind) {
    case 'turn':
      return pending.seat === seat ? turnActions(state, seat, pending.afterCall) : [];
    case 'claim':
      if (!pending.responders.includes(seat) || pending.responses.some((r) => r.seat === seat)) return [];
      return claimOptions(state, seat, pending.tile, pending.from, pending.source);
    case 'yame':
      return pending.seat === seat ? [{ type: 'yame' }, { type: 'continue' }] : [];
    default:
      return [];
  }
}

export function legalSystemActions(state: GameState): SystemAction[] {
  if (state.pending.kind === 'startRound') return [{ type: 'startRound' }];
  if (state.pending.kind === 'roundEnd') return [{ type: 'nextRound' }];
  return [];
}

export function sameAction(a: PlayerAction | SystemAction, b: PlayerAction | SystemAction): boolean {
  return JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
}

function normalize(a: PlayerAction | SystemAction): unknown {
  if (a.type === 'discard') return { type: a.type, tile: a.tile, riichi: a.riichi === true };
  if (a.type === 'pon' || a.type === 'chi')
    return { type: a.type, tiles: [...a.tiles].sort((x, y) => x - y) };
  return a;
}

function turnActions(s: GameState, seat: Seat, afterCall: boolean): TurnAction[] {
  const r = s.round!;
  const p = r.players[seat]!;
  const all = allHandTiles(p);
  const out: TurnAction[] = [];

  if (afterCall) {
    for (const tile of p.hand) {
      if (!p.kuikae.includes(kindOf(tile))) out.push({ type: 'discard', tile });
    }
    return out;
  }

  if (tsumoScore(s, seat)) out.push({ type: 'tsumo' });
  if (
    s.rules.abortiveDraws.kyuushu &&
    p.riichi === null &&
    isFirstTurn(s, seat) &&
    yaochuKindCount(all) >= 9
  ) {
    out.push({ type: 'kyuushu' });
  }

  const canReplace = r.live.length > 0 && r.dead.rinshan.length > 0;
  // 北抜き
  if (s.rules.sanma?.kita && canReplace) {
    const norths = all.filter((t) => kindOf(t) === NORTH);
    if (norths.length > 0 && (p.riichi === null || (p.drawn !== null && kindOf(p.drawn) === NORTH))) {
      out.push({ type: 'kita' });
    }
  }
  // 暗槓・加槓
  if (canReplace && r.kans.length < 4) {
    for (const kind of ankanKinds(p)) out.push({ type: 'ankan', kind });
    if (p.riichi === null) {
      for (const m of p.melds) {
        if (m.type !== 'pon') continue;
        const k = kindOf(m.tiles[0]!);
        const t = all.find((x) => kindOf(x) === k);
        if (t !== undefined) out.push({ type: 'kakan', tile: t });
      }
    }
  }

  // 打牌（立直中はツモ切りのみ）
  if (p.riichi !== null) {
    if (p.drawn !== null) out.push({ type: 'discard', tile: p.drawn });
    return out;
  }
  const canRiichi =
    isMenzen(p) && s.scores[seat]! >= 1000 && r.live.length >= s.rules.players && p.drawn !== null;
  for (const tile of all) {
    out.push({ type: 'discard', tile });
    if (
      canRiichi &&
      isTenpai(
        all.filter((t) => t !== tile),
        p.melds.length,
      )
    ) {
      out.push({ type: 'discard', tile, riichi: true });
    }
  }
  return out;
}

function ankanKinds(p: PlayerRoundState): TileKind[] {
  const all = allHandTiles(p);
  const counts = new Map<number, number>();
  for (const t of all) counts.set(kindOf(t), (counts.get(kindOf(t)) ?? 0) + 1);
  const out: TileKind[] = [];
  for (const [k, n] of counts) {
    if (n < 4) continue;
    if (p.riichi !== null) {
      // 立直中は、ツモ牌で4枚目がそろい、待ちが変わらない場合のみ
      if (p.drawn === null || kindOf(p.drawn) !== k) continue;
      const before = waitsOf(p.hand, p.melds.length);
      const after = waitsOf(
        p.hand.filter((t) => kindOf(t) !== k),
        p.melds.length + 1,
      );
      if (before.length === 0 || before.join() !== after.join()) continue;
    }
    out.push(k as TileKind);
  }
  return out;
}

/** 他家の打牌・加槓・暗槓・北抜きに対する行動。選択肢がなければ空（pass も含めない） */
export function claimOptions(
  s: GameState,
  seat: Seat,
  tile: TileId,
  from: Seat,
  source: ClaimSource,
): ClaimAction[] {
  const r = s.round!;
  const p = r.players[seat]!;
  const out: ClaimAction[] = [];
  if (seat === from) return [];
  if (ronScore(s, seat, tile, source)) out.push({ type: 'ron' });

  if (source === 'discard' && r.live.length > 0 && p.riichi === null) {
    const k = kindOf(tile);
    const same = p.hand.filter((t) => kindOf(t) === k);
    if (same.length >= 2) {
      for (const pair of distinctPairs(same, s)) {
        if (hasDiscardAfterCall(s, p, pair, tile, 'pon')) out.push({ type: 'pon', tiles: pair });
      }
    }
    if (same.length >= 3 && r.kans.length < 4 && r.dead.rinshan.length > 0) out.push({ type: 'minkan' });
    if (s.rules.players === 4 && seat === nextSeat(from, 4) && k < 27) {
      const n = k % 9;
      const patterns: [number, number][] = [];
      if (n >= 2) patterns.push([k - 2, k - 1]);
      if (n >= 1 && n <= 7) patterns.push([k - 1, k + 1]);
      if (n <= 6) patterns.push([k + 1, k + 2]);
      for (const [a, b] of patterns) {
        const as = p.hand.filter((t) => kindOf(t) === a);
        const bs = p.hand.filter((t) => kindOf(t) === b);
        for (const ta of distinctByRed(as, s)) {
          for (const tb of distinctByRed(bs, s)) {
            const pair: [TileId, TileId] = [ta, tb];
            if (hasDiscardAfterCall(s, p, pair, tile, 'chi')) out.push({ type: 'chi', tiles: pair });
          }
        }
      }
    }
  }
  if (out.length === 0) return [];
  out.push({ type: 'pass' });
  return out;
}

/** 赤とそれ以外で区別した、同種の牌の代表 */
function distinctByRed(tiles: TileId[], s: GameState): TileId[] {
  const out: TileId[] = [];
  const seen = new Set<boolean>();
  for (const t of tiles) {
    const red = isRed(t, s.rules.redFives);
    if (!seen.has(red)) {
      seen.add(red);
      out.push(t);
    }
  }
  return out;
}

function distinctPairs(tiles: TileId[], s: GameState): [TileId, TileId][] {
  const out: [TileId, TileId][] = [];
  const seen = new Set<number>();
  for (let i = 0; i < tiles.length; i++) {
    for (let j = i + 1; j < tiles.length; j++) {
      const reds = Number(isRed(tiles[i]!, s.rules.redFives)) + Number(isRed(tiles[j]!, s.rules.redFives));
      if (seen.has(reds)) continue;
      seen.add(reds);
      out.push([tiles[i]!, tiles[j]!]);
    }
  }
  return out;
}

/** 食い替えなしのとき、鳴いた後に捨てられる牌の種類が残るか */
function hasDiscardAfterCall(
  s: GameState,
  p: PlayerRoundState,
  used: [TileId, TileId],
  called: TileId,
  type: 'pon' | 'chi',
): boolean {
  const rest = p.hand.filter((t) => !used.includes(t));
  const forbidden = kuikaeKinds(s, type, used, called);
  return rest.some((t) => !forbidden.includes(kindOf(t)));
}

/** 鳴いた直後に捨てられない牌の種類 */
export function kuikaeKinds(
  s: GameState,
  type: 'pon' | 'chi',
  used: readonly TileId[],
  called: TileId,
): TileKind[] {
  if (s.rules.kuikae) return [];
  const k = kindOf(called);
  const out: TileKind[] = [k];
  if (type === 'chi') {
    const kinds = [...used.map(kindOf), k].sort((a, b) => a - b);
    const lo = kinds[0]!;
    const hi = kinds[2]!;
    // 両端で鳴いたときは反対側の筋も禁止
    if (k === lo && hi % 9 < 8) out.push((hi + 1) as TileKind);
    if (k === hi && lo % 9 > 0) out.push((lo - 1) as TileKind);
  }
  return out;
}
