<script lang="ts">
  import { motionMs } from '../display.svelte';

  /**
   * 順位の分布のドーナツグラフ。順位は順序のある量なので、1 色の明るさで並べる（1 位が最も明るい）。
   * 中央に平均順位。凡例に回数と割合を出すので、色だけに頼らない
   */
  interface Props {
    ranks: number[];
  }
  let { ranks }: Props = $props();

  const total = $derived(ranks.reduce((a, b) => a + b, 0));
  const avg = $derived(total === 0 ? null : ranks.reduce((a, c, i) => a + c * (i + 1), 0) / total);

  const R = 80;
  const C = 2 * Math.PI * R;
  // 区切りの隙間（円周上の長さ）。1 つしかないときは付けない
  const GAP = 3;

  const segments = $derived.by(() => {
    const nonZero = ranks.filter((c) => c > 0).length;
    let start = 0;
    return ranks.map((count, i) => {
      const len = total === 0 ? 0 : (count / total) * C;
      const seg = {
        i,
        count,
        share: total === 0 ? 0 : count / total,
        start,
        len: nonZero > 1 ? Math.max(0, len - GAP) : len,
      };
      start += len;
      return seg;
    });
  });

  const k = motionMs(1000) / 1000;
  let hover = $state<number | null>(null);
  // マウスはかざすと強調、タッチはタップで切り替える（タッチの enter/leave は残り続けるため使わない）
  const enter = (e: PointerEvent, i: number) => {
    if (e.pointerType !== 'touch') hover = i;
  };
  const leave = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') hover = null;
  };
  const toggle = (i: number) => (hover = hover === i ? null : i);
  const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
</script>

<div class="donut" class:still={k === 0} style:--k={k}>
  <div class="ring">
    <svg viewBox="0 0 200 200" role="img" aria-label="順位の分布">
      <circle class="track" cx="100" cy="100" r={R} />
      {#each segments as s (s.i)}
        {#if s.len > 0}
          <!-- 12 時の位置から時計回り。stroke-dasharray で弧を描く -->
          <circle
            role="presentation"
            class="seg"
            class:dim={hover !== null && hover !== s.i}
            cx="100"
            cy="100"
            r={R}
            style:stroke="var(--rank-{s.i + 1})"
            style:stroke-dasharray="{s.len}
            {C}"
            style:stroke-dashoffset={-s.start}
            style:--delay="{(120 + s.i * 140) * k}ms"
            onpointerenter={(e) => enter(e, s.i)}
            onpointerleave={leave}
            onclick={() => toggle(s.i)}
          />
        {/if}
      {/each}
    </svg>
    <div class="center">
      {#if hover !== null}
        <span class="label">{hover + 1}位</span>
        <strong>{pct(segments[hover]!.share)}</strong>
        <span class="label">{segments[hover]!.count}回</span>
      {:else}
        <span class="label">平均順位</span>
        <strong>{avg === null ? '—' : avg.toFixed(2)}</strong>
        <span class="label">{total}局</span>
      {/if}
    </div>
  </div>
  <ul class="legend">
    {#each segments as s (s.i)}
      <li class:dim={hover !== null && hover !== s.i}>
        <button
          type="button"
          class="item"
          aria-pressed={hover === s.i}
          onpointerenter={(e) => enter(e, s.i)}
          onpointerleave={leave}
          onclick={() => toggle(s.i)}
        >
          <span class="swatch" style:background="var(--rank-{s.i + 1})"></span>
          <span class="name">{s.i + 1}位</span>
          <span class="count">{s.count}回</span>
          <span class="share">{pct(s.share)}</span>
        </button>
      </li>
    {/each}
  </ul>
</div>

<style>
  .donut {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    justify-items: center;
    align-content: center;
    gap: 18px;
    height: 100%;
  }
  .ring {
    position: relative;
    width: min(100%, 260px);
    aspect-ratio: 1;
  }
  svg {
    width: 100%;
    height: 100%;
    rotate: -90deg;
  }
  circle {
    fill: none;
    stroke-width: 26;
  }
  .track {
    stroke: var(--surface);
  }
  .seg {
    stroke-linecap: butt;
    cursor: default;
    transition: opacity var(--dur-short) var(--ease-out);
    animation: sweep calc(700ms * var(--k)) var(--ease-out) var(--delay) backwards;
  }
  .still .seg {
    animation: none;
  }
  .dim {
    opacity: 0.35;
  }
  .center {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 2px;
    pointer-events: none;
  }
  .center strong {
    font-family: var(--font-figure);
    font-size: clamp(30px, 4vw, 42px);
    font-weight: var(--figure-weight);
    letter-spacing: var(--figure-tracking);
  }
  .label {
    font-size: 12px;
    color: var(--muted);
  }
  .legend {
    display: grid;
    gap: 2px;
    width: min(100%, 300px);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .legend li {
    border-top: var(--rule-hair) solid var(--rule-2);
    transition: opacity var(--dur-short) var(--ease-out);
  }
  .item {
    display: grid;
    grid-template-columns: 12px 3em 1fr auto;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 40px;
    padding: 6px 4px;
    border: 0;
    background: none;
    text-align: left;
    cursor: pointer;
  }
  .swatch {
    width: 12px;
    height: 12px;
  }
  .count,
  .share {
    font-family: var(--font-figure);
    font-weight: var(--figure-weight);
    text-align: right;
  }
  .share {
    min-width: 4.5em;
    color: var(--ink-2);
  }
  @keyframes sweep {
    from {
      stroke-dasharray: 0 var(--c, 600);
    }
  }
</style>
