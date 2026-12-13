/**
 * シード付き擬似乱数（xoshiro128**）。シード文字列は cyrb128 で 128bit に伸ばす。
 * 暗号用途ではない。山の生成と AI の乱択の再現性のためだけに使う。
 */
export interface Rng {
  /** 0..2^32-1 の一様な整数 */
  nextU32(): number;
  /** 0..n-1 の一様な整数（棄却法で偏りなし） */
  nextInt(n: number): number;
  /** 配列のコピーを Fisher-Yates でシャッフルして返す */
  shuffle<T>(items: readonly T[]): T[];
}

function cyrb128(str: string): [number, number, number, number] {
  let h1 = 1779033703;
  let h2 = 3144134277;
  let h3 = 1013904242;
  let h4 = 2773480762;
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i);
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067);
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233);
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213);
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179);
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067);
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233);
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213);
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179);
  h1 ^= h2 ^ h3 ^ h4;
  h2 ^= h1;
  h3 ^= h1;
  h4 ^= h1;
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0];
}

export function createRng(seed: string): Rng {
  let [a, b, c, d] = cyrb128(seed);
  // 全ゼロ状態は xoshiro の不動点なので避ける
  if ((a | b | c | d) === 0) a = 1;

  const nextU32 = (): number => {
    const result = Math.imul(rotl(Math.imul(b, 5), 7), 9) >>> 0;
    const t = b << 9;
    c ^= a;
    d ^= b;
    b ^= c;
    a ^= d;
    c ^= t;
    d = rotl(d, 11);
    return result;
  };

  const nextInt = (n: number): number => {
    if (!Number.isInteger(n) || n <= 0 || n > 2 ** 32) throw new RangeError(`nextInt の範囲が不正: ${n}`);
    const limit = 2 ** 32 - (2 ** 32 % n);
    for (;;) {
      const x = nextU32();
      if (x < limit) return x % n;
    }
  };

  const shuffle = <T>(items: readonly T[]): T[] => {
    const a2 = [...items];
    for (let i = a2.length - 1; i > 0; i--) {
      const j = nextInt(i + 1);
      const tmp = a2[i] as T;
      a2[i] = a2[j] as T;
      a2[j] = tmp;
    }
    return a2;
  };

  return { nextU32, nextInt, shuffle };
}

function rotl(x: number, k: number): number {
  return (x << k) | (x >>> (32 - k));
}

/** シード未指定時に使うランダムなシード（ブラウザ・Node 双方の Web Crypto を使う） */
export function randomSeed(): string {
  const buf = new Uint32Array(4);
  globalThis.crypto.getRandomValues(buf);
  return Array.from(buf, (x) => x.toString(16).padStart(8, '0')).join('');
}
