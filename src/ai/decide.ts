import type { PlayerAction } from '../engine/actions';
import { shantenKokushi } from '../engine/hand/shanten';
import { createRng, type Rng } from '../engine/rng';
import { seatWindOf, type Seat } from '../engine/state';
import {
  countsOfIds,
  isHonor,
  isRed,
  isTerminal,
  isYaochu,
  kindOf,
  type TileId,
  type TileKind,
} from '../engine/tile';
import type { PlayerView } from '../engine/view';
import { dangerMap, threats } from './danger';
import { Budget, ukeire } from './efficiency';
import type { AiDecision, AiLevel, AiRequest } from './types';
import { doraValue, myTiles, unseenCounts } from './visible';

const NORTH = 30;
const DRAGONS = [31, 32, 33];

/** 難易度ごとの打ち方 */
interface Style {
  /** 受け入れ枚数を比べるか（入門は数えない） */
  ukeire: boolean;
  /** 最善でない打牌をする確率（入門のみ） */
  mistake: number;
  /** 立直などへの守備: なし・シャンテン数で判断・手の価値も見て判断 */
  defense: 'none' | 'basic' | 'value';
  /** 危険度の見積もり: 現物だけ・筋や壁も使う */
  dangerModel: 'genbutsu' | 'full';
  /** 1シャンテンで、テンパイ後の待ちの広さまで読む */
  lookahead: boolean;
  /** 喰いタンの鳴き */
  tanyaoCalls: boolean;
  /** 役牌をポンする確率 */
  yakuhaiPon: number;
  /** 順位を意識した押し引き（トップ目は守り、ラス目は押す） */
  placement: boolean;
  /** 流局間際に鳴いて形式テンパイを取りにいく */
  keishiki: boolean;
  /** 打牌の比較で、ドラ・赤・役牌の対子を失う損を受け入れ枚数に掛ける割合 */
  valueWeight: number;
}

const STYLES: Record<AiLevel, Style> = {
  intro: {
    ukeire: false,
    mistake: 0.3,
    defense: 'none',
    dangerModel: 'genbutsu',
    lookahead: false,
    tanyaoCalls: false,
    yakuhaiPon: 0.5,
    placement: false,
    keishiki: false,
    valueWeight: 0,
  },
  beginner: {
    ukeire: true,
    mistake: 0,
    defense: 'none',
    dangerModel: 'genbutsu',
    lookahead: false,
    tanyaoCalls: false,
    yakuhaiPon: 1,
    placement: false,
    keishiki: false,
    valueWeight: 0,
  },
  intermediate: {
    ukeire: true,
    mistake: 0,
    defense: 'basic',
    dangerModel: 'genbutsu',
    lookahead: false,
    tanyaoCalls: false,
    yakuhaiPon: 1,
    placement: false,
    keishiki: false,
    valueWeight: 0,
  },
  advanced: {
    ukeire: true,
    mistake: 0,
    defense: 'value',
    dangerModel: 'full',
    lookahead: true,
    tanyaoCalls: false,
    yakuhaiPon: 1,
    placement: true,
    keishiki: true,
    valueWeight: 0.2,
  },
};

interface Ctx {
  req: AiRequest;
  view: PlayerView;
  style: Style;
  budget: Budget;
  rng: Rng;
}

/**
 * AI の判断。受け取るのは PlayerView と合法手だけで、他家の手牌と山は参照できない。
 * 同じ入力（seed を含む）には常に同じ行動を返す。
 */
export function decide(req: AiRequest): AiDecision {
  const budget = new Budget(req.budget);
  const ctx: Ctx = { req, view: req.view, style: STYLES[req.level], budget, rng: createRng(req.seed) };
  const action = decideInner(ctx);
  return { action, cutoff: budget.exhausted };
}

