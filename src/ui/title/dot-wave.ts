/**
 * タイトル画面の背景。等間隔の小さな点を並べ、サイン波が通るところの点だけを明るく・少し大きくする。
 * 波はゆっくり右へ流れる。点の位置は動かさない（規則的な並びを崩さない）。
 */
export interface DotWaveOptions {
  /** 動かさない（動きを減らす設定・一時停止） */
  still: () => boolean;
}

export interface DotWaveHandle {
  wake: () => void;
  stop: () => void;
}

/** 点の間隔（CSS px） */
const PITCH = 18;
/** 波の明るさが届く幅（点の間隔に対する倍率） */
const SPREAD = 1.5;
/** 描画の間隔。背景なので 30fps に抑える */
const FRAME_MS = 1000 / 30;

interface Wave {
  /** 画面の高さに対する中心の位置（0〜1） */
  y: number;
  /** 振幅（画面の高さに対する割合） */
  amp: number;
  /** 画面の幅あたりの周期の数 */
  cycles: number;
  /** 1 秒あたりの位相の進み（ラジアン） */
  speed: number;
  phase: number;
  /** 明るさの強さ（0〜1） */
  weight: number;
}

const WAVES: Wave[] = [
  { y: 0.5, amp: 0.16, cycles: 1.15, speed: 0.42, phase: 0, weight: 1 },
  { y: 0.56, amp: 0.1, cycles: 2.1, speed: -0.3, phase: 1.7, weight: 0.55 },
  { y: 0.44, amp: 0.22, cycles: 0.6, speed: 0.18, phase: 3.4, weight: 0.4 },
];

export function startDotWave(canvas: HTMLCanvasElement, opts: DotWaveOptions): DotWaveHandle {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { wake: () => {}, stop: () => {} };
  let w = 0;
  let h = 0;
  let raf = 0;
  let lastDraw = 0;
  let t0 = performance.now();
  let pausedAt = 0;
  const ink = () => getComputedStyle(canvas).color;

  function size() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function paint(sec: number) {
    const c = ctx!;
    c.clearRect(0, 0, w, h);
    c.fillStyle = ink();
    const sigma = PITCH * SPREAD;
    const cols = Math.ceil(w / PITCH) + 1;
    const rows = Math.ceil(h / PITCH) + 1;
    // 格子を画面の中央にそろえる
    const ox = (w - (cols - 1) * PITCH) / 2;
    const oy = (h - (rows - 1) * PITCH) / 2;
    for (let i = 0; i < cols; i++) {
      const x = ox + i * PITCH;
      const u = x / Math.max(1, w);
      // この列での各波の高さ
      const ys = WAVES.map(
        (v) => h * (v.y + v.amp * Math.sin(u * v.cycles * Math.PI * 2 + v.phase + v.speed * sec)),
      );
      for (let j = 0; j < rows; j++) {
        const y = oy + j * PITCH;
        let lit = 0;
        for (let k = 0; k < WAVES.length; k++) {
          const d = (y - ys[k]!) / sigma;
          lit = Math.max(lit, WAVES[k]!.weight * Math.exp(-d * d));
        }
        c.globalAlpha = 0.1 + 0.75 * lit;
        const s = 1.6 + 2 * lit;
        c.fillRect(x - s / 2, y - s / 2, s, s);
      }
    }
    c.globalAlpha = 1;
  }

  function loop(now: number) {
    if (opts.still()) {
      pausedAt = now;
      raf = 0;
      return;
    }
    if (now - lastDraw >= FRAME_MS) {
      lastDraw = now;
      paint((now - t0) / 1000);
    }
    raf = requestAnimationFrame(loop);
  }

  function wake() {
    if (raf || opts.still()) return;
    // 止めていた時間は波を進めない
    if (pausedAt) t0 += performance.now() - pausedAt;
    pausedAt = 0;
    raf = requestAnimationFrame(loop);
  }

  size();
  paint(0);
  pausedAt = t0;
  wake();

  const ro = new ResizeObserver(() => {
    size();
    paint(((pausedAt || performance.now()) - t0) / 1000);
  });
  ro.observe(canvas);

  return {
    wake,
    stop: () => {
      cancelAnimationFrame(raf);
      raf = 0;
      ro.disconnect();
    },
  };
}
