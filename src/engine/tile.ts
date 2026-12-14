/**
 * 牌の表現。
 * - TileId: 物理牌ごとの番号 0..135。kind = id >> 2, copy = id & 3
 * - TileKind: 牌の種類 0..33（0-8 萬, 9-17 筒, 18-26 索, 27-33 東南西北白發中）
 * 赤ドラは「その種類の copy が赤枚数未満」の牌（5萬なら copy 0 から）。
 */
export type TileId = number & { readonly __brand: 'TileId' };
export type TileKind = number & { readonly __brand: 'TileKind' };

export const NUM_KINDS = 34;
export const NUM_TILES = 136;

export type Suit = 'm' | 'p' | 's' | 'z';
const SUITS: readonly Suit[] = ['m', 'p', 's', 'z'];

export const kindOf = (id: TileId): TileKind => (id >> 2) as TileKind;
export const copyOf = (id: TileId): number => id & 3;
export const tileId = (kind: TileKind, copy: number): TileId => (kind * 4 + copy) as TileId;
export const asKind = (n: number): TileKind => n as TileKind;

export const suitOf = (k: TileKind): Suit => SUITS[Math.floor(k / 9)] as Suit;
/** 数牌は 1..9、字牌は 1..7（東南西北白發中） */
export const numberOf = (k: TileKind): number => (k < 27 ? (k % 9) + 1 : k - 26);
export const isHonor = (k: TileKind): boolean => k >= 27;
export const isTerminal = (k: TileKind): boolean => k < 27 && (k % 9 === 0 || k % 9 === 8);
export const isYaochu = (k: TileKind): boolean => isHonor(k) || isTerminal(k);

export const YAOCHU_KINDS: readonly TileKind[] = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33].map(
  asKind,
);

/** 5萬・5筒・5索の種類番号 */
export const FIVE_KINDS = { m: asKind(4), p: asKind(13), s: asKind(22) } as const;

export interface RedFiveCounts {
  m: number;
  p: number;
  s: number;
}

export function isRed(id: TileId, red: RedFiveCounts): boolean {
  const k = kindOf(id);
  const c = copyOf(id);
  if (k === FIVE_KINDS.m) return c < red.m;
  if (k === FIVE_KINDS.p) return c < red.p;
  if (k === FIVE_KINDS.s) return c < red.s;
  return false;
}

/** 種類ごとの枚数（長さ34） */
export function toCounts(tiles: readonly (TileId | TileKind)[], asIds = true): number[] {
  const counts = new Array<number>(NUM_KINDS).fill(0);
  for (const t of tiles) {
    const k = asIds ? t >> 2 : t;
    counts[k] = (counts[k] ?? 0) + 1;
  }
  return counts;
}

export const countsOfIds = (ids: readonly TileId[]): number[] => toCounts(ids, true);
export const countsOfKinds = (kinds: readonly TileKind[]): number[] => toCounts(kinds, false);

const NOTATION = /^(?:[0-9]+[mps]|[1-7]+z)+$/;

/**
 * "123m456p789s11z" 形式を種類の配列にする。0 は赤5として 5 と同じ種類になる。
 * テストやデバッグ用。
 */
export function parseKinds(s: string): TileKind[] {
  if (!NOTATION.test(s)) throw new Error(`牌の表記が不正: ${s}`);
  const out: TileKind[] = [];
  for (const group of s.match(/[0-9]+[mpsz]/g) ?? []) {
    const suit = group.at(-1) as Suit;
    const base = SUITS.indexOf(suit) * 9;
    for (const ch of group.slice(0, -1)) {
      const n = ch === '0' ? 5 : Number(ch);
      out.push(asKind(base + n - 1));
    }
  }
  return out;
}

/**
 * 表記を TileId の配列にする。各種類で未使用の copy を小さい順に割り当てる。
 * '0' は赤（copy 0）、通常の 5 は copy 1 から割り当てて赤と区別する。
 */
export function parseTiles(s: string): TileId[] {
  if (!NOTATION.test(s)) throw new Error(`牌の表記が不正: ${s}`);
  const used = new Array<number>(NUM_KINDS).fill(0);
  const fives = new Set<number>([FIVE_KINDS.m, FIVE_KINDS.p, FIVE_KINDS.s]);
  const out: TileId[] = [];
  for (const group of s.match(/[0-9]+[mpsz]/g) ?? []) {
    const suit = group.at(-1) as Suit;
    const base = SUITS.indexOf(suit) * 9;
    for (const ch of group.slice(0, -1)) {
      const red = ch === '0';
      const k = asKind(base + (red ? 5 : Number(ch)) - 1);
      let copy: number;
      if (red) {
        copy = 0;
      } else {
        copy = used[k] ?? 0;
        if (fives.has(k) && copy === 0) copy = 1;
      }
      if (copy > 3 || out.includes(tileId(k, copy))) throw new Error(`同じ牌が5枚以上: ${s}`);
      used[k] = Math.max(used[k] ?? 0, copy + 1);
      out.push(tileId(k, copy));
    }
  }
  return out;
}

/** 種類の配列を "123m456p" 形式に整形する（ソート済みで出力） */
export function formatKinds(kinds: readonly TileKind[]): string {
  const sorted = [...kinds].sort((a, b) => a - b);
  let out = '';
  for (const suit of SUITS) {
    const nums = sorted.filter((k) => suitOf(k) === suit).map(numberOf);
    if (nums.length > 0) out += nums.join('') + suit;
  }
  return out;
}

export const formatTiles = (ids: readonly TileId[]): string => formatKinds(ids.map(kindOf));
