<script lang="ts">
  import { onMount } from 'svelte';
  import { startDotWave, type DotWaveHandle } from './dot-wave';
  import { titleStill } from './title-motion.svelte';

  let canvas = $state<HTMLCanvasElement>();
  const still = $derived(titleStill());
  let wave: DotWaveHandle | null = null;

  onMount(() => {
    if (!canvas) return;
    wave = startDotWave(canvas, { still: () => still });
    return () => wave?.stop();
  });
  $effect(() => {
    if (!still) wave?.wake();
  });
</script>

<canvas bind:this={canvas} class="dots" aria-hidden="true"></canvas>

<style>
  /* 画面全体に敷き、スクロールしても動かさない */
  .dots {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    color: var(--ink);
    pointer-events: none;
  }
</style>
