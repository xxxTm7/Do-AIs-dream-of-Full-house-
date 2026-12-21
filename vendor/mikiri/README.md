# Mikiri（WebAssembly 版）

上級の AI「Miai」の推論エンジン [Mikiri](https://github.com/nanomena/mikiri)（MIT License、© 2026 nanomena）を WebAssembly にしたもの。

- 元のソース: `nanomena/mikiri` のタグ `v2612`（コミット `05481ce`）
- 作り方: `scripts/build-mikiri-wasm.sh`（Emscripten 7.0.5 で確認）
- `mikiri.mjs`・`mikiri.wasm` はビルドの出力をそのまま置いている。`mikiri.d.mts` は型だけの手書き
- ライセンス: [LICENSE](LICENSE)（MIT）。出力に入る Emscripten のランタイムと musl の表記は [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt)。どちらもビルド時にサイトの `/licenses.txt` に入る

モデルの重みはここには置かない。ビルド時に `scripts/fetch-miai-models.mjs` が取得する（Miai Model License 1.0）。
