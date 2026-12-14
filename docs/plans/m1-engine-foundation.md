# M1 エンジン基盤 実装計画

**Goal:** 四麻・鳴きなしで、配牌からツモ和了または荒牌流局まで、シード固定で再現可能に1局を進められるエンジンを作る。

**Architecture:** `src/engine` は純TS。`apply(state, action)` が新しい状態とイベントを返す。手牌解析（シャンテン・和了形・待ち）は状態を持たない関数群として `src/engine/hand` に置く。

**Tech Stack:** TypeScript strict, Vite, Svelte 5（UI は M4 から。M1 は placeholder のみ）, Vitest, ESLint, Prettier, GitHub Actions。

**Spec:** `docs/design.md`

## Global Constraints

- DOM・時刻・`Math.random` を `src/engine` から使わない（ESLint で `Math.random` を禁止）
- 依存は MIT / Apache-2.0 / BSD / ISC のみ。`docs/licenses.md` に記録
- 牌の種類番号: 0-8 萬, 9-17 筒, 18-26 索, 27-33 東南西北白發中。`kind = id >> 2`
- 赤ドラは各種類のコピー番号 0。四麻標準は 5萬・5筒・5索 各1枚
- 王牌14枚、配牌13枚、親から反時計回り（席番号 +1）

## Review Focus

1. 同一シードで山と進行が完全一致すること（文字列シードのハッシュも含めて）→ Task 2, 5
2. 牌の保存則（136枚が常にどこか1か所にある）→ Task 5 の不変条件
3. 7対子で同じ牌4枚を2対子と数えないこと → Task 3
4. 国士無双13面待ちの和了判定 → Task 3
5. PlayerView に他家の手牌・山・王牌が漏れないこと → Task 4

---

### Task 1: プロジェクト基盤
**Files:** `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `eslint.config.js`, `.prettierrc`, `.gitignore`, `index.html`, `src/main.ts`, `src/App.svelte`, `.github/workflows/ci.yml`, `docs/licenses.md`
- [ ] `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` が通る
- [ ] CI で上記4つを実行

### Task 2: 牌・乱数・山
**Files:** `src/engine/tile.ts`, `src/engine/rng.ts`, `src/engine/wall.ts`（+ `*.test.ts`）
**Produces:**
- `kindOf(id: TileId): TileKind`, `isRed(id, rules): boolean`, `parseHand(s: string): TileKind[]`（例 `"123m456p789s11z"`）, `toCounts(kinds): number[]`（長さ34）, `formatKind(k): string`
- `createRng(seed: string): Rng`（`nextU32()`, `nextInt(n)`, `shuffle<T>(a: T[]): T[]`）
- `buildTileSet(rules): TileId[]`, `createWall(seed: string, rules): { live: TileId[]; dead: TileId[] }`
- [ ] テスト: 同シード同順、異シード別順、136枚が重複なし、赤ドラ3枚、`nextInt` が範囲内

### Task 3: 手牌解析
**Files:** `src/engine/hand/shanten.ts`, `agari.ts`, `wait.ts`（+ tests）
**Produces:** `shanten(counts: number[], meldCount?: number): number`（通常・七対子・国士の最小）, `shantenNormal/Chiitoi/Kokushi`, `isAgari(counts, meldCount?): boolean`, `decompose(counts, meldCount?): Decomposition[]`, `waits(counts, meldCount?): TileKind[]`
- [ ] 既知手牌: 和了形 0 / -1、テンパイ 0、一向聴 1、七対子（4枚使い不可）、国士13面、九蓮の9面待ち、メンツ数を考慮した副露時の判定

### Task 4: 状態・アクション・観測情報
**Files:** `src/rules/types.ts`, `src/rules/presets.ts`, `src/engine/state.ts`, `src/engine/actions.ts`, `src/engine/view.ts`, `src/engine/legal.ts`, `src/engine/reducer.ts`（+ tests）
**Produces:** `newGame(rules, seed): GameState`, `apply(state, action): { state; events }`, `legalActions(state, seat)`, `toPlayerView(state, seat): PlayerView`
- [ ] `startRound` で各家13枚・親14枚、残り山 136-14-53=69（親のツモ後）
- [ ] 打牌は手番の席の手牌に限る。それ以外は `IllegalActionError`
- [ ] ツモ和了は和了形のときのみ合法（役判定は M2a）
- [ ] 山が尽きたら荒牌流局で `roundEnd`
- [ ] `toPlayerView` の結果に他家の手牌 TileId・山・王牌の未公開牌が含まれない

### Task 5: 牌譜・不変条件・再現性
**Files:** `src/engine/paifu.ts`, `src/engine/invariants.ts`（+ tests）
**Produces:** `replay(paifu): GameState`, `checkInvariants(state): void`（違反で throw）
- [ ] 単純ボット（和了形ならツモ、そうでなければシャンテン最小の打牌）で 200 局分を回し、毎手 `checkInvariants`
- [ ] 同じ牌譜の再生で最終状態が一致
