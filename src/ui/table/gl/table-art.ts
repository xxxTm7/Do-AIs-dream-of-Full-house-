/** 立体の卓の絵（羅紗・影・点棒の点）。どれも起動時に canvas へ描く */
import { blurredBox, blankCanvas } from '../../gl/contact';
import type { TablePalette } from '../../theme/themes';
import type { StickSpec } from './collect';

/** 決まった並びの乱数（描くたびに模様が変わらないように） */
export function seeded(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * 羅紗の色: 卓の上の一灯が作る明るい所と、縁と中央の台のきわの陰を、地の色に重ねておく。
 * half は卓の半辺、console は中央の台の半辺（論理座標）
 */
export function feltCanvas(c: TablePalette, half: number, consoleHalf: number): HTMLCanvasElement {
  const S = 1024;
  const [cv, g] = blankCanvas(S, S);
  if (!g) return cv;
  const k = S / (half * 2);
  g.fillStyle = c.felt;
  g.fillRect(0, 0, S, S);
  // 明かり: 左奥から照らすので、明るい所を少し左上へ寄せる
  const glow = g.createRadialGradient(S * 0.44, S * 0.4, S * 0.04, S * 0.48, S * 0.46, S * 0.74);
  glow.addColorStop(0, `rgba(255,250,240,${c.glow})`);
  glow.addColorStop(0.42, 'rgba(255,250,240,0)');
  glow.addColorStop(0.42, 'rgba(0,0,0,0)');
  glow.addColorStop(1, `rgba(0,0,0,${c.edge})`);
  g.fillStyle = glow;
  g.fillRect(0, 0, S, S);
  // 縁のきわの陰
  const w = 26 * k;
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(S / 2, S / 2);
    g.rotate((i * Math.PI) / 2);
    const a = g.createLinearGradient(0, -S / 2, 0, -S / 2 + w);
    a.addColorStop(0, `rgba(0,0,0,${0.34 * c.contact})`);
    a.addColorStop(0.35, `rgba(0,0,0,${0.12 * c.contact})`);
    a.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = a;
    g.fillRect(-S / 2, -S / 2, S, w);
    g.restore();
  }
  // 中央の台のきわの陰
  blurredBox(g, S / 2, S / 2, consoleHalf * 2 * k, consoleHalf * 2 * k, 12 * k, 0.7 * c.contact);
  // 羊毛のむら: 1 画素ごとの細かな明暗と、斜めの毛並み
  const im = g.getImageData(0, 0, S, S);
  const r = seeded(7);
  const row = new Float32Array(S + 1);
  for (let y = 0; y < S; y++) {
    let run = 0;
    for (let x = 0; x < S; x++) {
      const n = r() - 0.5;
      // 右下へ流れる短い毛
      run = run * 0.72 + n * 0.62;
      const v = (n * 0.5 + run * 0.6 + row[x]! * 0.5) * c.nap;
      row[x] = run;
      const o = (y * S + x) * 4;
      im.data[o] = im.data[o]! * (1 + v);
      im.data[o + 1] = im.data[o + 1]! * (1 + v);
      im.data[o + 2] = im.data[o + 2]! * (1 + v);
    }
  }
  g.putImageData(im, 0, 0);
  return cv;
}

/** 卓が背景に落とす影: ぼかした四角。outer は画像の一辺、inner は卓の一辺（論理座標） */
export function castCanvas(outer: number, inner: number, blur: number): HTMLCanvasElement {
  const [cv, g] = blankCanvas(512, 512);
  const k = 512 / outer;
  if (g) blurredBox(g, 256, 256, inner * k, inner * k, blur * k, 1);
  return cv;
}

/** 点棒の上面の点: 千点棒は中央に赤い点、百点棒は両端に黒い点 4 つずつ */
export function stickCanvas(kind: StickSpec['kind']): HTMLCanvasElement {
  const [cv, g] = blankCanvas(512, 48);
  if (!g) return cv;
  const dot = (x: number, y: number, r: number, color: string) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  };
  if (kind === 'k1000') {
    dot(256, 24, 15, '#c8202a');
  } else {
    for (const x of [70, 104, 408, 442]) for (const y of [14, 34]) dot(x, y, 7, '#16181c');
  }
  return cv;
}
