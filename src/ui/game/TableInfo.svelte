<!-- 画面の左上に出す、対局の長さ（東風戦・半荘戦）と供託・積み棒と王牌。卓の中央と牌山から外に出して、卓の中を広く使う -->
<script lang="ts">
  import type { PlayerView } from '../../engine/view';
  import Tile from '../table/Tile.svelte';
  import { deadWallStacks } from '../table/wall-layout';
  import { lengthLabel } from '../labels';

  interface Props {
    view: PlayerView;
  }
  let { view }: Props = $props();

  const red = $derived(view.rules.redFives);
  const dead = $derived(deadWallStacks(view));
  const sticks = $derived([
    { kind: 'k1000', count: view.table.riichiSticks, label: '供託' },
    { kind: 'k100', count: view.table.honba, label: '積み棒' },
  ]);
</script>

<div class="info">
  <p class="length">{lengthLabel(view.rules.length)}</p>
  <div class="body">
    <!-- 供託（千点棒）と積み棒（百点棒）: 棒の形と本数で見せる。0 本は薄く -->
    <div class="sticks">
      {#each sticks as st (st.kind)}
        <span
          class="pile"
          class:zero={st.count === 0}
          aria-label="{st.label} {st.count}本"
          title="{st.label} {st.count}本"
        >
          <span class="bar {st.kind}" aria-hidden="true"></span>
          {#key st.count}<span class="count">{st.count}</span>{/key}
        </span>
      {/each}
    </div>
    {#if dead.length > 0}
      <!-- 王牌: 2 段の幢を上段だけ見せ、下段は縁で表す。ドラ表示牌は表向き -->
      <div
        class="dead"
        role="img"
        aria-label="ドラ表示牌 {view.round?.doraIndicators.length ?? 0}枚"
        title="王牌"
      >
        {#each dead as s, i (i)}
          <span class="stack" class:open={s.indicator !== null}>
            <Tile tile={s.indicator} {red} plain />
          </span>
        {/each}
      </div>
    {/if}
  </div>
</div>

<style>
  .info {
    display: grid;
    gap: 10px;
    justify-items: start;
    /* 地も枠も置かず、左に細い縦線だけ */
    padding: 4px 0 6px 12px;
    border-left: 1px solid oklch(100% 0 0 / 0.4);
  }
  /* 東風戦・半荘戦。画面の大きさによらず読める大きさで、字間を広げる */
  .length {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: 0.32em;
    color: var(--ink);
  }
  .body {
    display: grid;
    gap: 10px;
    justify-items: start;
  }
  .sticks {
    display: flex;
    gap: 16px;
  }
  .pile {
    display: flex;
    align-items: center;
    gap: 8px;
    transition: opacity var(--dur-short) var(--ease-out);
  }
  .pile.zero {
    opacity: 0.35;
  }
  /* 点棒: 白い棒。千点棒は中央に赤い点 1 つ、百点棒は黒い点を 2 列 */
  .bar {
    position: relative;
    width: 44px;
    height: 8px;
    border-radius: 2px;
    background: var(--ink);
  }
  .k1000::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: 5px;
    height: 5px;
    margin: -2.5px 0 0 -2.5px;
    border-radius: 50%;
    background: oklch(58% 0.2 25);
  }
  .k100 {
    padding: 0 12px;
    background:
      radial-gradient(circle, var(--accent-ink) 1.1px, transparent 1.5px) 3px 0 / 4.5px 4px repeat,
      var(--ink);
    background-clip: content-box, border-box;
  }
  .count {
    min-width: 1.2em;
    font-family: var(--font-figure);
    font-size: 18px;
    font-weight: 500;
    line-height: 1;
    color: var(--ink);
    animation: bump 0.45s var(--spring);
  }
  .zero .count {
    animation: none;
  }
  @keyframes bump {
    from {
      scale: 1.5;
    }
  }
  .dead {
    --tile-w: var(--dead-w, 24px);
    display: flex;
    gap: 1px;
    /* 下段の牌の縁 */
    padding-bottom: calc(var(--tile-w) * 0.2);
  }
  .stack {
    position: relative;
    display: flex;
  }
  .stack::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: calc(var(--tile-w) * -0.2);
    height: calc(var(--tile-w) * 0.2);
    z-index: -1;
    border-radius: 0 0 3px 3px;
    background: var(--tile-back-side);
  }
  .stack:not(.open) {
    opacity: 0.85;
  }
  @media (prefers-reduced-motion: reduce) {
    .count {
      animation: none;
    }
  }
</style>
