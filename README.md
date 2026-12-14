# Do AIs dream of Full house?

三人麻雀・四人麻雀に対応した、AI 対戦メインのブラウザゲーム（開発中）。
すべてブラウザ内で完結し、サーバー処理・外部 API は使わない。

- 設計書: [docs/design.md](docs/design.md)
- 依存ライブラリと素材のライセンス: [docs/licenses.md](docs/licenses.md)

## クレジット

牌の画像は FluffyStuff の [riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles) を [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) で利用している。牌の表と絵柄を1枚に合成し、裏面の色を赤から青に変え、軽量化した（変更点は [src/assets/tiles/README.md](src/assets/tiles/README.md)）。

フォントは Chakra Petch（The Chakra Petch Project Authors）と IBM Plex Sans・IBM Plex Sans JP・IBM Plex Mono（IBM Corp.）を [SIL Open Font License 1.1](https://openfontlicense.org/) で利用している（[@fontsource](https://fontsource.org/) のパッケージからセルフホスト）。

## 開発

Node.js 22 以上。

```sh
npm ci
npm run dev        # 開発サーバー
npm test           # ユニットテスト
npm run typecheck  # 型検査
npm run lint       # Lint
npm run build      # 本番ビルド（dist/）
npm run selfplay -- --games 1000 --players 4 --length tonpuu   # AI 同士の自動対局と検査
```

## 構成

- `src/engine/` ゲームロジック（純TS、DOM 非依存、シード付き乱数で再現可能）
- `src/rules/` ルール設定の型とプリセット
- `src/ai/` AI プレイヤー（Web Worker、M3 以降）
- `src/ui/` 画面と演出（M4 以降）
