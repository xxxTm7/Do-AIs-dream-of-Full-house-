/**
 * タイトルの「電脳とシナプス」の絵。canvas に神経細胞の網を白い線で描き、信号の点を枝に沿って走らせる。
 * 画像ファイルは使わず、その場で作る（外部素材なし・CSP の img-src に関係しない）。
 */
interface Node {
  x: number;
  y: number;
  /** 細胞体（大きい丸） */
  soma: boolean;
  /** 信号が届いたときの明るさ（0〜1、時間で減る） */
  glow: number;
}
interface Pulse {
  from: number;
  to: number;
  /** 0〜1 */
  t: number;
  speed: number;
}

export interface SynapseOptions {
  /** 動かさない（動きを減らす設定・一時停止） */
  still: () => boolean;
}

export interface SynapseHandle {
  /** 一時停止の解除などで、止めていた描画を再開する */
  wake: () => void;
  stop: () => void;
}

export function startSynapse(canvas: HTMLCanvasElement, opts: SynapseOptions): SynapseHandle {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { wake: () => {}, stop: () => {} };
  let nodes: Node[] = [];
  let edges: [number, number][] = [];
  let neighbors: number[][] = [];
  let pulses: Pulse[] = [];
  let w = 0;
  let h = 0;
  let raf = 0;
  let last = 0;
  let born = 0;
  let spawnAcc = 0;
  const ink = () => getComputedStyle(canvas).color;

  function build() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    // 格子の中で位置を揺らして、偏りの少ない点の配置にする
    const cell = Math.max(40, Math.sqrt((w * h) / 64));
    nodes = [];
    for (let y = cell / 2; y < h; y += cell) {
      for (let x = cell / 2; x < w; x += cell) {
        nodes.push({
          x: x + (Math.random() - 0.5) * cell * 0.8,
          y: y + (Math.random() - 0.5) * cell * 0.8,
          soma: Math.random() < 0.12,
          glow: 0,
        });
      }
    }
    // 近い 3 点と結ぶ（シナプスの枝）
    const set = new Set<string>();
    edges = [];
    neighbors = nodes.map(() => []);
    nodes.forEach((a, i) => {
      const near = nodes
        .map((b, j) => ({ j, d: (a.x - b.x) ** 2 + (a.y - b.y) ** 2 }))
        .filter((o) => o.j !== i)
        .sort((p, q) => p.d - q.d)
        .slice(0, 3);
      for (const { j } of near) {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (set.has(key)) continue;
        set.add(key);
        edges.push([i, j]);
        neighbors[i]!.push(j);
        neighbors[j]!.push(i);
      }
    });
    pulses = [];
    born = performance.now();
  }

  function spawn(from = Math.floor(Math.random() * nodes.length)) {
    const ns = neighbors[from];
    if (!ns || ns.length === 0 || pulses.length > 48) return;
    const to = ns[Math.floor(Math.random() * ns.length)]!;
    pulses.push({ from, to, t: 0, speed: 1 / (520 + Math.random() * 620) });
  }

  function draw(now: number) {
    const dt = last ? Math.min(64, now - last) : 16;
    last = now;
    const still = opts.still();
    // 最初の 0.9 秒で枝が伸びる（動きを止めているときは最初から全部）
    const grow = still ? 1 : Math.min(1, (now - born) / 900);
    const c = ctx!;
    c.clearRect(0, 0, w, h);
    c.strokeStyle = ink();
    c.fillStyle = ink();
    c.lineWidth = 1;

    c.globalAlpha = 0.3;
    c.beginPath();
    for (const [i, j] of edges) {
      const a = nodes[i]!;
      const b = nodes[j]!;
      c.moveTo(a.x, a.y);
      c.lineTo(a.x + (b.x - a.x) * grow, a.y + (b.y - a.y) * grow);
    }
    c.stroke();

    for (const n of nodes) {
      n.glow = Math.max(0, n.glow - dt / 700);
      c.globalAlpha = 0.6 + n.glow * 0.4;
      if (n.soma) {
        c.beginPath();
        c.arc(n.x, n.y, 5, 0, Math.PI * 2);
        c.stroke();
        c.beginPath();
        c.arc(n.x, n.y, 1.6, 0, Math.PI * 2);
        c.fill();
      } else {
        const s = 2 + n.glow * 2;
        c.fillRect(n.x - s / 2, n.y - s / 2, s, s);
      }
    }

    if (!still && grow === 1) {
      spawnAcc += dt;
      while (spawnAcc > 90) {
        spawnAcc -= 90;
        spawn();
      }
      const next: Pulse[] = [];
      for (const p of pulses) {
        p.t += dt * p.speed;
        const a = nodes[p.from]!;
        const b = nodes[p.to]!;
        if (p.t >= 1) {
          b.glow = 1;
          // 届いた先から、ときどき次の枝へ伝わる
          if (Math.random() < 0.55) spawn(p.to);
          continue;
        }
        const x = a.x + (b.x - a.x) * p.t;
        const y = a.y + (b.y - a.y) * p.t;
        const tx = a.x + (b.x - a.x) * Math.max(0, p.t - 0.18);
        const ty = a.y + (b.y - a.y) * Math.max(0, p.t - 0.18);
        c.globalAlpha = 0.85;
        c.beginPath();
        c.moveTo(tx, ty);
        c.lineTo(x, y);
        c.stroke();
        c.fillRect(x - 1.5, y - 1.5, 3, 3);
        next.push(p);
      }
      pulses = next;
    }
    c.globalAlpha = 1;
    if (!still) raf = requestAnimationFrame(draw);
    else raf = 0;
  }

  const resume = () => {
    if (raf === 0) {
      last = 0;
      raf = requestAnimationFrame(draw);
    }
  };
  const ro = new ResizeObserver(() => {
    build();
    if (opts.still()) draw(performance.now());
    else resume();
  });
  ro.observe(canvas);
  build();
  resume();

  return {
    wake: resume,
    stop: () => {
      ro.disconnect();
      cancelAnimationFrame(raf);
      raf = 0;
    },
  };
}