function decideInner(c: Ctx): PlayerAction {
  const { legal, view } = c.req;
  const has = (type: PlayerAction['type']) => legal.find((a) => a.type === type);

  const win = has('tsumo') ?? has('ron');
  if (win) return win;
  if (has('yame')) return { type: 'yame' };
  if (legal.length === 0) throw new Error('合法手がない');

  if (view.pending.kind === 'claim') return decideClaim(c);

  const kyuushu = has('kyuushu');
  // 国士まで遠ければ流す
  if (kyuushu && shantenKokushi(countsOfIds(myTiles(view))) > 3) return kyuushu;
  const kita = has('kita');
  if (kita) return kita;
  return decideDiscard(c);
}

/** ロン以外の応答。役牌のポン、上級は喰いタンの鳴きもする */
function decideClaim(c: Ctx): PlayerAction {
  const { view, legal } = c.req;
  const pass: PlayerAction = { type: 'pass' };
  const r = view.round!;
  const me = r.players[view.seat]!;
  if (me.riichi || view.pending.kind !== 'claim') return pass;
  const calls = legal.filter(
    (a): a is PlayerAction & { type: 'pon' | 'chi' } => a.type === 'pon' || a.type === 'chi',
  );
  if (calls.length === 0) return pass;

  const tile = view.pending.tile;
  const kind = kindOf(tile);
  const tiles = myTiles(view);
  const counts = countsOfIds(tiles);
  const meldCount = me.melds.length;
  const before = c.budget.shanten(counts, meldCount);
  // 守備が必要な局面では、遠い手で鳴かない
  if (c.style.defense !== 'none' && threats(view).some((t) => t.weight >= 1) && before >= 2) return pass;

  const afterCall = (a: PlayerAction & { type: 'pon' | 'chi' }): number => {
    for (const t of a.tiles) counts[kindOf(t)]!--;
    let best = Infinity;
    for (let k = 0; k < counts.length; k++) {
      if (counts[k]! === 0) continue;
      counts[k]!--;
      best = Math.min(best, c.budget.shanten(counts, meldCount + 1));
      counts[k]!++;
    }
    for (const t of a.tiles) counts[kindOf(t)]!++;
    return best;
  };

  // 役牌のポン
  const pon = calls.find((a) => a.type === 'pon');
  if (pon && yakuhaiKinds(view).includes(kind) && c.rng.nextU32() / 2 ** 32 < c.style.yakuhaiPon) {
    if (afterCall(pon) <= before) return pon;
  }
  // 喰いタン: 么九牌がほとんどなく、鳴くとシャンテン数が進む
  if (c.style.tanyaoCalls && view.rules.kuitan && !isYaochu(kind)) {
    const yaochuLeft = tiles.filter((t) => isYaochu(kindOf(t))).length;
    const alreadyOpenOk = me.melds.every((m) => m.tiles.every((t) => !isYaochu(kindOf(t))));
    if (yaochuLeft <= 1 && alreadyOpenOk && before <= 3) {
      let best: { a: PlayerAction; s: number } | null = null;
      for (const a of calls) {
        if (a.tiles.some((t) => isYaochu(kindOf(t)))) continue;
        const s = afterCall(a);
        if (s < before && (!best || s < best.s)) best = { a, s };
      }
      if (best) return best.a;
    }
  }
  // 流局間際: 鳴いてテンパイになるなら形式テンパイを取る
  if (
    c.style.keishiki &&
    view.rules.keishikiTenpai &&
    r.wallRemaining <= view.rules.players * 2 &&
    before === 1
  ) {
    if (!threats(view).some((t) => t.weight >= 1)) {
      for (const a of calls) if (afterCall(a) === 0) return a;
    }
  }
  return pass;
}

interface Candidate {
  action: PlayerAction & { type: 'discard' };
  kind: number;
  shanten: number;
  ukeire: number;
  /** 1シャンテン時の、テンパイ後の待ちの広さの見込み */
  quality: number;
  keep: number;
  danger: number;
  /** 切ると失う価値（ドラ・赤・役牌の対子） */
  loss: number;
}

