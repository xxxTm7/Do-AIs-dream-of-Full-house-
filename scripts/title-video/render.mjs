// タイトル画面の背景動画（src/assets/title/wave-<デザイン>.mp4 と .jpg）を作り直す。
//
// 必要なもの: Playwright（chromium）と ffmpeg。どちらもこのリポジトリの依存には入れていない（NODE_PATH で見つかればよい）。
//   1. リポジトリの直下で静的サーバーを立てる（例: python3 -m http.server 8765 --bind 127.0.0.1）
//   2. node scripts/title-video/render.mjs [出力先の一時フォルダ] [描くデザイン…]（省くと 3 つとも）
// 絵は wave.html の draw(t)。周期（PERIOD）ちょうどで 1 周するので、最後のコマの次に最初のコマが来ても継ぎ目は出ない。
import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { promisify } from 'node:util';

// Playwright はリポジトリの依存ではないので、NODE_PATH（全体に入れたもの）からも探せる require で読む
const { chromium } = createRequire(import.meta.url)('playwright');
const run = promisify(execFile);

const FPS = 30;
const THEMES = process.argv.length > 3 ? process.argv.slice(3) : ['haku', 'hatsu', 'chun'];
const ORIGIN = process.env.ORIGIN ?? 'http://127.0.0.1:8765';
const root = process.argv[2] ?? '/tmp/title-wave-frames';
const out = 'src/assets/title';

const browser = await chromium.launch();
const render = async (theme) => {
  const tmp = join(root, theme);
  mkdirSync(tmp, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(`${ORIGIN}/scripts/title-video/wave.html?theme=${theme}`);
  await page.evaluate(() => window.ready);
  const period = await page.evaluate(() => window.PERIOD);
  const count = Math.round(period * FPS);
  for (let i = 0; i < count; i++) {
    const url = await page.evaluate((t) => window.frame(t), i / FPS);
    writeFileSync(join(tmp, `${String(i).padStart(4, '0')}.jpg`), Buffer.from(url.split(',')[1], 'base64'));
  }
  await page.close();
  // prettier-ignore
  await run('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(tmp, '%04d.jpg'),
    '-c:v', 'libx264', '-crf', '30', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', join(out, `wave-${theme}.mp4`)]);
  // 動画が読み込まれる前と、動きを減らす設定のときに出す静止画。裏と表が両方見える 3 秒の所にする
  // prettier-ignore
  await run('ffmpeg', ['-loglevel', 'error', '-y', '-i', join(tmp, `${String(3 * FPS).padStart(4, '0')}.jpg`), '-vf', 'scale=1280:-2', '-q:v', '5', join(out, `wave-${theme}.jpg`)]);
  console.log(`${theme}: ${count} コマ（${period} 秒）を書き出した`);
};
await Promise.all(THEMES.map(render));
await browser.close();
