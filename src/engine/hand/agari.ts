import { asKind, NUM_KINDS, YAOCHU_KINDS, type TileKind } from '../tile';

export type Mentsu = { type: 'shuntsu' | 'koutsu'; kind: TileKind };

/** 4面子1雀頭への分解（手牌の面子のみ。副露は含まない） */
export interface Decomposition {
  pair: TileKind;
  mentsu: Mentsu[];
}

const sum = (counts: readonly number[]): number => counts.reduce((a, b) => a + b, 0);

/** 手牌の枚数が meldCount に対して和了形の枚数（3n+2）か */
function hasAgariSize(counts: readonly number[], meldCount: number): boolean {
  return sum(counts) === 3 * (4 - meldCount) + 2;
}

/** 通常形の全分解。重複は返さない */
export function decompose(counts: readonly number[], meldCount = 0): Decomposition[] {
  if (!hasAgariSize(counts, meldCount)) return [];
  const c = [...counts];
  const results: Decomposition[] = [];
  const seen = new Set<string>();
  const need = 4 - meldCount;

  const extract = (start: number, acc: Mentsu[], pair: TileKind): void => {
    let i = start;
    while (i < NUM_KINDS && (c[i] ?? 0) === 0) i++;
    if (i >= NUM_KINDS) {
      if (acc.length === need) {
        const key = `${pair}|${acc.map((m) => `${m.type[0]}${m.kind}`).join(',')}`;
        if (!seen.has(key)) {
          seen.add(key);
          results.push({ pair, mentsu: [...acc] });
        }
      }
      return;
    }
    const ci = c[i] ?? 0;
    if (ci >= 3) {
      c[i] = ci - 3;
      acc.push({ type: 'koutsu', kind: asKind(i) });
      extract(i, acc, pair);
      acc.pop();
      c[i] = ci;
    }
    if (i < 27 && i % 9 <= 6 && (c[i + 1] ?? 0) > 0 && (c[i + 2] ?? 0) > 0) {
      c[i]!--;
      c[i + 1]!--;
      c[i + 2]!--;
      acc.push({ type: 'shuntsu', kind: asKind(i) });
      extract(i, acc, pair);
      acc.pop();
      c[i]!++;
      c[i + 1]!++;
      c[i + 2]!++;
    }
    // 先頭の牌が面子にならなければこの経路は失敗
  };

  for (let k = 0; k < NUM_KINDS; k++) {
    if ((c[k] ?? 0) >= 2) {
      c[k]! -= 2;
      extract(0, [], asKind(k));
      c[k]! += 2;
    }
  }
  return results;
}

/** 七対子（同じ牌4枚は2対子と数えない） */
export function isChiitoi(counts: readonly number[], meldCount = 0): boolean {
  if (meldCount !== 0 || sum(counts) !== 14) return false;
  let pairs = 0;
  for (const c of counts) {
    if (c === 2) pairs++;
    else if (c !== 0) return false;
  }
  return pairs === 7;
}

export function isKokushi(counts: readonly number[], meldCount = 0): boolean {
  if (meldCount !== 0 || sum(counts) !== 14) return false;
  let pair = false;
  for (const k of YAOCHU_KINDS) {
    const c = counts[k] ?? 0;
    if (c === 0) return false;
    if (c === 2) pair = true;
  }
  return pair;
}

/** 和了形か（役の有無は問わない） */
export function isAgari(counts: readonly number[], meldCount = 0): boolean {
  return (
    isChiitoi(counts, meldCount) || isKokushi(counts, meldCount) || decompose(counts, meldCount).length > 0
  );
}
