/**
 * タイトル画面の背景。明るさの分布（ぼかした光の塊、または画像）を、
 * ぼけた色の面と、明るい所だけに並ぶ文字の粒で描く。文字は少しずつ入れ替わり続ける。
 *
 * - 画像を渡すとその明るさを使う（背景の写真・モデルを差し替えるときはここに渡す）
 * - 渡さないときは、ゆっくり漂う光の塊を仮の元にする
 * 画像ファイルを使うときも同じオリジンから読むので CSP（img-src 'self'）に収まる。
 */
export interface GlyphFieldOptions {
  /** 動かさない（動きを減らす設定・一時停止） */
  still: () => boolean;
  /** 元にする画像（省略時は光の塊） */
  image?: HTMLImageElement | null;
}

export interface GlyphFieldHandle {
  wake: () => void;
  stop: () => void;
}

/** 文字の粒の大きさ（CSS px） */
const CELL = 13;
/** 暗い → 明るいの順に並べた文字 */
const RAMP = ['·', ':', '-', '=', '+', '*', 't', '2', '2', '#'];
/** 文字を出し始める明るさ */
const THRESHOLD = 0.3;
/** 描画の間隔。背景なので 24fps に抑える */
const FRAME_MS = 1000 / 24;

interface Blob {
  /** 中心（画面に対する割合）と、漂う幅・速さ・位相 */
  x: number;
  y: number;
  ax: number;
  ay: number;
  sx: number;
  sy: number;
  p: number;
  /** 半径（画面の短辺に対する割合）と強さ */
  r: number;
  a: number;
}

const BLOBS: Blob[] = [
  { x: 0.48, y: 0.86, ax: 0.06, ay: 0.04, sx: 0.06, sy: 0.05, p: 0, r: 0.2, a: 1 },
  { x: 0.66, y: 0.3, ax: 0.04, ay: 0.06, sx: 0.05, sy: 0.07, p: 1.3, r: 0.16, a: 0.75 },
  { x: 0.92, y: 0.84, ax: 0.04, ay: 0.06, sx: 0.04, sy: 0.06, p: 2.6, r: 0.14, a: 0.5 },
  { x: 0.1, y: 0.22, ax: 0.04, ay: 0.04, sx: 0.06, sy: 0.04, p: 4.1, r: 0.1, a: 0.35 },
];

type Rgb = [number, number, number];

