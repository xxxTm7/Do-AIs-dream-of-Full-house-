<!--
  タイトル画面の背景: 牌が斜めの波で裏返り続けるループ動画（20 秒で 1 周）。色はデザインごとに違う（wave-*.mp4）。
  見出しを読みやすくするため、左側に地の色を重ねる。動画は scripts/title-video/ で作る。

  動画は fetch して Blob の URL で再生する。Cloudflare の静的アセットは Range 要求に 206 を返さず、
  Safari は Range に答えないサーバーの動画を再生できないことがあるため。CSP は media-src に blob: を足している。
  Blob で再生できないとき（CSP が古いままの配信など）は、動画の URL をそのまま使う。
  読み込み中と動きを減らす設定のときは、静止画（wave-*.jpg）を出す。
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { titleStill } from './title-motion.svelte';
  import { themeAssets } from '../theme/theme.svelte';

  let video = $state<HTMLVideoElement>();
  let src = $state<string>();
  let playing = $state(false);
  const { wave, still: poster } = themeAssets();
  const still = $derived(titleStill());

  onMount(() => {
    if (still) return;
    const ctrl = new AbortController();
    let url: string | undefined;
    fetch(wave, { signal: ctrl.signal })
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
  <img class="poster" src={poster} alt="" />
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
        if (src?.startsWith('blob:')) src = wave;
      }}
    ></video>
  {/if}
  <div class="shade"></div>
</div>

<style>
  /* 範囲（右の列と下の帯を空ける）は Title.svelte の --side・--band・--film に合わせる */
  .backdrop {
    position: fixed;
    inset: 0 var(--side) var(--band) var(--rail-w);
    overflow: hidden;
    pointer-events: none;
    background: var(--paper);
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
  .shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      100deg,
      color-mix(in srgb, var(--paper) 74%, transparent) 0 30%,
      transparent 78%
    );
  }
  @media (orientation: portrait) {
    .backdrop {
      position: absolute;
      inset: 0 0 auto;
      height: var(--film);
    }
  }
</style>
