import type { TileKind } from '../../engine/tile';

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

const SUIT_FILES = ['man', 'pin', 'sou'];
const HONOR_FILES = ['ton', 'nan', 'shaa', 'pei', 'haku', 'hatsu', 'chun'];

/** 牌の画像ファイル名（拡張子なし。例: man5-dora、ton）。src/assets/tiles/ の名前に合わせる */
export function tileImageName(k: TileKind, red = false): string {
  const f = faceOf(k);
  if (f.kind === 'honor') return HONOR_FILES[f.index]!;
  const base = `${SUIT_FILES[f.kind === 'man' ? 0 : f.kind === 'pin' ? 1 : 2]!}${f.n}`;
  return red && f.n === 5 ? `${base}-dora` : base;
}
