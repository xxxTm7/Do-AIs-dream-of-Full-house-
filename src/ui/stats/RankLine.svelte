<script lang="ts">
  import type { GameRecord } from '../../storage/stats';
  import { motionMs } from '../display.svelte';

  /**
   * 順位の推移の折れ線グラフ。縦軸は順位（1 位が上）、横軸は対局の順。
   * 点の色はドーナツと同じ順位の色。直近 5 局の平均順位を破線で重ねる（同じ順位の軸なので軸は 1 本）。
   * 指・ポインタの位置に縦の線を引き、その対局の順位・ポイント・日時を出す
   */
  interface Props {
    records: GameRecord[];
    players: 3 | 4;
    /** 何局目から数えるか（表示している最初の対局の通し番号） */
    firstNo: number;
  }
  let { records, players, firstNo }: Props = $props();

  let w = $state(0);
  let h = $state(0);
  const PAD = { l: 44, r: 16, t: 14, b: 30 };
  const iw = $derived(Math.max(0, w - PAD.l - PAD.r));
  const ih = $derived(Math.max(0, h - PAD.t - PAD.b));

  const x = (i: number) => PAD.l + (records.length <= 1 ? iw / 2 : (i / (records.length - 1)) * iw);
  const y = (rank1: number) => PAD.t + ((rank1 - 1) / (players - 1)) * ih;

  const linePath = $derived(
    records.map((r, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(r.rank + 1).toFixed(1)}`).join(' '),
  );
  /** 直近 5 局の平均順位（5 局に満たない最初の部分は、それまでの平均） */
  const avgPath = $derived.by(() => {
    if (records.length < 3) return '';
    return records
      .map((_, i) => {
        const from = Math.max(0, i - 4);
        const win = records.slice(from, i + 1);
        const v = win.reduce((a, r) => a + r.rank + 1, 0) / win.length;
        return `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
      })
      .join(' ');
  });

  // 横軸の目盛り: 5〜6 本程度
  const ticks = $derived.by(() => {
    const n = records.length;
    if (n === 0) return [];
    const step = Math.max(1, Math.ceil(n / 6 / 5) * 5);
    const out: number[] = [];
    for (let i = 0; i < n; i += step) out.push(i);
    if (out.at(-1) !== n - 1) out.push(n - 1);
    return out;
  });

  let hover = $state<number | null>(null);
  function pick(e: PointerEvent) {
    const svg = e.currentTarget as SVGSVGElement;
    const r = svg.getBoundingClientRect();
    const px = e.clientX - r.left;
    if (records.length === 0) return;
    const t = records.length <= 1 ? 0 : (px - PAD.l) / iw;
    hover = Math.min(records.length - 1, Math.max(0, Math.round(t * (records.length - 1))));
  }

  const k = motionMs(1000) / 1000;
  const fmtPt = (p: number) => `${p > 0 ? '+' : ''}${p.toFixed(1)}`;
  const fmtDate = (ms: number) =>
    new Date(ms).toLocaleString('ja-JP', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  const tipLeft = $derived(hover === null ? 0 : x(hover));
</script>

<div class="line" class:still={k === 0} style:--k={k} bind:clientWidth={w} bind:clientHeight={h}>
  {#if w > 0 && h > 0}
    <svg
      width={w}
      height={h}
      role="img"
      aria-label="順位の推移（直近 {records.length} 局）"
      onpointermove={pick}
      onpointerdown={pick}
      onpointerleave={(e) => e.pointerType === 'mouse' && (hover = null)}
    >
      <!-- 順位の目盛り（控えめな横線） -->
      {#each Array.from({ length: players }, (_, i) => i + 1) as rk (rk)}
        <line class="grid" x1={PAD.l} x2={w - PAD.r} y1={y(rk)} y2={y(rk)} />
        <text class="axis" x={PAD.l - 10} y={y(rk)} dy="0.35em" text-anchor="end">{rk}位</text>
      {/each}
      {#each ticks as i (i)}
        <text class="axis" x={x(i)} y={h - 8} text-anchor="middle">{firstNo + i}</text>
      {/each}

      {#if avgPath}<path class="avg" d={avgPath} />{/if}
      <path class="path" d={linePath} pathLength="1" />
      {#each records as r, i (i)}
        <circle
          class="dot"
          class:on={hover === i}
          cx={x(i)}
          cy={y(r.rank + 1)}
          r={records.length > 60 ? 3 : 4.5}
          style:fill="var(--rank-{r.rank + 1})"
          style:--delay="{(200 + (i / Math.max(1, records.length)) * 700) * k}ms"
        />
      {/each}
      {#if hover !== null}
        <line class="cross" x1={x(hover)} x2={x(hover)} y1={PAD.t - 6} y2={PAD.t + ih + 6} />
      {/if}
    </svg>
    {#if hover !== null}
      {@const r = records[hover]!}
      <div class="tip" class:flip={tipLeft > w - 170} style:left="{tipLeft}px" style:top="{PAD.t}px">
        <span class="no">{firstNo + hover}局目 · {fmtDate(r.at)}</span>
        <span><strong>{r.rank + 1}位</strong> <span class="pt">{fmtPt(r.points)}</span></span>
      </div>
    {/if}
  {/if}
</div>

<style>
  .line {
    position: relative;
    width: 100%;
    height: 100%;
    min-height: 200px;
  }
  svg {
    position: absolute;
    inset: 0;
    overflow: visible;
    touch-action: pan-y;
  }
  .grid {
    stroke: var(--rule-2);
    stroke-width: 1;
  }
  .axis {
    fill: var(--muted);
    font-family: var(--font-figure);
    font-size: 11px;
  }
  .path {
    fill: none;
    stroke: var(--ink);
    stroke-opacity: 0.85;
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
    stroke-dasharray: 1;
    stroke-dashoffset: 0;
    animation: draw calc(900ms * var(--k)) var(--ease-out) 120ms backwards;
  }
  .avg {
    fill: none;
    stroke: var(--ink-2);
    stroke-opacity: 0.6;
    stroke-width: 1.5;
    stroke-dasharray: 5 5;
  }
  /* 点は線の上に 2px の地の色の縁を付けて重ねる */
  .dot {
    stroke: var(--paper-2);
    stroke-width: 2;
    animation: pop calc(260ms * var(--k)) var(--spring) var(--delay) backwards;
    transform-box: fill-box;
    transform-origin: center;
  }
  .dot.on {
    stroke: var(--ink);
  }
  .still .path,
  .still .dot {
    animation: none;
  }
  .cross {
    stroke: var(--ink);
    stroke-opacity: 0.35;
    stroke-width: 1;
  }
  .tip {
    position: absolute;
    translate: 12px 0;
    display: grid;
    gap: 2px;
    padding: 8px 12px;
    border-radius: 12px;
    background: var(--ink);
    color: var(--accent-ink);
    font-size: 12px;
    white-space: nowrap;
    pointer-events: none;
    box-shadow: var(--shadow);
  }
  .tip.flip {
    translate: calc(-100% - 12px) 0;
  }
  .tip strong {
    font-size: 16px;
    font-weight: 600;
  }
  .no {
    opacity: 0.7;
  }
  .pt {
    margin-left: 6px;
    font-family: var(--font-figure);
    font-weight: 500;
  }
  @keyframes draw {
    from {
      stroke-dashoffset: 1;
    }
  }
  @keyframes pop {
    from {
      opacity: 0;
      scale: 0.4;
    }
  }
</style>
