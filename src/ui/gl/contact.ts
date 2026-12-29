/** 牌の足元の陰などに使う、ぼかした四角の絵 */

export function blankCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D | null] {
  const cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  return [cv, cv.getContext('2d')];
}

/**
 * ぼかした四角の影。ctx.filter は Safari で使えないため、画面の外に描いた四角の影だけを画像の中に落とす。
 * (cx, cy) は中心、w・h は四角の大きさ、blur はぼかしの幅
 */
export function blurredBox(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  blur: number,
  alpha: number,
): void {
  const away = 4096;
  g.save();
  g.shadowColor = `rgba(0,0,0,${alpha})`;
  g.shadowBlur = blur;
  g.shadowOffsetX = away;
  g.fillStyle = '#000';
  g.fillRect(cx - w / 2 - away, cy - h / 2, w, h);
  g.restore();
}

/** 牌が台に接する所の陰。足元（幅 1×奥行き depth）より margin だけ広い絵 */
export function contactCanvas(margin: number, depth: number): HTMLCanvasElement {
  const k = 96;
  const w = (1 + 2 * margin) * k;
  const h = (depth + 2 * margin) * k;
  const [cv, g] = blankCanvas(Math.round(w), Math.round(h));
  if (g) {
    blurredBox(g, w / 2, h / 2, k * 0.98, depth * k * 0.98, margin * k * 1.15, 0.8);
    blurredBox(g, w / 2, h / 2, k, depth * k, margin * k * 0.3, 0.75);
  }
  return cv;
}
