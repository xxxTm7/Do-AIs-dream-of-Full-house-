/**
 * 牌の画像（src/assets/tiles/、FluffyStuff、CC BY 4.0）から、立体の牌に貼る絵柄だけを取り出す。
 * 画像には象牙色の地と光沢も描いてあるが、立体では地も光沢も光で描くので、地を透明にして絵の具の部分を残す。
 */

/** 画像の地の色（牌の表の象牙色） */
const GROUND = [245, 240, 235] as const;
/** いちばん暗い成分がこれより明るい画素は地とみなす */
const CLEAR = 215;
/** 地からの隔たりがこれを超えた画素は、絵の具が地を完全に覆っているとみなす（0〜1） */
const COVERED = 0.6;

/**
 * 画素を「絵の具の色＋濃さ」に直す（data は RGBA、書き換える）。地の色の上に重ねると元の色に戻る。
 * 絵の具の部分は不透明で元の色のまま、輪郭のぼけた画素だけが半透明になる
 */
export function liftSymbol(data: Uint8ClampedArray): void {
  for (let i = 0; i < data.length; i += 4) {
    const low = Math.min(data[i]!, data[i + 1]!, data[i + 2]!);
    const far = 1 - low / CLEAR;
    if (far < 0.16 || data[i + 3] === 0) {
      // 地と、地に描いてある淡い光沢・影
      data[i + 3] = 0;
      continue;
    }
    const a = Math.min(1, far / COVERED);
    for (let k = 0; k < 3; k++) data[i + k] = (data[i + k]! - (1 - a) * GROUND[k]!) / a;
    data[i + 3] = a * data[i + 3]!;
  }
}

/** 画像を w×h に描き、絵柄だけにした画素。scale は牌の面に対する絵柄の大きさ */
export function symbolPixels(img: HTMLImageElement, w: number, h: number, scale = 1): ImageData | null {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true });
  if (!g) return null;
  g.drawImage(img, (w - w * scale) / 2, (h - h * scale) / 2, w * scale, h * scale);
  const px = g.getImageData(0, 0, w, h);
  liftSymbol(px.data);
  return px;
}

/** 画像を canvas の大きさに描き、絵柄だけにする */
export function drawSymbol(cv: HTMLCanvasElement, img: HTMLImageElement): void {
  const px = symbolPixels(img, cv.width, cv.height);
  if (px) cv.getContext('2d')?.putImageData(px, 0, 0);
}
