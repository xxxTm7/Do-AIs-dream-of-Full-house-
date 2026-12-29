# デプロイ（Cloudflare Workers の静的アセット）

サーバー側の処理はなく、`dist/` の静的ファイルを配るだけです。API トークンを GitHub に置かないよう、Cloudflare 側から GitHub リポジトリに接続する Workers Builds を使います。

## 初回の設定（Cloudflare のダッシュボードで作成者が行う）

画面の名称は 2026-12 時点のドキュメントに基づきます。変わっている場合は Cloudflare の「Workers Builds」のドキュメントに従ってください。

1. Cloudflare のダッシュボードで「Workers & Pages」→「作成」→「Git リポジトリをインポート」を選ぶ
2. GitHub を連携し、`Do-AIs-dream-of-Full-house-` を選ぶ（Cloudflare の GitHub App に許可するリポジトリはこの1つだけで足ります）
3. 設定
   - Worker 名: `do-ais-dream-of-full-house`（`wrangler.jsonc` の `name` と同じにする）
   - ビルドコマンド: `npm ci && npm run build`
   - デプロイコマンド: `npx wrangler deploy`（既定値）
   - 本番ブランチ: `main`
4. 保存すると、以後 `main` に push するたびにビルドとデプロイが走る

`https://<Worker 名>.<アカウントのサブドメイン>.workers.dev` で公開されます。独自ドメインは任意です。

- アカウントのサブドメインは、Cloudflare のアカウント作成時のメールアドレスなどから自動で付くことがあります。公開してよい名前か確認し、変える場合は「Workers & Pages」の「Your subdomain」の「Change」から変更する（URL が変わります）
- 公開 URL を変えると、それまでに遊んだ人の設定・戦績は新しい URL に引き継がれません（ブラウザの保存先がオリジンごとに分かれるため）。`wrangler.jsonc` の `name` とサブドメインは変えず、独自ドメインに移すときは移行の方法を先に決めてください
- `wrangler.jsonc` で `workers_dev` と `preview_urls` を明示しています。`preview_urls: true` のため、`main` 以外のブランチのビルドにも確認用の URL が付きます（同じサブドメインの下）。リポジトリが public なので、この URL は Cloudflare のボットが PR のコメントに投稿し、誰でも見られます。サブドメインは公開してよい名前にしておく。確認用の URL は本番とも互いにも別の保存先なので、設定と戦績は空から始まります
- `send_metrics: false` で、デプロイ時に wrangler の利用統計（匿名の端末 ID・OS・コマンド名など）を送らないようにしています。ただし wrangler 4.173.1 で確認したところ、この設定があっても自動設定（autoconfig）関連の一部のイベントは送信されました。すべて止めるには、Workers Builds の「変数とシークレット」（ビルド用）に `WRANGLER_SEND_METRICS` = `false` を追加する（手元の確認では、この環境変数ですべて止まった）
- デプロイログの「Total Upload: 0.3 KiB 前後」は Worker のスクリプト部分の大きさです。このプロジェクトはスクリプトを持たないため小さいのが正常で、ゲーム本体は「Uploaded N of N assets」の静的アセット（index.html と assets/ の JS・CSS・Worker）です。ファイル内容に変化がないアセットは再アップロードされません

## Miai のモデル

`npm run build` の前（prebuild）に `scripts/fetch-miai-models.mjs` が、Miai の重み（三麻・四麻、各約50MB）を GitHub の release（nanomena/mikiri v2612）から取得し、SHA-256 を確かめて `public/miai/` に 20MiB ずつ分けて置く。Workers の静的アセットは 1 ファイル 25MiB までのため。ビルド環境から github.com への通信が要る。ブラウザは対局を始めたときに分割ファイルを取得し（2 回目からは Cache Storage から読む）、結合して SHA-256 を確かめる。

## 配信するヘッダー

`public/_headers` がビルドで `dist/_headers` にコピーされ、静的アセットの応答に付きます。

- CSP: 自サイト以外からのスクリプト・スタイル・通信・埋め込みをすべて禁止（`default-src 'none'`）。AI の Web Worker は `worker-src 'self'`。上級の AI（Miai）の WebAssembly を動かすため `script-src` に `'wasm-unsafe-eval'` を付けている（WebAssembly のコンパイルだけを許し、JavaScript の eval は許さない）
- `X-Frame-Options: DENY`・`frame-ancestors 'none'`（他サイトへの埋め込み禁止）、`nosniff`、`Referrer-Policy: no-referrer`、`Permissions-Policy`（カメラ・マイク・位置情報などを使わない）
- `/assets/*` はファイル名にハッシュが付くため長期キャッシュ

この CSP を付けた状態で対局を進め、CSP 違反とエラーが出ないことを確認済み（Playwright）。

## wrangler について

`wrangler` は `package.json` の依存に入れていません。wrangler が依存する miniflare は画像処理ライブラリ sharp に依存し、sharp の配布バイナリ（libvips）は LGPL-3.0 です。配布物には含まれずデプロイ時に Cloudflare のビルド環境で `npx` が取得して使うだけですが、ライセンス方針（GPL・AGPL 不可）に照らして判断が必要なため、リポジトリの依存には加えていません。
