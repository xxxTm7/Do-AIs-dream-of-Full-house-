import { asKind, tileId, type TileId, type TileKind } from '../../engine/tile';
import { buildTileSet } from '../../engine/wall';

/**
 * タイトル画面で流す役満と、ロード画面でめくれる役満の牌姿をランダムに作る。
 * 返すのは門前の 14 枚で、最後の 1 枚が和了牌。役満になることは yakuman-hands.test.ts で点数計算に通して確かめる。
 */
export interface YakumanHand {
  /** 和了牌を除く 13 枚（種類順） */
  hand: TileId[];
  winning: TileId;
  tsumo: boolean;
}

type Rand = () => number;
const pick = <T>(xs: readonly T[], r: Rand): T => xs[Math.floor(r() * xs.length)]!;
const shuffle = <T>(xs: readonly T[], r: Rand): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
};
const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

const WINDS = [27, 28, 29, 30];
const DRAGONS = [31, 32, 33];
const HONORS = [...WINDS, ...DRAGONS];
const TERMINALS = [0, 8, 9, 17, 18, 26];
const YAOCHU = [...TERMINALS, ...HONORS];
/** 字牌を除く 3 種類の数牌の始まり（萬子・筒子・索子） */
const SUIT_BASE = [0, 9, 18];

/** 面子・雀頭の種類の並び（刻子は 3、雀頭は 2 回並べる）と和了牌の種類 */
interface Shape {
  kinds: number[];
  winning: number;
  tsumo: boolean;
}

const triplets = (ks: number[]) => ks.flatMap((k) => [k, k, k]);

/** 刻子 4 つと雀頭。ロンで刻子の牌を和了牌にして、四暗刻が付かないようにする */
function setsAndPair(sets: number[], pair: number, r: Rand): Shape {
  return { kinds: [...triplets(sets), pair, pair], winning: pick(sets, r), tsumo: false };
}

/** 字牌以外から、使い切っていない種類を 1 つ選ぶ */
const otherKind = (exclude: number[], r: Rand) =>
  pick(
    range(0, 33).filter((k) => !exclude.includes(k)),
    r,
  );

const GENERATORS: Record<string, (r: Rand) => Shape> = {
  kokushi: (r) => {
    const extra = pick(YAOCHU, r);
    return { kinds: [...YAOCHU, extra], winning: pick(YAOCHU, r), tsumo: false };
  },
  suuankou: (r) => {
    const ks = shuffle(range(0, 33), r).slice(0, 5);
    // ツモで刻子の牌を引いて完成（単騎にしない）
    return { kinds: [...triplets(ks.slice(0, 4)), ks[4]!, ks[4]!], winning: ks[0]!, tsumo: true };
  },
  daisangen: (r) => {
    const set = otherKind(DRAGONS, r);
    const pair = otherKind([...DRAGONS, set], r);
    return setsAndPair([...DRAGONS, set], pair, r);
  },
  tsuuiisou: (r) => {
    // 字牌だけ。大三元・四喜和が重ならない組み合わせを選ぶ
    for (;;) {
      const ks = shuffle(HONORS, r).slice(0, 5);
      const sets = ks.slice(0, 4);
      const dragonSets = sets.filter((k) => DRAGONS.includes(k)).length;
      const windKinds = ks.filter((k) => WINDS.includes(k)).length;
      if (dragonSets < 3 && windKinds < 4) return setsAndPair(sets, ks[4]!, r);
    }
  },
  ryuuiisou: (r) => {
    // 234 索の順子 1 つと、6 索・8 索・發の刻子、雀頭は 2〜4 索のどれか
    const s = (n: number) => 18 + n - 1;
    const pair = pick([s(2), s(3), s(4)], r);
    const sets = [s(6), s(8), 32];
    return { kinds: [s(2), s(3), s(4), ...triplets(sets), pair, pair], winning: pick(sets, r), tsumo: false };
  },
  chinroutou: (r) => {
    const ks = shuffle(TERMINALS, r).slice(0, 5);
    return setsAndPair(ks.slice(0, 4), ks[4]!, r);
  },
  chuuren: (r) => {
    const base = pick(SUIT_BASE, r);
    const core = [1, 1, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9].map((n) => base + n - 1);
    const extra = base + Math.floor(r() * 9);
    return { kinds: [...core, extra], winning: extra, tsumo: false };
  },
  shousuushii: (r) => {
    const ws = shuffle(WINDS, r);
    const set = otherKind([...WINDS, ...DRAGONS], r);
    return setsAndPair([ws[0]!, ws[1]!, ws[2]!, set], ws[3]!, r);
  },
  daisuushii: (r) => {
    const pair = otherKind(HONORS, r);
    return setsAndPair(WINDS, pair, r);
  },
};

export const YAKUMAN_KINDS = Object.keys(GENERATORS);

/** 種類の並びを牌 ID にする（同じ種類は 0〜3 枚目を順に使う） */
function toHand(shape: Shape): YakumanHand {
  const used = new Map<number, number>();
  const take = (k: number): TileId => {
    const n = used.get(k) ?? 0;
    if (n >= 4) throw new Error(`同じ牌が 5 枚以上: ${k}`);
    used.set(k, n + 1);
    return tileId(asKind(k) as TileKind, n);
  };
  const kinds = [...shape.kinds];
  const wi = kinds.lastIndexOf(shape.winning);
  if (wi < 0) throw new Error('和了牌が手牌にない');
  kinds.splice(wi, 1);
  const hand = kinds.sort((a, b) => a - b).map(take);
  return { hand, winning: take(shape.winning), tsumo: shape.tsumo };
}

export function randomYakumanHand(kind: string, r: Rand = Math.random): YakumanHand {
  const gen = GENERATORS[kind];
  if (!gen) throw new Error(`未知の役満: ${kind}`);
  return toHand(gen(r));
}

/** 役満を 1 手。三麻では、使わない牌（二萬〜八萬）の入らない手が出るまで作り直す */
export function yakumanFor(players: 3 | 4, r: Rand = Math.random): YakumanHand {
  const used = new Set(buildTileSet({ players }));
  for (;;) {
    const h = randomYakumanHand(pick(YAKUMAN_KINDS, r), r);
    if ([...h.hand, h.winning].every((t) => used.has(t))) return h;
  }
}

/** 流す順番。役満の種類を毎回ランダムな順に並べる（同じ種類が続かない） */
export function yakumanSequence(count: number, r: Rand = Math.random): YakumanHand[] {
  const out: YakumanHand[] = [];
  let order: string[] = [];
  let last = '';
  while (out.length < count) {
    if (order.length === 0) {
      order = shuffle(YAKUMAN_KINDS, r);
      if (order[0] === last) order.push(order.shift()!);
    }
    last = order.shift()!;
    out.push(randomYakumanHand(last, r));
  }
  return out;
}
