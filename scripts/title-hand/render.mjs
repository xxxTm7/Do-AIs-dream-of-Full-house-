// タイトル画面に並べる役満の静止画（src/assets/title/hand-<デザイン>.webp）を作り直す。
// 動く列（src/ui/title/gl/hand-stage.ts）と同じ場面を描くので、牌の色・光・構図を変えたら書き出し直す。
//
// 必要なもの: Playwright（chromium）。このリポジトリの依存には入れていない（NODE_PATH で見つかればよい）。
//   1. npm run dev
//   2. node scripts/title-hand/render.mjs [描くデザイン…]（省くと 3 つとも）
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

// Playwright はリポジトリの依存ではないので、NODE_PATH（全体に入れたもの）からも探せる require で読む
const { chromium } = createRequire(import.meta.url)('playwright');

const THEMES = process.argv.length > 2 ? process.argv.slice(2) : ['haku', 'hatsu', 'chun'];
const ORIGIN = process.env.ORIGIN ?? 'http://localhost:5173';
/** 幅 1440 の画面・画素密度 2 でほぼ等倍になる幅 */
const WIDTH = 1800;

const browser = await chromium.launch();
await Promise.all(
  THEMES.map(async (theme) => {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.error(theme, e.message));
    await page.goto(`${ORIGIN}/scripts/title-hand/index.html`);
    await page.waitForFunction(() => 'poster' in window);
    const url = await page.evaluate(([t, w]) => window.poster(t, w), [theme, WIDTH]);
    const data = Buffer.from(url.slice(url.indexOf(',') + 1), 'base64');
    const file = `src/assets/title/hand-${theme}.webp`;
    writeFileSync(file, data);
    console.log(`${file}: ${Math.round(data.length / 1024)} KB`);
  }),
);
await browser.close();
