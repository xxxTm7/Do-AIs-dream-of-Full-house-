# 依存ライブラリと素材のライセンス

方針: MIT / Apache-2.0 / BSD / ISC など許容的なライセンスに限る。GPL・AGPL は不可。
確認方法: `package-lock.json` の各パッケージの `license` フィールド（2026-12-14 時点）。

## 配布物に含まれる依存（フォント）

| パッケージ | ライセンス | 用途 |
| --- | --- | --- |
| @fontsource/geist | OFL-1.1 | 本文・操作の欧文フォント（400・500・600、ラテン文字だけ） |
| @fontsource/geist-mono | OFL-1.1 | 見出しと数字の等幅フォント（300・500、ラテン文字だけ） |
| @fontsource/ibm-plex-sans-jp | OFL-1.1 | 本文・操作の和文フォント（400・500） |

SIL Open Font License 1.1 はフォントの利用・同梱・再配布ができる（フォント単体の販売は不可）。作成者が SIL OFL のフォントを可としている（docs/design.md の Q17）。各パッケージにライセンス文があり、ゲーム内の rule 画面（役と遊び方）のクレジットと README にも表記した。フォントのファイルはビルド時に `dist/assets/` に複製され、自前で配信する。

## 配布物に含まれる依存（3D 描画）

| パッケージ | ライセンス | 用途 |
| --- | --- | --- |
| three | MIT | 立体の卓の WebGL 描画（設定で「卓 立体」のときだけ読み込む） |
| @types/three | MIT | 型（開発用） |

## 配布物に含まれる AI（上級: Miai）

| もの | 作者 | ライセンス | 場所 |
| --- | --- | --- | --- |
| 推論エンジン [Mikiri](https://github.com/nanomena/mikiri)（v2612 を WebAssembly にビルド） | nanomena | MIT | `vendor/mikiri/`（`scripts/build-mikiri-wasm.sh` で作る） |
| モデルの重み（三麻 `riichi-3p-2612`・四麻 `riichi-4p-2612`） | nanomena | Miai Model License 1.0 | ビルド時に `scripts/fetch-miai-models.mjs` が GitHub の release から取得し、`dist/miai/` に分割して置く（リポジトリには入れない） |

- Miai Model License 1.0 は、商用を含めて重みの利用・再配布ができる。重みを配布する（このサイトはブラウザに重みを配る）ときの条件は、同じライセンスで渡すこと、ライセンス文と著作権表示を付けること、「Miai Mahjong by nanomena」と https://riichi.miai.moe/ を表記すること。重みを改変・蒸留したものを配るときは、その旨と内容も書く（このプロジェクトは改変していない。配信のために分割しているだけで、ブラウザで結合し SHA-256 を元のファイルと照合する）
- ライセンス文は `dist/miai/MODEL-LICENSE.txt` として重みと一緒に配り、ゲーム内の rule 画面（役と遊び方）のクレジットと README にも表記した
- Tm がダウンロードした Miai Riichi Viewer（CPAL-1.0）のコードは使っていない。使うのは MIT の Mikiri と重みだけ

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
| 対局画面の背景の元写真（雀卓） | 作成者が提供 | 作成者の素材（2026-12-14 にタイトル画面の背景として組み込み、2026-12-21 に対局画面へ移した） | `src/assets/title/table.jpg`（1280px に縮小し、メタデータは消した） |
| タイトル画面の背景動画（牌の波） | このリポジトリで作成（牌の絵は上の FluffyStuff の素材） | 牌の絵の部分は CC BY 4.0 | `src/assets/title/tile-wave.mp4`・`tile-wave.jpg`（`scripts/title-video/` で作る） |

CC BY 4.0 は商用利用・改変ができる。条件は、作者名・素材名・ライセンス（とそのリンク）・改変したことの表記。表記は README、`src/assets/tiles/README.md`、ゲーム内の rule 画面（役と遊び方）のクレジット欄にある。改変の内容（合成・軽量化・裏面の色の変更）は `src/assets/tiles/README.md` に書いた。

画面デザインは hallmark（[Nutlope/hallmark](https://github.com/Nutlope/hallmark)、MIT）のテーマ Blueprint の色・寸法の値と原則を参考にした。hallmark のファイルやスクリプトはリポジトリに含めていない。

2026-12-14 の作り直しでは、次のものを参考にした。どれもファイルやスクリプトはリポジトリに含めていない。

- ボタン・切り替え・区切り・長押し確定: ui-moments（[guanmo-ai/ui-moments](https://github.com/guanmo-ai/ui-moments)、MIT、Copyright (c) 2026 guanmo-ai）の originals（Ink Switch、Hold to Confirm、Leaf Tabs）。動きの値（ばねの曲線・長さ・形）を参考に、Svelte と CSS で書き直した。同じリポジトリの Fluent UI・Astryx の例は使っていない
- 画面の枠組み（左のアイコン列・上部の行・角丸のパネル・指を追う光の札・下部の注記）: Quiet Desk（[duanebester/quiet-desk](https://github.com/duanebester/quiet-desk)、MIT、Copyright (c) 2026 Duane Bester）。配置の考え方だけで、コードは使っていない
- 全体の雰囲気（紺のグラデーション、明るい所を文字の粒で描く背景、細い等幅の見出し）: 作成者が渡した動画の静止画。画像・ロゴ・文言は使っていない

MIT ライセンスの条文（ui-moments）:

```
MIT License

Copyright (c) 2026 guanmo-ai

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

軽量化に使った SVGO（MIT）は一度だけ手元で実行したもので、依存には入れていない。
