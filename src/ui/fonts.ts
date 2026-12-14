/**
 * フォント（すべて SIL Open Font License 1.1、@fontsource のパッケージからセルフホスト）。
 * CSP が font-src 'self' なので外部の配信元は使わない。
 * - Chakra Petch 600: 見出し（欧文と数字だけなのでラテン文字の範囲だけ読む）
 * - IBM Plex Sans 400/500: 本文と操作（欧文）
 * - IBM Plex Sans JP 400/500: 本文と操作（和文）。unicode-range で約 120 に分かれていて、画面に出た字を含むファイルだけ読み込まれる
 * - IBM Plex Mono 500: 点数・枚数などの数字
 */
import '@fontsource/chakra-petch/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans-jp/400.css';
import '@fontsource/ibm-plex-sans-jp/500.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
