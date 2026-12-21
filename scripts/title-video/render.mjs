// タイトル画面の背景動画（src/assets/title/tile-wave.mp4 と tile-wave.jpg）を作り直す。
//
// 必要なもの: Playwright（chromium）と ffmpeg。どちらもこのリポジトリの依存には入れていない（NODE_PATH で見つかればよい）。
//   1. リポジトリの直下で静的サーバーを立てる（例: python3 -m http.server 8765 --bind 127.0.0.1）
//   2. node scripts/title-video/render.mjs [出力先の一時フォルダ]
// 絵は wave.html の draw(t)。周期（PERIOD）ちょうどで 1 周するので、最後のコマの次に最初のコマが来ても継ぎ目は出ない。
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Playwright はリポジトリの依存ではないので、NODE_PATH（全体に入れたもの）からも探せる require で読む
const { chromium } = createRequire(import.meta.url)('playwright');

const FPS = 30;
const ORIGIN = process.env.ORIGIN ?? 'http://127.0.0.1:8765';
const tmp = process.argv[2] ?? '/tmp/title-wave-frames';
mkdirSync(tmp, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto(`${ORIGIN}/scripts/title-video/wave.html`);
await page.evaluate(() => window.ready);
const period = await page.evaluate(() => window.PERIOD);
const count = Math.round(period * FPS);
for (let i = 0; i < count; i++) {
  const url = await page.evaluate((t) => window.frame(t), i / FPS);
  writeFileSync(join(tmp, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
}
await browser.close();

const out = 'src/assets/title';
// prettier-ignore
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(tmp, '%04d.jpg'),
  '-c:v', 'libx264', '-crf', '28', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', join(out, 'tile-wave.mp4')]);
// 動画が読み込まれる前と、動きを減らす設定のときに出す静止画（最初のコマ）
// prettier-ignore
execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', join(tmp, '0000.jpg'), '-vf', 'scale=1280:-2', '-q:v', '5', join(out, 'tile-wave.jpg')]);
console.log(`${count} コマ（${period} 秒）を書き出した`);
