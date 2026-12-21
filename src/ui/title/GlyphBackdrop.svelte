<!--
  対局画面の背景（2026-12-20 まではタイトル画面の背景）: 文字の粒で描いた光（glyph-field.ts）に、影と粒子のノイズを重ねる。
  背景の写真・モデルを差し替えるときは image に画像の URL を渡す。
  layout="title" は見出しのある左側を暗くして細い線を引く。"game" は卓が読めるよう全体を一様に沈め、線は引かない。
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { startGlyphField, type GlyphFieldHandle } from './glyph-field';
  import { titleStill } from './title-motion.svelte';

  interface Props {
    /** 元にする画像の URL（省略時は漂う光の塊） */
    image?: string;
    /** 重ねる影と線の組み方 */
    layout?: 'title' | 'game';
  }
  let { image, layout = 'title' }: Props = $props();

  let canvas = $state<HTMLCanvasElement>();
  const still = $derived(titleStill());
  let field: GlyphFieldHandle | null = null;

  onMount(() => {
    if (!canvas) return;
    let img: HTMLImageElement | null = null;
    if (image) {
      img = new Image();
      img.decoding = 'async';
      img.src = image;
    }
    field = startGlyphField(canvas, { still: () => still, image: img });
    return () => field?.stop();
  });
  $effect(() => {
    if (!still) field?.wake();
  });
</script>

<div class="backdrop" class:game={layout === 'game'} aria-hidden="true">
  <canvas bind:this={canvas}></canvas>
  <div class="shade"></div>
  {#if layout === 'title'}<div class="lines"></div>{/if}
  <div class="grain"></div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    pointer-events: none;
  }
  canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  /* 見出しと文字を読みやすくするため、左側を暗く沈める */
  .shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      color-mix(in oklch, var(--paper-3) 78%, transparent) 0%,
      color-mix(in oklch, var(--paper-3) 55%, transparent) 38%,
      transparent 62%
    );
  }
  @media (max-width: 860px) {
    .shade {
      background: color-mix(in oklch, var(--paper-3) 45%, transparent);
    }
  }
  /* 対局画面: 卓と河を読みやすくするため全体を一様に沈める（画面幅によらない） */
  .backdrop.game .shade {
    background: color-mix(in oklch, var(--paper-3) 55%, transparent);
  }
  /* 画面を三つに割る細い縦線と、上下の横線 */
  .lines {
    position: absolute;
    inset: 0;
    background:
      linear-gradient(90deg, transparent calc(30% - 0.5px), var(--rule-2) 30%, transparent calc(30% + 0.5px)),
      linear-gradient(90deg, transparent calc(70% - 0.5px), var(--rule-2) 70%, transparent calc(70% + 0.5px)),
      linear-gradient(180deg, transparent 63px, var(--rule-2) 64px, transparent 65px),
      linear-gradient(0deg, transparent 63px, var(--rule-2) 64px, transparent 65px);
    opacity: 0.6;
  }
  /* 粒子のノイズ（SVG のノイズを data: URL で敷く。CSP の img-src data: の範囲） */
  .grain {
    position: absolute;
    inset: 0;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
    opacity: 0.09;
    mix-blend-mode: overlay;
  }
</style>
