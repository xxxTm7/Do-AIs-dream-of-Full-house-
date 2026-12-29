<script lang="ts">
  import { onMount } from 'svelte';
  import type { Seat, Transfer } from '../../engine/state';
  import type { PlayerView } from '../../engine/view';
  import { motionMs } from '../display.svelte';
  import { formatDelta, formatPoints, WIND_CHARS } from '../labels';
  import { flowFit, SMALL_FIT } from './flow-fit';

  /**
   * 局の精算の図。席を卓の並び（自分が下）に置き、払った人から受け取った人へ矢印を引く。
   * 矢印を 1 本ずつ描いてから、点数を前の値から新しい値へ数え上げる。
   */
  interface Props {
    view: PlayerView;
    deltas: number[];
    transfers: Transfer[];
    seatName: (seat: Seat) => string;
    /** 矢印を描き始めるまでの待ち（ms）。動きの設定による短縮は呼び出し側で済ませる */
    delay?: number;
    /** 大きく出すときの場所の寸法（px）。渡すと、その中に収まる最大の大きさで描く */
    area?: { w: number; h: number } | undefined;
  }
  let { view, deltas, transfers, seatName, delay = 0, area }: Props = $props();

  // 図の座標（viewBox W×H）。ノードは中心から幅 ±NW・高さ ±NH の箱
  const fit = $derived(area ? flowFit(area.w, area.h) : SMALL_FIT);
  const W = $derived(fit.w);
  const H = $derived(fit.h);
  const NW = $derived(fit.nodeW);
  const NH = $derived(fit.nodeH);
  const n = $derived(view.rules.players);

  /** 自分から見た位置（0=自分 下、1=下家 右、2=対面 上、3=上家 左。三麻の上家は左） */
  function posOf(seat: Seat): { x: number; y: number } {
    const rel = (seat - view.seat + n) % n;
    const side = n === 3 && rel === 2 ? 3 : rel;
    return [
      { x: W / 2, y: H - NH - 2 },
      { x: W - NW - 2, y: H / 2 },
      { x: W / 2, y: NH + 2 },
      { x: NW + 2, y: H / 2 },
    ][side]!;
  }

  type P = { x: number; y: number };
  /**
   * 供託の札の位置。三麻は空いている上（対面の位置）。
   * 四麻は受け取る人の隣の空いた隅（中央だと対面との矢印と重なるため）
   */
  const POT = $derived.by((): P => {
    if (n === 3) return { x: W / 2, y: NH + 2 };
    const inset = (fit.potStacked ? fit.potW : NW) + 2;
    const to = transfers.find((t) => t.from === 'pot')?.to;
    const side = to === undefined ? 0 : (to - view.seat + n) % n;
    const left = side === 0 || side === 3;
    const top = side === 2 || side === 3;
    return { x: left ? inset : W - inset, y: top ? NH + 2 : H - NH - 2 };
  });

  /** 箱の中心 c から点 toward へ向かう半直線が、箱（＋余白）の縁と交わる点 */
  function edge(c: P, toward: P, hw: number, hh: number, pad: number): P {
    const dx = toward.x - c.x;
    const dy = toward.y - c.y;
    const len = Math.hypot(dx, dy) || 1;
    const s = Math.min(hw / Math.abs(dx || 1e-9), hh / Math.abs(dy || 1e-9));
    return { x: c.x + dx * s + (dx / len) * pad, y: c.y + dy * s + (dy / len) * pad };
  }

  const arrows = $derived(
    transfers.map((t, i) => {
      const fromPot = t.from === 'pot';
      const a = fromPot ? POT : posOf(t.from as Seat);
      const b = posOf(t.to);
      // 少し曲げる。向きで曲がる側が決まるので、逆向きの矢印とも重ならない
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const bend = fromPot ? 0 : Math.min(26, len * (area ? 0.1 : 0.18));
      const c = { x: mx - (dy / len) * bend, y: my + (dx / len) * bend };
      const p0 = fromPot ? edge(a, c, fit.potW, fit.potH, 3) : edge(a, c, NW, NH, 3);
      const p1 = edge(b, c, NW, NH, 5);
      // 矢じり（終点の接線方向）
      const tx = p1.x - c.x;
      const ty = p1.y - c.y;
      const tl = Math.hypot(tx, ty) || 1;
      const ux = tx / tl;
      const uy = ty / tl;
      const head = [
        `${p1.x},${p1.y}`,
        `${p1.x - ux * 8 - uy * 4.5},${p1.y - uy * 8 + ux * 4.5}`,
        `${p1.x - ux * 8 + uy * 4.5},${p1.y - uy * 8 - ux * 4.5}`,
      ].join(' ');
      const d = `M ${p0.x} ${p0.y} Q ${c.x} ${c.y} ${p1.x} ${p1.y}`;
      // ラベルは曲線の中ほど。大きく出すときは札も大きいので、矢じりを隠さないよう払う側へ少し寄せる
      const q = area ? 0.46 : 0.5;
      const at = (a0: number, c0: number, b0: number): number =>
        (1 - q) ** 2 * a0 + 2 * q * (1 - q) * c0 + q ** 2 * b0;
      const lx = at(p0.x, c.x, p1.x);
      const ly = at(p0.y, c.y, p1.y);
      return { key: `${String(t.from)}-${t.to}`, i, d, head, lx, ly, amount: t.amount, fromPot };
    }),
  );
  const potAmount = $derived(transfers.find((t) => t.from === 'pot')?.amount ?? 0);
  const seats = $derived(Array.from({ length: n }, (_, i) => i as Seat));

  // 尺。動きの設定（短く・なし）と OS の「視差効果を減らす」に従う
  const k = motionMs(1000) / 1000;
  const STEP = 300;
  const DRAW = 560;
  const countStart = $derived(delay + (180 + Math.max(0, transfers.length - 1) * STEP + DRAW * 0.7) * k);
  /** 数え上げの尺。大きく出すときは目で追えるように長め */
  const COUNT = $derived(area ? 1000 : 700);

  /** 数え上げの進み具合（0→1） */
  let progress = $state(k === 0 ? 1 : 0);
  onMount(() => {
    if (k === 0) return;
    let raf = 0;
    const t0 = performance.now();
    const frame = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - t0 - countStart) / (COUNT * k)));
      progress = 1 - (1 - t) ** 3;
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  });

  const shown = (seat: Seat): number => {
    const after = view.scores[seat] ?? 0;
    const d = deltas[seat] ?? 0;
    return Math.round((after - d * (1 - progress)) / 100) * 100;
  };
  const windOf = (seat: Seat): string => WIND_CHARS[(seat - view.table.dealer + n) % n]!;
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
</script>

