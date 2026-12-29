import { readFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';

/** 配布物に入る依存・素材のライセンス文をまとめたファイル（サイトの /licenses.txt） */
const LICENSES_FILE = 'licenses.txt';

/**
 * Vite の build.license が node_modules の依存（フォント・three・svelte など）の
 * ライセンス文を集める。node_modules の外にあるもの（vendor/ の Mikiri、Miai の重み、牌の画像）は
 * ここで書き足す。重みの条件は Miai Model License 1.0 の 3 条（docs/licenses.md）。
 */
function appendLicenses(): Plugin {
  const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf-8').trim();
  return {
    name: 'append-licenses',
    apply: 'build',
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const asset = bundle[LICENSES_FILE];
        if (!asset || asset.type !== 'asset') throw new Error(`${LICENSES_FILE} がビルドに出ていない`);
        // 先頭の BOM: 配信の Content-Type に charset が付かなくても、© などをブラウザが UTF-8 で読むように
        asset.source = `\uFEFF${String(asset.source).trimEnd()}

The app also contains the following, which are not npm packages:

## Miai model weights (riichi-3p-2612, riichi-4p-2612) (Miai Model License 1.0)

Miai Mahjong by nanomena - https://riichi.miai.moe/

The weights served under /miai/ are the unmodified Miai Riichi models
released at https://github.com/nanomena/mikiri/releases/tag/v2612. They are
only split into parts for delivery and joined again in the browser, where
their SHA-256 is checked against the original files. They are not fine-tuned,
quantized, merged or distilled.

The weights are licensed to you under the Miai Model License 1.0, without
additional restrictions. The full text, with its copyright notice, is at
/miai/MODEL-LICENSE.txt.

## Mikiri - v2612 (MIT), built to WebAssembly

https://github.com/nanomena/mikiri

${read('./vendor/mikiri/LICENSE')}

${read('./vendor/mikiri/THIRD-PARTY-NOTICES.txt')}

## riichi-mahjong-tiles (CC BY 4.0)

Tile images by FluffyStuff - https://github.com/FluffyStuff/riichi-mahjong-tiles
Licensed under the Creative Commons Attribution 4.0 International License:
https://creativecommons.org/licenses/by/4.0/

Changes: the tile face and the symbol were merged into one image, the back
was recolored to match the screen designs, and the files were optimized with SVGO.
The 3D tiles, and the still images on the title screen, use the symbols taken
out of these images; their reds and greens are deepened on the title screen.
`;
      },
    },
  };
}

export default defineConfig({
  plugins: [svelte(), appendLicenses()],
  build: {
    target: 'es2022',
    sourcemap: false,
    // 同梱した依存のライセンス文をまとめて dist/licenses.txt に出す（上の appendLicenses で追記する）
    license: { fileName: LICENSES_FILE },
    // CSP の font-src は 'self' だけなので、フォントは小さくても data: URL にせずファイルで配る
    assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined),
  },
});
