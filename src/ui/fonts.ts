/**
 * フォント（すべて SIL Open Font License 1.1、@fontsource のパッケージからセルフホスト）。
 * CSP が font-src 'self' なので外部の配信元は使わない。
 *
 * どのデザインでも使うもの:
 * - Geist 400/500/600: 本文と操作（欧文）。白では点数などの数字も
 * - IBM Plex Sans JP 400/500: 本文と操作（和文）。unicode-range で約 120 に分かれていて、画面に出た字を含むファイルだけ読み込まれる
 * - Big Shoulders Display 900: 大見出し（大文字の縦長の太字。ラテン文字の範囲だけ）。中では数字も
 * - Zen Old Mincho 400: タイトル画面の副題（明朝。副題の字を含む区画だけ）
 * デザインごとに足すもの（registerThemeFonts）:
 * - 白・中: Zen Kaku Gothic New 900（和文の大きな字）
 * - 發: Zen Old Mincho 700/900（和文の大きな字と数字）
 */
import '@fontsource/geist/latin-400.css';
import '@fontsource/geist/latin-500.css';
import '@fontsource/geist/latin-600.css';
import '@fontsource/ibm-plex-sans-jp/400.css';
import '@fontsource/ibm-plex-sans-jp/500.css';
import bigShoulders900 from '@fontsource/big-shoulders-display/files/big-shoulders-display-latin-900-normal.woff2?url';
import minchoRanges from '@fontsource/zen-old-mincho/unicode.json';
import kakuRanges from '@fontsource/zen-kaku-gothic-new/unicode.json';
import type { ThemeId } from './theme/themes';

/*
 * @fontsource の CSS を読まずに FontFace で登録する。
 * - Big Shoulders Display はパッケージの exports が「latin-900.css」の形を解決できないため
 * - Zen Old Mincho・Zen Kaku Gothic New の CSS は太さごとに @font-face が 120 個余りあり、使わないデザインの分まで
 *   読むと CSS が大きくなるため
 * 登録しただけでは読み込まれず、画面で使われた字を含む区画だけが読み込まれる（CSS の @font-face と同じ）
 */
function addFace(family: string, url: string, weight: string, unicodeRange?: string): void {
  if (typeof FontFace === 'undefined' || typeof document === 'undefined') return;
  const face = new FontFace(family, `url(${url}) format('woff2')`, {
    weight,
    display: 'swap',
    ...(unicodeRange ? { unicodeRange } : {}),
  });
  document.fonts.add(face);
}

const minchoFiles = import.meta.glob<string>(
  [
    '/node_modules/@fontsource/zen-old-mincho/files/*-700-normal.woff2',
    '/node_modules/@fontsource/zen-old-mincho/files/*-900-normal.woff2',
    '!**/*-japanese-*',
    // 副題「A.I.は役満の夢を見るのか？」の字を含む区画
    '/node_modules/@fontsource/zen-old-mincho/files/*-{102,109,110,116,117,118,119}-400-normal.woff2',
  ],
  { eager: true, query: '?url', import: 'default' },
);
const kakuFiles = import.meta.glob<string>(
  ['/node_modules/@fontsource/zen-kaku-gothic-new/files/*-900-normal.woff2', '!**/*-japanese-*'],
  { eager: true, query: '?url', import: 'default' },
);

/** 区画に分かれた和文フォントの、指定した太さの区画をすべて登録する */
function addSubsets(
  family: string,
  files: Record<string, string>,
  ranges: Record<string, string>,
  weight: string,
): void {
  for (const [path, url] of Object.entries(files)) {
    // 例: zen-old-mincho-102-900-normal.woff2 → 区画 [102]、zen-old-mincho-latin-900-normal.woff2 → latin
    const m = /-(\d+|[a-z]+(?:-ext)?)-(\d+)-normal\.woff2$/.exec(path);
    if (!m || m[2] !== weight) continue;
    const range = ranges[`[${m[1]}]`] ?? ranges[m[1]!];
    if (range) addFace(family, url, weight, range);
  }
}

addFace('Big Shoulders Display', bigShoulders900, '900');
addSubsets('Zen Old Mincho', minchoFiles, minchoRanges, '400');

const registered = new Set<string>();
/** デザインで使う和文の太字を登録する（同じ書体は 1 回だけ） */
export function registerThemeFonts(theme: ThemeId): void {
  const key = theme === 'hatsu' ? 'mincho' : 'kaku';
  if (registered.has(key)) return;
  registered.add(key);
  if (key === 'mincho') {
    for (const w of ['700', '900']) addSubsets('Zen Old Mincho', minchoFiles, minchoRanges, w);
  } else {
    addSubsets('Zen Kaku Gothic New', kakuFiles, kakuRanges, '900');
  }
}