/** CSS の色（oklch など）を、canvas で 1 画素描いて RGB にする */
function toRgb(ctx: CanvasRenderingContext2D, color: string): Rgb {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const d = ctx.getImageData(0, 0, 1, 1).data;
  ctx.restore();
  return [d[0]!, d[1]!, d[2]!];
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

export function startGlyphField(canvas: HTMLCanvasElement, opts: GlyphFieldOptions): GlyphFieldHandle {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { wake: () => {}, stop: () => {} };
  // 明るさの分布を置く小さな canvas（拡大するとそのままぼけた面になる）
  const lowCanvas = document.createElement('canvas');
  const low = lowCanvas.getContext('2d', { willReadFrequently: true });
  if (!low) return { wake: () => {}, stop: () => {} };

  let w = 0;
  let h = 0;
  let cols = 0;
  let rows = 0;
  let lum = new Float32Array(0);
  /** 各セルの文字のゆらぎ（-1〜1） */
  let jitter = new Float32Array(0);
  let raf = 0;
  let lastDraw = 0;
  let t0 = performance.now();
  let pausedAt = 0;
  let palette: { cool: Rgb; warm: Rgb; hot: Rgb; font: string } | null = null;

  function readPalette() {
    const cs = getComputedStyle(canvas);
    palette = {
      cool: toRgb(low!, cs.getPropertyValue('--glyph-cool') || '#4a7bd6'),
      warm: toRgb(low!, cs.getPropertyValue('--glyph-warm') || '#e08a4a'),
      hot: toRgb(low!, cs.getPropertyValue('--glyph-hot') || '#d6ff7a'),
      font: `500 ${CELL - 2}px ${cs.getPropertyValue('--font-figure') || 'monospace'}`,
    };
  }

  function size() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    cols = Math.max(1, Math.ceil(w / CELL));
    rows = Math.max(1, Math.ceil(h / CELL));
    lowCanvas.width = cols;
    lowCanvas.height = rows;
    lum = new Float32Array(cols * rows);
    jitter = new Float32Array(cols * rows).map(() => Math.random() * 2 - 1);
    readPalette();
  }

  /** 明るさの分布を作る（0〜1） */
  function sample(sec: number) {
    const img = opts.image;
    if (img && img.complete && img.naturalWidth > 0) {
      // 画像を画面いっぱいに（はみ出す方を切って）置き、明るさを読む
      const s = Math.max(cols / img.naturalWidth, rows / img.naturalHeight);
      const dw = img.naturalWidth * s;
      const dh = img.naturalHeight * s;
      low!.clearRect(0, 0, cols, rows);
      low!.drawImage(img, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
      const d = low!.getImageData(0, 0, cols, rows).data;
      // 光がゆっくり横切るように、明るさに波をかける
      const sweep = 0.5 + 0.5 * Math.sin(sec * 0.35);
      for (let i = 0; i < cols * rows; i++) {
        const y = (0.2126 * d[i * 4]! + 0.7152 * d[i * 4 + 1]! + 0.0722 * d[i * 4 + 2]!) / 255;
        const cx = (i % cols) / cols;
        const lift = 0.8 + 0.4 * Math.exp(-((cx - sweep) ** 2) / 0.05);
        // 写真は全体に明るいので、中間の明るさを沈めて明るい所（牌など）だけが浮くようにする
        const k = Math.max(0, Math.min(1, (y * lift - 0.42) / 0.5));
        lum[i] = k * k * (3 - 2 * k) * (d[i * 4 + 3]! / 255);
      }
      return;
    }
    const m = Math.min(w, h);
    for (let j = 0; j < rows; j++) {
      const y = (j + 0.5) * CELL;
      for (let i = 0; i < cols; i++) {
        const x = (i + 0.5) * CELL;
        let v = 0;
        for (const b of BLOBS) {
          const bx = (b.x + b.ax * Math.sin(sec * b.sx * Math.PI * 2 + b.p)) * w;
          const by = (b.y + b.ay * Math.cos(sec * b.sy * Math.PI * 2 + b.p)) * h;
          const r = b.r * m;
          v += b.a * Math.exp(-((x - bx) ** 2 + (y - by) ** 2) / (r * r));
        }
        lum[j * cols + i] = Math.min(1, v);
      }
    }
  }

  function colorOf(v: number): Rgb {
    const p = palette!;
    return v < 0.62
      ? mix(p.cool, p.warm, Math.max(0, (v - 0.25) / 0.37))
      : mix(p.warm, p.hot, (v - 0.62) / 0.38);
  }

  function paint(sec: number, flicker: boolean) {
    if (!palette) readPalette();
    sample(sec);
    const c = ctx!;
    c.clearRect(0, 0, w, h);

    // 0) 写真そのものを、粗く縮めてから拡大して（ぼけた状態で）薄く敷く
    const img = opts.image;
    if (img && img.complete && img.naturalWidth > 0) {
      const sw = Math.max(1, Math.round(cols / 3));
      const sh = Math.max(1, Math.round(rows / 3));
      const s = Math.max(sw / img.naturalWidth, sh / img.naturalHeight);
      low!.clearRect(0, 0, cols, rows);
      low!.drawImage(
        img,
        (sw - img.naturalWidth * s) / 2,
        (sh - img.naturalHeight * s) / 2,
        img.naturalWidth * s,
        img.naturalHeight * s,
      );
      c.save();
      c.imageSmoothingEnabled = true;
      c.imageSmoothingQuality = 'high';
      c.globalAlpha = 0.22;
      c.drawImage(lowCanvas, 0, 0, sw, sh, 0, 0, w, h);
      c.restore();
    }

    // 1) ぼけた色の面: 小さな canvas に色を塗り、拡大して描く
    const imgData = low!.createImageData(cols, rows);
    for (let k = 0; k < cols * rows; k++) {
      const v = lum[k]!;
      const [r, g, b] = colorOf(v);
      imgData.data[k * 4] = r;
      imgData.data[k * 4 + 1] = g;
      imgData.data[k * 4 + 2] = b;
      imgData.data[k * 4 + 3] = Math.round(255 * Math.min(1, v * v * 0.55));
    }
    low!.putImageData(imgData, 0, 0);
    c.save();
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = 'high';
    c.globalAlpha = 0.9;
    c.drawImage(lowCanvas, 0, 0, cols * CELL, rows * CELL);
    c.restore();

    // 2) 文字の粒: 明るい所だけ。明るさで文字と色を変え、ゆらぎで少しずつ入れ替える
    c.font = palette!.font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const v = lum[k]!;
        if (v < THRESHOLD) continue;
        if (flicker && Math.random() < 0.04) jitter[k] = Math.random() * 2 - 1;
        const t = (v - THRESHOLD) / (1 - THRESHOLD);
        const idx = Math.max(
          0,
          Math.min(RAMP.length - 1, Math.round(t * (RAMP.length - 1) + jitter[k]! * 1.2)),
        );
        const [r, g, b] = colorOf(Math.min(1, v + 0.12));
        c.fillStyle = `rgb(${r | 0} ${g | 0} ${b | 0} / ${(0.35 + 0.65 * t).toFixed(2)})`;
        c.fillText(RAMP[idx]!, (i + 0.5) * CELL, (j + 0.5) * CELL);
      }
    }
  }

  function loop(now: number) {
    if (opts.still()) {
      pausedAt = now;
      raf = 0;
      return;
    }
    if (now - lastDraw >= FRAME_MS) {
      lastDraw = now;
      paint((now - t0) / 1000, true);
    }
    raf = requestAnimationFrame(loop);
  }

  function wake() {
    if (raf || opts.still()) return;
    if (pausedAt) t0 += performance.now() - pausedAt;
    pausedAt = 0;
    raf = requestAnimationFrame(loop);
  }

  size();
  paint(0, false);
  pausedAt = t0;
  wake();

  const ro = new ResizeObserver(() => {
    size();
    paint(((pausedAt || performance.now()) - t0) / 1000, false);
  });
  ro.observe(canvas);
  // 書体の読み込みが終わったら描き直す（canvas の文字は読み込み前の書体のままになるため）
  void document.fonts?.ready.then(() => {
    readPalette();
    if (opts.still()) paint((pausedAt - t0) / 1000, false);
  });

  return {
    wake,
    stop: () => {
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
    },
  };
}
