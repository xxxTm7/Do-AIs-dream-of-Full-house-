# 依存ライブラリと素材のライセンス

方針: MIT / Apache-2.0 / BSD / ISC など許容的なライセンスに限る。GPL・AGPL は不可。
確認方法: `package-lock.json` の各パッケージの `license` フィールド（2026-12-14 時点）。

## 配布物に含まれる依存（フォント）

| パッケージ | ライセンス | 用途 |
| --- | --- | --- |
| @fontsource/chakra-petch | OFL-1.1 | 見出しのフォント（600、ラテン文字のみ） |
| @fontsource/ibm-plex-sans | OFL-1.1 | 本文・操作の欧文フォント（400・500） |
| @fontsource/ibm-plex-sans-jp | OFL-1.1 | 本文・操作の和文フォント（400・500） |
| @fontsource/ibm-plex-mono | OFL-1.1 | 点数・枚数の数字（500） |

SIL Open Font License 1.1 はフォントの利用・同梱・再配布ができる（フォント単体の販売は不可）。作成者が SIL OFL のフォントを可としている（docs/design.md の Q17）。各パッケージにライセンス文があり、ゲーム内の「役と遊び方」のクレジットと README にも表記した。フォントのファイルはビルド時に `dist/assets/` に複製され、自前で配信する。

## 開発用の依存（Svelte のランタイムだけが配布物に含まれる）

| パッケージ | ライセンス | 用途 |
| --- | --- | --- |
| svelte | MIT | UI（ランタイムが配布物に含まれる） |
| vite | MIT | ビルド |
| @sveltejs/vite-plugin-svelte | MIT | ビルド |
| typescript | Apache-2.0 | 型検査 |
| vitest | MIT | テスト |
| svelte-check | MIT | 型検査 |
| eslint, @eslint/js | MIT | Lint |
| typescript-eslint | MIT | Lint |
| eslint-plugin-svelte | MIT | Lint |
| globals | MIT | Lint |
| prettier, prettier-plugin-svelte | MIT | 整形 |
| @tsconfig/svelte | MIT | 設定 |
| tsx | MIT | 自動対局スクリプトの実行（M3） |
| @types/node | MIT | スクリプトの型 |

## 間接依存の集計

MIT 174、Apache-2.0 18、BSD-2-Clause 8、ISC 8、BSD-3-Clause 2、BlueOak-1.0.0 2（許容的）、MPL-2.0 12。

### 注意: MPL-2.0

`lightningcss`（とプラットフォーム別バイナリ）は MPL-2.0。Vite 8 の必須依存で、ビルド時の CSS 処理にだけ使われ、配布物には含まれない。MPL-2.0 はファイル単位のコピーレフトで、義務が生じるのは MPL のファイル自体を改変して配布する場合に限られる。GPL・AGPL ではないので方針上は不可ではないが、「MIT・Apache-2.0 など」の範囲に入るかは作成者の判断が必要。避ける場合は Vite 7 系に固定する。

### 注意: wrangler（デプロイ時のみ）

デプロイコマンド `npx wrangler deploy` は Cloudflare のビルド環境で wrangler（MIT OR Apache-2.0）を取得して実行する。wrangler → miniflare → sharp の配布バイナリ（@img/sharp-libvips-*）は LGPL-3.0-or-later。リポジトリの依存・配布物には含まれない。詳細は docs/deploy.md。

## 素材

| 素材 | 作者 | ライセンス | 場所 |
| --- | --- | --- | --- |
| 牌の画像（[riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)） | FluffyStuff | CC BY 4.0 | `src/assets/tiles/` |

CC BY 4.0 は商用利用・改変ができる。条件は、作者名・素材名・ライセンス（とそのリンク）・改変したことの表記。表記は README、`src/assets/tiles/README.md`、ゲーム内の「役と遊び方」画面のクレジット欄にある。改変の内容（合成・軽量化・裏面の色の変更）は `src/assets/tiles/README.md` に書いた。

画面デザインは hallmark（[Nutlope/hallmark](https://github.com/Nutlope/hallmark)、MIT）のテーマ Blueprint の色・寸法の値と原則を参考にした。hallmark のファイルやスクリプトはリポジトリに含めていない。

軽量化に使った SVGO（MIT）は一度だけ手元で実行したもので、依存には入れていない。