function decideDiscard(c: Ctx): PlayerAction {
  const { view, legal } = c.req;
  const r = view.round!;
  const me = r.players[view.seat]!;
  const discards = legal.filter((a): a is PlayerAction & { type: 'discard' } => a.type === 'discard');

  if (me.riichi) {
    const ankan = legal.find((a) => a.type === 'ankan');
    if (ankan) return ankan;
  }
  const plain = discards.filter((a) => !a.riichi);
  if (plain.length === 1 && !discards.some((a) => a.riichi)) return plain[0]!;
  if (plain.length === 0) return legal[0]!;

  const counts = countsOfIds(myTiles(view));
  const unseen = unseenCounts(view);
  const dora = doraValue(view);
  const yakuhai = yakuhaiKinds(view);
  const danger = c.style.defense === 'none' ? null : dangerMap(view, unseen, c.style.dangerModel);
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
    cands.push({
      action,
      kind: k,
      shanten: c.budget.shanten(counts, meldCount),
      ukeire: 0,
      quality: 0,
      keep: keepValue(k as TileKind, dora, yakuhai, counts),
      danger: danger?.[k] ?? 0,
      loss:
        dora[k]! +
        (isRed(action.tile, view.rules.redFives) ? 1 : 0) +
        (yakuhai.includes(k as TileKind) && counts[k]! === 1 ? 1 : 0),
    });
    counts[k]!++;
  }
  const minShanten = Math.min(...cands.map((x) => x.shanten));
  if (c.style.ukeire) {
    for (const x of cands) {
      if (x.shanten > minShanten + 1 || c.budget.exhausted) continue;
      counts[x.kind]!--;
      x.ukeire = ukeire(counts, meldCount, unseen, c.budget, x.shanten).count;
      counts[x.kind]!++;
    }
  }
  const w = c.style.valueWeight;
  const eff = (x: Candidate) => (x.ukeire + x.quality) * Math.max(0.2, 1 - w * x.loss);
  const effOrder = (a: Candidate, b: Candidate) =>
    a.shanten - b.shanten || eff(b) - eff(a) || a.keep - b.keep || a.action.tile - b.action.tile;

  if (c.style.lookahead && minShanten === 1) {
    const top = cands
      .filter((x) => x.shanten === 1)
      .sort(effOrder)
      .slice(0, 4);
    for (const x of top) x.quality = tenpaiQuality(counts, x.kind, meldCount, unseen, c.budget);
  }
  cands.sort(effOrder);

  let best = cands[0]!;
  if (c.style.mistake > 0 && c.rng.nextU32() / 2 ** 32 < c.style.mistake) {
    const near = cands.filter((x) => x.shanten === minShanten);
    best = near[c.rng.nextInt(near.length)]!;
  }

  if (danger && threats(view).length > 0) best = defend(c, cands, best, dora, counts);

  // テンパイで立直できるなら立直する（待ちが残っていない場合を除く）
  if (best.shanten === 0 && (best.ukeire > 0 || !c.style.ukeire)) {
    const riichi = discards.find((a) => a.riichi && a.tile === best.action.tile);
    if (riichi) return riichi;
  }
  return best.action;
}

/** 押し引き。降りるときは危険度の低い牌、押すときは効率の良い牌のうち危険度の低いもの */
function defend(
  c: Ctx,
  cands: Candidate[],
  best: Candidate,
  dora: readonly number[],
  counts: number[],
): Candidate {
  const strong = threats(c.view).some((t) => t.weight >= 1);
  const safest = [...cands].sort(
    (a, b) => a.danger - b.danger || a.shanten - b.shanten || b.ukeire - a.ukeire,
  )[0]!;
  const minShanten = best.shanten;
  if (c.style.defense === 'basic') {
    if (!strong) return best;
    if (minShanten >= 2) return safest;
    if (minShanten === 1 && best.danger > 3) {
      const ok = cands.filter((x) => x.shanten <= 1 && x.danger <= 3).sort((a, b) => b.ukeire - a.ukeire)[0];
      return ok ?? safest;
    }
    return best;
  }
  // value: 順位と手の価値で押し引きの基準を変える
  const mood = c.style.placement ? placementMood(c.view) : 0; // +1 守り、-1 攻め
  const value = handValue(c.view, counts, dora) - mood;
  if (!strong) {
    if (minShanten >= 2 && best.danger > 4 && mood > 0) return safest;
    return best;
  }
  if (minShanten >= 2) return safest;
  if (minShanten === 1) {
    if (value >= 3 && best.danger <= 6) return best;
    const limit = mood > 0 ? 1 : 3;
    if (best.danger <= limit) return best;
    const ok = cands
      .filter((x) => x.shanten <= 1 && x.danger <= limit)
      .sort((a, b) => b.ukeire - a.ukeire)[0];
    return ok ?? safest;
  }
  // テンパイ: 待ちの広さを大きく損なわない範囲で安全な牌を選ぶ。トップ目で安い手なら降りる
  const tenpai = cands.filter((x) => x.shanten === 0 && x.ukeire >= best.ukeire * 0.6);
  const pick = tenpai.sort((a, b) => a.danger - b.danger || b.ukeire - a.ukeire)[0] ?? best;
  if (mood > 0 && value < 2 && pick.danger > 4) return safest;
  if (pick.danger > 8 && value < 2 && pick.ukeire <= 2) return safest;
  return pick;
}

