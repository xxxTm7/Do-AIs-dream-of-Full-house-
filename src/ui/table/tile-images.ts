/**
 * 牌の画像（src/assets/tiles/、FluffyStuff の素材を CC BY 4.0 で利用）の URL。
 * Vite がファイル名にハッシュを付けて配信する。小さいファイルは data: URL に埋め込まれる。
 */
const modules = import.meta.glob<string>('../../assets/tiles/*.svg', {
  eager: true,
  query: '?url',
  import: 'default',
});

const URLS = new Map<string, string>();
for (const [path, url] of Object.entries(modules)) {
  const name = /([^/]+)\.svg$/.exec(path)?.[1];
  if (name) URLS.set(name, url);
}

/** 牌の表の画像の URL。name は tileImageName() の値（裏はデザインごとに違うので theme/themes.ts） */
export function tileImageUrl(name: string): string {
  const url = URLS.get(name);
  if (url === undefined) throw new Error(`牌の画像がない: ${name}`);
  return url;
}

export const TILE_IMAGE_NAMES: readonly string[] = [...URLS.keys()];

/** 配牌の瞬間に画像が欠けて見えないよう、起動時にすべて読み込んでおく */
export function preloadTileImages(): void {
  for (const url of URLS.values()) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }
}
