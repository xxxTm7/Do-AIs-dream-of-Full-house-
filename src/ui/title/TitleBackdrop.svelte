<!--
  タイトル画面の背景: 牌が斜めの波で裏返り続けるループ動画（tile-wave.mp4、20 秒で 1 周）に、
  左側の影・細い線・粒子のノイズを重ねる。動画は scripts/title-video/ で作る。

  動画は fetch して Blob の URL で再生する。Cloudflare の静的アセットは Range 要求に 206 を返さず、
  Safari は Range に答えないサーバーの動画を再生できないことがあるため。CSP は media-src に blob: を足している。
  Blob で再生できないとき（CSP が古いままの配信など）は、動画の URL をそのまま使う。
  読み込み中と動きを減らす設定のときは、最初のコマの静止画（tile-wave.jpg）を出す。
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { titleStill } from './title-motion.svelte';
  import waveVideo from '../../assets/title/tile-wave.mp4';
  import wavePoster from '../../assets/title/tile-wave.jpg';

  let video = $state<HTMLVideoElement>();
  let src = $state<string>();
  let playing = $state(false);
  const still = $derived(titleStill());

  onMount(() => {
    if (still) return;
    const ctrl = new AbortController();
    let url: string | undefined;
    fetch(waveVideo, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        url = URL.createObjectURL(b);
        src = url;
      })
      .catch(() => {
        // 読めなければ静止画のまま
      });
    return () => {
      ctrl.abort();
      if (url) URL.revokeObjectURL(url);
    };
  });

  $effect(() => {
    if (!video || !src) return;
    if (still) video.pause();
    else video.play().catch(() => {});
  });
</script>

<div class="backdrop" aria-hidden="true">
  <img class="poster" src={wavePoster} alt="" />
  {#if src}
    <video
      bind:this={video}
      class:on={playing && !still}
      {src}
      muted
      loop
      playsinline
      autoplay
      disablepictureinpicture
      preload="auto"
      onplaying={() => (playing = true)}
      onerror={() => {
        if (src?.startsWith('blob:')) src = waveVideo;
      }}
    ></video>
  {/if}
  <div class="shade"></div>
  <div class="lines"></div>
  <div class="grain"></div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    pointer-events: none;
    background: var(--paper-3);
  }
  .poster,
  video {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  video {
    opacity: 0;
    transition: opacity 0.8s ease;
  }
  video.on {
    opacity: 1;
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