/**
 * 順位による気分。オーラス（またはそれに近い局）でトップ目なら +1（守る）、
 * ラス目なら -1（押す）。それ以外は 0。
 */
function placementMood(view: PlayerView): number {
  const n = view.rules.players;
  const t = view.table;
  const lastWind = view.rules.length === 'tonpuu' ? 0 : 1;
  const late =
    view.extension || (t.roundWind === lastWind && t.roundNumber >= n - 2) || t.roundWind > lastWind;
  const scores = view.scores;
  const mine = scores[view.seat]!;
  const others = scores.filter((_, i) => i !== view.seat);
  const top = others.every((x) => mine > x);
  const last = others.every((x) => mine < x);
  if (top && (late || mine - Math.max(...others) >= 12000)) return 1;
  if (last && late) return -1;
  return 0;
}

/** 手の価値の目安（翻数のおおよそ） */
function handValue(view: PlayerView, counts: readonly number[], dora: readonly number[]): number {
  const r = view.round!;
  const me = r.players[view.seat]!;
  let v = 0;
  const all = [...r.myHand, ...(r.myDrawn === null ? [] : [r.myDrawn]), ...me.melds.flatMap((m) => m.tiles)];
  for (const t of all) {
    v += dora[kindOf(t)]!;
    if (isRed(t, view.rules.redFives)) v += 1;
  }
  v += me.kita.length * (dora[NORTH]! + 1);
  for (const k of yakuhaiKinds(view)) {
    const melded = me.melds.some((m) => kindOf(m.tiles[0]!) === k);
    if (melded || counts[k]! >= 3) v += 1;
  }
  if (me.melds.every((m) => m.type === 'ankan')) v += 1; // 立直できる
  return v;
}

/**
 * 1シャンテンの手で牌 kind を切ったあと、テンパイしたときの待ちの広さの見込み。
 * テンパイになるツモごとに、最も広い待ちの枚数をツモの枚数で重み付けして合計する。
 */
function tenpaiQuality(
  counts: number[],
  kind: number,
  meldCount: number,
  unseen: readonly number[],
  budget: Budget,
): number {
  counts[kind]!--;
  let total = 0;
  for (let k = 0; k < counts.length && !budget.exhausted; k++) {
    const u = unseen[k] ?? 0;
    if (u === 0 || counts[k]! >= 4) continue;
    counts[k]!++;
    if (budget.shanten(counts, meldCount) === 0) {
      let bestWait = 0;
      for (let d = 0; d < counts.length && !budget.exhausted; d++) {
        if (counts[d]! === 0) continue;
        counts[d]!--;
        if (budget.shanten(counts, meldCount) === 0) {
          bestWait = Math.max(bestWait, ukeire(counts, meldCount, unseen, budget, 0).count);
        }
        counts[d]!++;
      }
      total += u * bestWait;
    }
    counts[k]!--;
  }
  counts[kind]!++;
  // 受け入れ枚数と同じ桁になるよう縮める
  return total / 12;
}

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
  return [...out].map((k) => k as TileKind);
}
