/**
 * フォント（すべて SIL Open Font License 1.1、@fontsource のパッケージからセルフホスト）。
 * CSP が font-src 'self' なので外部の配信元は使わない。
 * - Geist Mono 300/500: 見出し（細い等幅）と、点数・枚数などの数字（欧文と数字だけなのでラテン文字の範囲だけ読む）
 * - Geist 400/500/600: 本文と操作（欧文）
 * - IBM Plex Sans JP 400/500: 本文と操作（和文）。unicode-range で約 120 に分かれていて、画面に出た字を含むファイルだけ読み込まれる
 * - Big Shoulders Display 900: タイトル画面の大見出し（大文字の縦長の太字。ラテン文字の範囲だけ）
 * - Zen Old Mincho 400: タイトル画面の副題（明朝。副題の字を含む区画だけ。下の FontFace を参照）
 */
import '@fontsource/geist-mono/latin-300.css';
import '@fontsource/geist-mono/latin-500.css';
import '@fontsource/geist/latin-400.css';
import '@fontsource/geist/latin-500.css';
import '@fontsource/geist/latin-600.css';
import '@fontsource/ibm-plex-sans-jp/400.css';
import '@fontsource/ibm-plex-sans-jp/500.css';
import bigShoulders900 from '@fontsource/big-shoulders-display/files/big-shoulders-display-latin-900-normal.woff2?url';
import minchoRanges from '@fontsource/zen-old-mincho/unicode.json';
import mincho102 from '@fontsource/zen-old-mincho/files/zen-old-mincho-102-400-normal.woff2?url';
import mincho109 from '@fontsource/zen-old-mincho/files/zen-old-mincho-109-400-normal.woff2?url';
import mincho110 from '@fontsource/zen-old-mincho/files/zen-old-mincho-110-400-normal.woff2?url';
import mincho116 from '@fontsource/zen-old-mincho/files/zen-old-mincho-116-400-normal.woff2?url';
import mincho117 from '@fontsource/zen-old-mincho/files/zen-old-mincho-117-400-normal.woff2?url';
import mincho118 from '@fontsource/zen-old-mincho/files/zen-old-mincho-118-400-normal.woff2?url';
import mincho119 from '@fontsource/zen-old-mincho/files/zen-old-mincho-119-400-normal.woff2?url';

/*
 * タイトル画面の見出し・副題の書体は、@fontsource の CSS を読まずに FontFace で登録する。
 * - Big Shoulders Display はパッケージの exports が「latin-900.css」の形を解決できないため
 * - Zen Old Mincho の CSS は @font-face が 120 個余りあり CSS が約 100KB 増えるため。副題
 *   「A.I.は役満の夢を見るのか？」の字を含む 7 つの区画だけ登録する（区画の範囲はパッケージの unicode.json）。
 *   副題の字を変えて区画の外に出た字は、IBM Plex Sans JP で表示される
 * どちらも画面で使われたときに初めて読み込まれる（CSS の @font-face と同じ）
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

addFace('Big Shoulders Display', bigShoulders900, '900');
const minchoFiles: [keyof typeof minchoRanges, string][] = [
  ['[102]', mincho102],
  ['[109]', mincho109],
  ['[110]', mincho110],
  ['[116]', mincho116],
  ['[117]', mincho117],
  ['[118]', mincho118],
  ['[119]', mincho119],
];
for (const [subset, url] of minchoFiles) addFace('Zen Old Mincho', url, '400', minchoRanges[subset]);