<figure
  class="flow"
  class:still={k === 0}
  class:large={area !== undefined}
  style:--k={k}
  style:--u={area ? `${fit.unit}px` : null}
  style:width={area ? `${W * fit.unit}px` : null}
  style:height={area ? `${H * fit.unit}px` : null}
  aria-label="点数の移動"
>
  <svg viewBox="0 0 {W} {H}" aria-hidden="true">
    {#each arrows as a (a.key)}
      <g class="arrow" class:pot={a.fromPot} style:--delay="{delay + (180 + a.i * STEP) * k}ms">
        <path class="line" d={a.d} pathLength="1" />
        <polygon class="head" points={a.head} />
        {#if k > 0}
          {@const begin = `${(delay + (180 + a.i * STEP) * k) / 1000}s`}
          {@const dur = `${(620 * k) / 1000}s`}
          <circle class="coin" r="3.2" opacity="0">
            <animateMotion
              path={a.d}
              {begin}
              {dur}
              fill="freeze"
              calcMode="spline"
              keySplines="0.4 0 0.2 1"
              keyTimes="0;1"
            />
            <animate
              attributeName="opacity"
              values="0;1;1;0"
              keyTimes="0;0.15;0.85;1"
              {begin}
              {dur}
              fill="freeze"
            />
          </circle>
        {/if}
      </g>
    {/each}
  </svg>

  {#if potAmount > 0}
    <div class="potbox" class:stacked={fit.potStacked} style:left={pct(POT.x, W)} style:top={pct(POT.y, H)}>
      供託 <b>{formatPoints(potAmount)}</b>
    </div>
  {/if}

  {#each seats as s (s)}
    {@const p = posOf(s)}
    {@const d = deltas[s] ?? 0}
    <div
      class="node"
      class:me={s === view.seat}
      class:gain={d > 0}
      class:loss={d < 0}
      style:left={pct(p.x, W)}
      style:top={pct(p.y, H)}
      style:width={pct(NW * 2, W)}
      style:height={pct(NH * 2, H)}
    >
      <span class="name"><span class="wind">{windOf(s)}</span>{seatName(s)}</span>
      <span class="score">{formatPoints(shown(s))}</span>
      <span class="delta">{formatDelta(d)}</span>
    </div>
  {/each}

  <!-- 供託からの矢印は短いので、金額は供託の札に書く -->
  {#each arrows.filter((a) => !a.fromPot) as a (a.key)}
    <span
      class="amount"
      style:left={pct(a.lx, W)}
      style:top={pct(a.ly, H)}
      style:--delay="{delay + (180 + a.i * STEP + DRAW * 0.55) * k}ms"
    >
      {formatPoints(a.amount)}
    </span>
  {/each}

  {#if transfers.length === 0}
    <p class="none">移動なし</p>
  {/if}

  <figcaption class="sr">
    {#each transfers as t, i (i)}
      {t.from === 'pot' ? '供託' : seatName(t.from)}から{seatName(t.to)}へ {formatPoints(t.amount)}点。
    {/each}
  </figcaption>
</figure>

<style>
  .flow {
    /* 席の箱の枠の太さ */
    --frame: 2px;
    position: relative;
    width: min(100%, 480px);
    aspect-ratio: 320 / 220;
    margin: 0 auto;
    container-type: inline-size;
    font-family: var(--font-figure);
  }
  svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
  }
  /* 矢印: 線を描き、矢じりを出し、粒が線に沿って流れる */
  .line {
    fill: none;
    stroke: var(--ink);
    stroke-opacity: 0.75;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-dasharray: 1;
    stroke-dashoffset: 1;
    /* 描き始めるまでは隠す（丸い線端が、終点に点として見えてしまうため） */
    opacity: 0;
    animation:
      appear 1ms linear var(--delay) forwards,
      draw calc(560ms * var(--k)) var(--ease-out) var(--delay) forwards;
  }
  .pot .line {
    stroke-dasharray: 0.04 0.035;
    stroke-dashoffset: 0;
    animation: appear calc(400ms * var(--k)) var(--ease-out) var(--delay) forwards;
  }
  .head {
    fill: var(--ink);
    opacity: 0;
    animation: appear calc(180ms * var(--k)) var(--ease-out) calc(var(--delay) + 460ms * var(--k)) forwards;
  }
  .coin {
    fill: var(--ink);
  }
  .still .line {
    stroke-dashoffset: 0;
    opacity: 1;
    animation: none;
  }
  .still .pot .line,
  .still .head {
    opacity: 1;
    animation: none;
  }

  .node,
  .potbox,
  .amount {
    position: absolute;
    translate: -50% -50%;
  }
  .node {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 1px;
    background: var(--surface);
    box-shadow: inset 0 0 0 var(--frame) color-mix(in srgb, var(--ink) 55%, transparent);
    line-height: 1.1;
  }
  .me {
    background: var(--surface-2);
    box-shadow: inset 0 0 0 var(--frame) var(--ink);
  }
  .name {
    font-family: var(--font-body);
    font-size: clamp(11px, 3.4cqi, 15px);
    color: var(--muted);
  }
  /* 自分の席は地が少し濃いので、名前も濃い字にする */
  .me .name {
    color: var(--ink);
  }
  .wind {
    margin-right: 4px;
    color: var(--ink-2);
  }
  .score {
    font-size: calc(clamp(15px, 6cqi, 28px) * var(--figure-scale));
    font-weight: var(--figure-weight);
    letter-spacing: var(--figure-tracking);
    color: var(--ink);
    font-variant-numeric: tabular-nums;
  }
  .delta {
    font-size: clamp(12px, 4cqi, 18px);
    font-weight: var(--figure-weight);
    color: var(--muted);
  }
  .gain .delta {
    color: var(--ink);
  }
  .potbox {
    padding: 2px 8px;
    font-family: var(--font-body);
    font-size: clamp(12px, 3.4cqi, 15px);
    color: var(--ink-2);
    box-shadow: inset 0 0 0 1px var(--rule-2);
    background: var(--paper-2);
    white-space: nowrap;
  }
  .potbox b {
    margin-left: 2px;
    font-family: var(--font-figure);
    font-weight: 500;
    color: var(--ink);
  }
  /* 金額: 塗りの札。線より手前に置く */
  .amount {
    padding: 1px 7px;
    background: var(--ink);
    color: var(--accent-ink);
    font-size: clamp(13px, 4.4cqi, 20px);
    font-weight: var(--figure-weight);
    white-space: nowrap;
    opacity: 0;
    animation: pop calc(320ms * var(--k)) var(--spring) var(--delay) forwards;
  }
  .still .amount {
    opacity: 1;
    animation: none;
  }
  .none {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% -50%;
    margin: 0;
    font-family: var(--font-body);
    font-size: 15px;
    color: var(--muted);
    white-space: nowrap;
  }
  /* 大きく出すとき。文字も図の単位（--u）で広げる */
  .large {
    --frame: max(2.5px, calc(1.3 * var(--u)));
    aspect-ratio: auto;
  }
  .large .node {
    gap: var(--u);
  }
  .large .name {
    font-size: max(11px, calc(10.5 * var(--u)));
  }
  .large .score {
    font-size: calc(20 * var(--u) * var(--figure-scale));
  }
  .large .delta {
    font-size: calc(13 * var(--u));
  }
  .large .potbox {
    padding: calc(1.5 * var(--u)) calc(6 * var(--u));
    font-size: max(12px, calc(10.5 * var(--u)));
  }
  .large .potbox.stacked {
    display: grid;
    justify-items: center;
    padding-inline: calc(5 * var(--u));
    line-height: 1.2;
  }
  .stacked b {
    margin: 0;
  }
  .large .amount {
    padding: calc(0.5 * var(--u)) calc(5 * var(--u));
    font-size: calc(14.5 * var(--u));
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  @keyframes draw {
    to {
      stroke-dashoffset: 0;
    }
  }
  @keyframes appear {
    to {
      opacity: 1;
    }
  }
  @keyframes pop {
    from {
      opacity: 0;
      scale: 0.8;
    }
    to {
      opacity: 1;
      scale: 1;
    }
  }
</style>
