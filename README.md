# Do AIs dream of Full house?

三人麻雀・四人麻雀に対応した、AI 対戦メインのブラウザゲーム（開発中）。
すべてブラウザ内で完結し、サーバー処理・外部 API は使わない。

- 設計書: [docs/design.md](docs/design.md)
- 依存ライブラリと素材のライセンス: [docs/licenses.md](docs/licenses.md)

## クレジット

牌の画像は FluffyStuff の [riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) を [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) で利用している。牌の表と絵柄を1枚に合成し、裏面の色を画面のデザインに合わせて変え、軽量化した。立体の牌には絵柄だけを取り出して貼っている（変更点は [src/assets/tiles/README.md](src/assets/tiles/README.md)）。

AI の Miai は Miai Mahjong by nanomena（https://riichi.miai.moe/）。推論エンジン [Mikiri](https://github.com/nanomena/mikiri)（MIT License）を Emscripten で WebAssembly にして `vendor/mikiri/` に置いている（Emscripten・musl の表記は `vendor/mikiri/THIRD-PARTY-NOTICES.txt`）。モデルの重みはビルド時に取得し、改変せずに Miai Model License 1.0 のもとで配布している（ライセンス文は `dist/miai/MODEL-LICENSE.txt`）。

フォントは Geist（The Geist Project Authors）、IBM Plex Sans JP（IBM Corp.）、Big Shoulders Display（The Big Shoulders Project Authors）、Zen Old Mincho（The Zen Old Mincho Project Authors）、Zen Kaku Gothic New（The Zen Project Authors）を [SIL Open Font License 1.1](https://openfontlicense.org/) で利用している（[@fontsource](https://fontsource.org/) のパッケージからセルフホスト）。

配布物に含まれる依存と素材のライセンス文は、ビルド時に `dist/licenses.txt` にまとめて出力し、サイトの `/licenses.txt` で配っている（`vite.config.ts`）。

## 開発

Node.js 22 以上。

```sh
npm ci
npm run dev        # 開発サーバー（初回は Miai のモデル約100MBを .cache/miai/ に取得する）
npm test           # ユニットテスト
npm run typecheck  # 型検査
npm run lint       # Lint
npm run build      # 本番ビルド（dist/）
npm run selfplay -- --games 1000 --players 4 --length tonpuu   # AI 同士の自動対局と検査
npm run selfplay -- --games 100 --players 4 --levels miai,advanced,advanced,advanced   # Miai と従来の上級
npm run storage:sample -- pr43   # 保存データの見本を足す（docs/design.md の「保存データ」）
```

上級の AI（Miai）の重みは `npm run dev`・`npm run build` の前に `scripts/fetch-miai-models.mjs` が GitHub の release から取得し、SHA-256 を確かめて `public/miai/` に 20MiB ずつ分けて置く（どちらも Git の管理外）。

## 構成

- `src/engine/` ゲームロジック（純TS、DOM 非依存、シード付き乱数で再現可能）
- `src/rules/` ルール設定の型とプリセット
- `src/ai/` AI プレイヤー（Web Worker、M3 以降）。`src/ai/miai/` は上級の Miai（MJAI 形式への変換、WebAssembly の Worker、モデルの取得）
- `src/ui/` 画面と演出（M4 以降）
