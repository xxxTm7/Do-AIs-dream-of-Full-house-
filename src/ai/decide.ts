import type { PlayerAction } from '../engine/actions';
import { shantenKokushi } from '../engine/hand/shanten';
import { seatWindOf, type Seat } from '../engine/state';
import { countsOfIds, isHonor, isRed, isTerminal, kindOf, type TileId, type TileKind } from '../engine/tile';
import type { PlayerView } from '../engine/view';
import { Budget, ukeire } from './efficiency';
import type { AiDecision, AiRequest } from './types';
import { doraValue, myTiles, unseenCounts } from './visible';

const NORTH = 30;
const DRAGONS = [31, 32, 33];

/**
 * AI の判断。受け取るのは PlayerView と合法手だけで、他家の手牌と山は参照できない。
 * 同じ入力（seed を含む）には常に同じ行動を返す。
 */
export function decide(req: AiRequest): AiDecision {
  const budget = new Budget(req.budget);
  const action = decideInner(req, budget);
  return { action, cutoff: budget.exhausted };
}

function decideInner(req: AiRequest, budget: Budget): PlayerAction {
  const { legal, view } = req;
  const has = (type: PlayerAction['type']) => legal.find((a) => a.type === type);

  const win = has('tsumo') ?? has('ron');
  if (win) return win;
  if (has('yame')) return { type: 'yame' };
  if (legal.length === 0) throw new Error('合法手がない');

  if (view.pending.kind === 'claim') return decideClaim(req, budget);

  const kyuushu = has('kyuushu');
  if (kyuushu) {
    // 国士まで遠ければ流す
    if (shantenKokushi(countsOfIds(myTiles(view))) > 3) return kyuushu;
  }
  const kita = has('kita');
  if (kita) return kita;
  return decideDiscard(req, budget);
}

/** ロン以外の応答。役牌のポンだけをする */
function decideClaim(req: AiRequest, budget: Budget): PlayerAction {
  const { view, legal } = req;
  const pass: PlayerAction = { type: 'pass' };
  const r = view.round!;
  const me = r.players[view.seat]!;
  if (me.riichi) return pass;
  const pon = legal.find((a) => a.type === 'pon');
  if (!pon || view.pending.kind !== 'claim') return pass;
  const kind = kindOf(view.pending.tile);
  if (!yakuhaiKinds(view).includes(kind)) return pass;

  const tiles = myTiles(view);
  const counts = countsOfIds(tiles);
  const before = budget.shanten(counts, me.melds.length);
  // ポンした後、1枚切った形のシャンテン数
  counts[kind]! -= 2;
  let after = Infinity;
  for (let k = 0; k < counts.length; k++) {
    if (counts[k]! === 0) continue;
    counts[k]!--;
    after = Math.min(after, budget.shanten(counts, me.melds.length + 1));
    counts[k]!++;
  }
  return after <= before ? pon : pass;
}

interface Candidate {
  action: PlayerAction & { type: 'discard' };
  shanten: number;
  ukeire: number;
  keep: number;
}

function decideDiscard(req: AiRequest, budget: Budget): PlayerAction {
  const { view, legal } = req;
  const r = view.round!;
  const me = r.players[view.seat]!;
  const discards = legal.filter((a): a is PlayerAction & { type: 'discard' } => a.type === 'discard');

  // 立直中（ツモ切りだけ）や、選択肢が1つなら考えない
  if (me.riichi) {
    const ankan = legal.find((a) => a.type === 'ankan');
    if (ankan) return ankan;
  }
  const plain = discards.filter((a) => !a.riichi);
  if (plain.length === 1 && !discards.some((a) => a.riichi)) return plain[0]!;
  if (plain.length === 0 && discards.length === 0) return legal[0]!;

  const tiles = myTiles(view);
  const counts = countsOfIds(tiles);
  const unseen = unseenCounts(view);
  const dora = doraValue(view);
  const yakuhai = yakuhaiKinds(view);
  const meldCount = me.melds.length;

  const byKind = new Map<number, PlayerAction & { type: 'discard' }>();
  for (const a of plain) {
    const k = kindOf(a.tile);
    const cur = byKind.get(k);
    if (!cur || preferDiscard(a.tile, cur.tile, view)) byKind.set(k, a);
  }

  const cands: Candidate[] = [];
  for (const [k, action] of byKind) {
    counts[k]!--;
    const base = budget.shanten(counts, meldCount);
    cands.push({ action, shanten: base, ukeire: 0, keep: keepValue(asKindNum(k), dora, yakuhai, counts) });
    counts[k]!++;
  }
  const minShanten = Math.min(...cands.map((c) => c.shanten));
  for (const c of cands) {
    if (c.shanten !== minShanten || budget.exhausted) continue;
    const k = kindOf(c.action.tile);
    counts[k]!--;
    c.ukeire = ukeire(counts, meldCount, unseen, budget, c.shanten).count;
    counts[k]!++;
  }
  cands.sort(
    (a, b) =>
      a.shanten - b.shanten || b.ukeire - a.ukeire || a.keep - b.keep || a.action.tile - b.action.tile,
  );
  const best = cands[0]!;

  // テンパイで立直できるなら立直する（待ちが残っていない場合を除く）
  if (best.shanten === 0 && best.ukeire > 0) {
    const riichi = discards.find((a) => a.riichi && a.tile === best.action.tile);
    if (riichi) return riichi;
  }
  return best.action;
}

const asKindNum = (k: number): TileKind => k as TileKind;

/** 同じ種類の牌のうち、どれを切るか。赤は残し、ツモ切りを優先する */
function preferDiscard(a: TileId, b: TileId, view: PlayerView): boolean {
  const red = view.rules.redFives;
  const ra = isRed(a, red);
  const rb = isRed(b, red);
  if (ra !== rb) return !ra;
  const drawn = view.round!.myDrawn;
  if (a === drawn) return true;
  if (b === drawn) return false;
  return a > b;
}

/** 手に残す価値（小さいほど先に切る） */
function keepValue(
  k: TileKind,
  dora: readonly number[],
  yakuhai: readonly TileKind[],
  counts: readonly number[],
): number {
  let v = dora[k]! * 4;
  if (isHonor(k)) {
    v += yakuhai.includes(k) ? 1 : 0;
    v += counts[k]! >= 1 ? 1 : 0;
  } else if (isTerminal(k)) {
    v += 1;
  } else {
    const n = k % 9;
    v += n >= 2 && n <= 6 ? 3 : 2;
  }
  return v;
}

/** この席にとっての役牌（三元牌・場風・自風） */
export function yakuhaiKinds(view: PlayerView): TileKind[] {
  const t = view.table;
  const seatWind = seatWindOf(view.seat as Seat, t.dealer, view.rules.players);
  const out = new Set<number>([...DRAGONS, 27 + t.roundWind, 27 + seatWind]);
  // 三麻で北抜きありなら北は手に残らない
  if (view.rules.sanma?.kita) out.delete(NORTH);
  return [...out].map(asKindNum);
}
