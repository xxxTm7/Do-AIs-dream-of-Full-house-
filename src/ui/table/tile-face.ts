import type { TileKind } from '../../engine/tile';

export type Point = readonly [number, number];

/** 筒子・索子の模様の配置（viewBox 60×80 の座標） */
export const PIP_LAYOUTS: Record<number, readonly Point[]> = {
  1: [[30, 40]],
  2: [
    [30, 22],
    [30, 58],
  ],
  3: [
    [16, 18],
    [30, 40],
    [44, 62],
  ],
  4: [
    [18, 22],
    [42, 22],
    [18, 58],
    [42, 58],
  ],
  5: [
    [17, 19],
    [43, 19],
    [30, 40],
    [17, 61],
    [43, 61],
  ],
  6: [
    [19, 16],
    [41, 16],
    [19, 40],
    [41, 40],
    [19, 64],
    [41, 64],
  ],
  7: [
    [14, 13],
    [30, 19],
    [46, 25],
    [19, 47],
    [41, 47],
    [19, 66],
    [41, 66],
  ],
  8: [
    [19, 12],
    [41, 12],
    [19, 31],
    [41, 31],
    [19, 50],
    [41, 50],
    [19, 69],
    [41, 69],
  ],
  9: [
    [14, 16],
    [30, 16],
    [46, 16],
    [14, 40],
    [30, 40],
    [46, 40],
    [14, 64],
    [30, 64],
    [46, 64],
  ],
};

export const KANJI_NUMERALS = ['一', '二', '三', '四', '五', '六', '七', '八', '九'];
export const HONOR_CHARS = ['東', '南', '西', '北', '白', '發', '中'];

export type TileFace =
  | { kind: 'man'; n: number }
  | { kind: 'pin'; n: number }
  | { kind: 'sou'; n: number }
  | { kind: 'honor'; index: number };

export function faceOf(k: TileKind): TileFace {
  if (k < 9) return { kind: 'man', n: k + 1 };
  if (k < 18) return { kind: 'pin', n: k - 8 };
  if (k < 27) return { kind: 'sou', n: k - 17 };
  return { kind: 'honor', index: k - 27 };
}

const SUIT_NAMES = ['萬', '筒', '索'];

/** 読み上げ・代替テキスト用の名前（例: 五萬、赤五筒、東） */
export function tileLabel(k: TileKind, red = false): string {
  const f = faceOf(k);
  if (f.kind === 'honor') return HONOR_CHARS[f.index]!;
  const suit = SUIT_NAMES[f.kind === 'man' ? 0 : f.kind === 'pin' ? 1 : 2]!;
  return `${red ? '赤' : ''}${KANJI_NUMERALS[f.n - 1]!}${suit}`;
}
