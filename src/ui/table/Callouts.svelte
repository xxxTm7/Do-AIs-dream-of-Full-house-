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
  {@const strong = c.kind !== 'call'}
  <div
    class="callout {c.kind} fx-{fx}"
    class:still={motionMs() === 0}
    style:left="{at.x}px"
    style:top="{at.y}px"
    role="status"
  >
    {#if strong && fx !== 'off'}<span class="glow" aria-hidden="true"></span>{/if}
    {#if (c.kind === 'yakuman' || (c.kind === 'win' && fx === 'standard')) && fx !== 'off'}
      <span class="particles" aria-hidden="true">
        {#each PARTICLES as p, i (i)}
          <span class="p" style:--dx="{p.dx}px" style:--dy="{p.dy}px" style:animation-delay="{p.delay}ms"
          ></span>
        {/each}
      </span>
    {/if}
    <span class="text">{c.text}</span>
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
    padding: 6px 22px 8px;
    border-radius: 12px;
    background: rgb(12 18 30 / 0.82);
    box-shadow: 0 0 0 1px rgb(255 255 255 / 0.14);
    font-family: var(--font-tile);
    font-size: 40px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--text);
    animation: pop 1100ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  }
  .riichi .text,
  .win .text,
  .yakuman .text {
    font-size: 52px;
    color: var(--accent);
    animation-duration: 1700ms;
  }
  .glow {
    position: absolute;
    width: 260px;
    height: 260px;
    border-radius: 50%;
    background: radial-gradient(circle, rgb(212 169 79 / 0.55), rgb(212 169 79 / 0) 65%);
    animation: glow 1700ms ease-out both;
  }
  .fx-subtle .glow {
    opacity: 0.55;
  }
  .particles {
    position: absolute;
    width: 0;
    height: 0;
  }
  .p {
    position: absolute;
    width: 6px;
    height: 6px;
    margin: -3px;
    border-radius: 50%;
    background: #f3d58c;
    animation: burst 1200ms cubic-bezier(0.1, 0.7, 0.3, 1) both;
  }
  .still .text,
  .still .glow,
  .still .p {
    animation-duration: 1ms;
  }
  @keyframes pop {
    0% {
      opacity: 0;
      transform: scale(0.86);
    }
    14% {
      opacity: 1;
      transform: scale(1);
    }
    80% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }
  @keyframes glow {
    0% {
      opacity: 0;
      transform: scale(0.6);
    }
    25% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      transform: scale(1.25);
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
