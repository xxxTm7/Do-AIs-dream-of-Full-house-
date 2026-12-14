<script lang="ts">
  import type { Seat } from '../../engine/state';
  import { effectLevel, motionMs } from '../display.svelte';
  import type { Callout } from '../game/controller.svelte';

  interface Props {
    callouts: Callout[];
    posOf: (seat: Seat) => number;
  }
  let { callouts, posOf }: Props = $props();

  /** 卓（720×720）上の発声の位置: 下・右・上・左 */
  const AT = [
    { x: 360, y: 560 },
    { x: 590, y: 360 },
    { x: 360, y: 160 },
    { x: 130, y: 360 },
  ];
  const PARTICLES = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return { dx: Math.cos(a) * 90, dy: Math.sin(a) * 90, delay: (i % 3) * 60 };
  });
</script>

{#each callouts as c (c.id)}
  {@const at = AT[posOf(c.seat)] ?? AT[0]!}
  {@const fx = effectLevel()}
  {@const still = motionMs() === 0}
  {@const strong = c.kind !== 'call'}
  <div class="callout {c.kind} fx-{fx}" class:still style:left="{at.x}px" style:top="{at.y}px" role="status">
    {#if (c.kind === 'yakuman' || (c.kind === 'win' && fx === 'standard')) && fx !== 'off' && !still}
      <span class="particles" aria-hidden="true">
        {#each PARTICLES as p, i (i)}
          <span class="p" style:--dx="{p.dx}px" style:--dy="{p.dy}px" style:animation-delay="{p.delay}ms"
          ></span>
        {/each}
      </span>
    {/if}
    <span class="text">{c.text}</span>
    <!-- 立直・和了・役満: 寸法線のような細線が左から引かれる（役満は上下に 2 本） -->
    {#if strong && fx !== 'off'}
      <span class="dim below" aria-hidden="true"></span>
      {#if c.kind === 'yakuman'}<span class="dim above" aria-hidden="true"></span>{/if}
    {/if}
  </div>
{/each}

<style>
  .callout {
    position: absolute;
    z-index: 10;
    transform: translate(-50%, -50%);
    pointer-events: none;
    display: grid;
    place-items: center;
  }
  .text {
    position: relative;
    padding: 4px 22px 6px;
    border: var(--rule-hair) solid var(--rule);
    background: var(--paper-3);
    font-family: var(--font-display);
    font-size: 36px;
    font-weight: var(--display-weight);
    line-height: 1.2;
    white-space: nowrap;
    color: var(--ink);
    animation: pop 1100ms var(--ease-out) both;
  }
  .riichi .text,
  .win .text,
  .yakuman .text {
    font-size: 48px;
    animation-duration: 1700ms;
  }
  /* 和了・役満は塗りを反転する */
  .win .text,
  .yakuman .text {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--accent-ink);
  }
  .dim {
    position: absolute;
    left: -10px;
    right: -10px;
    height: var(--rule-hair);
    background: var(--ink);
    transform-origin: left center;
    animation: draw 1700ms var(--ease-out) both;
  }
  .dim.below {
    bottom: -12px;
  }
  .dim.above {
    top: -12px;
  }
  /* 両端の 45° の目盛り */
  .dim::before,
  .dim::after {
    content: '';
    position: absolute;
    top: -6px;
    width: var(--rule-hair);
    height: 13px;
    background: var(--ink);
    transform: rotate(45deg);
  }
  .dim::before {
    left: 0;
  }
  .dim::after {
    right: 0;
  }
  .particles {
    position: absolute;
    width: 0;
    height: 0;
  }
  .p {
    position: absolute;
    width: 5px;
    height: 5px;
    margin: -2.5px;
    background: var(--ink);
    animation: burst 1200ms var(--ease-out) both;
  }
  /* 動きを切っているときは、出たまま止めて表示する（消すのは controller の時間切れ） */
  .still .text,
  .still .dim {
    animation: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .text,
    .dim {
      animation: none;
    }
  }
  @keyframes pop {
    0% {
      opacity: 0;
      transform: scale(0.95);
    }
    12% {
      opacity: 1;
      transform: scale(1);
    }
    85% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }
  @keyframes draw {
    0%,
    8% {
      opacity: 1;
      transform: scaleX(0);
    }
    34% {
      transform: scaleX(1);
    }
    85% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: scaleX(1);
    }
  }
  @keyframes burst {
    0% {
      opacity: 0;
      transform: translate(0, 0) scale(0.6);
    }
    15% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: translate(var(--dx), var(--dy)) scale(1);
    }
  }
</style>
