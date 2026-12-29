<!--
  タイトル画面の背景: 紙の壁と床、その上に手前から奥へ 1 列に立てた役満の 14 枚。
  しばらくすると、手前から順に牌が 1 回転して次の役満に替わる。視点はゆっくり揺れ、ポインタに少しだけ付いて動く。
  置き場所は Title.svelte の --u・--stage-x・--stage-y で決まる。

  最初は静止画（hand-*.webp、背景は透明）を出し、three.js の準備ができたら同じ絵の canvas に差し替える。
  動きを減らす設定のときと WebGL が使えないときは、静止画のままにする（three.js も読み込まない）。
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { tileImageUrl } from '../table/tile-images';
  import { activeTheme, themeAssets } from '../theme/theme.svelte';
  import type { HandStage } from './gl/hand-stage';
  import { BOX, ROW } from './stage';
  import { OPENING, type TitleHand, titleHand, titleHands } from './title-hands';
  import { titleStill } from './title-motion.svelte';

  interface Props {
    /** 出ている役満が替わったとき（役の名前） */
    onHand: (name: string) => void;
  }
  let { onHand }: Props = $props();

  const MAX_PIXELS = 2.6e6;
  const { stage: palette, poster } = themeAssets();
  const opening = titleHand(OPENING[activeTheme()]);
  let canvas: HTMLCanvasElement;
  let stage: HandStage | null = null;
  /** canvas に絵が出ているか（出るまでは静止画） */
  let live = $state(false);

  /**
   * CSS の 1 px を何画素で描くか。彫りの縁の細い照りがぎざぎざに見えないよう、画素の粗い画面でも 2 倍で描いて縮める。
   * 大きな画面では、描く画素が多くなりすぎない所で止める
   */
  function density(): number {
    const area = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    return Math.min(2, Math.max(1, Math.sqrt(MAX_PIXELS / area)));
  }
  function fit(): void {
    stage?.resize(canvas.clientWidth, canvas.clientHeight, density());
  }
  // 白は絵柄がないので、画像を使わない
  const faces = (h: TitleHand) => ({ faces: h.faces.map((f) => (f === 'haku' ? null : tileImageUrl(f))) });

  onMount(() => {
    onHand(opening.name);
    if (titleStill()) return;
    let gone = false;
    const observer = new ResizeObserver(fit);
    const giveUp = () => {
      live = false;
      stage?.stop();
    };
    canvas.addEventListener('webglcontextlost', giveUp);

    async function build(): Promise<void> {
      const { createHandStage } = await import('./gl/hand-stage');
      if (gone) return;
      const hands = titleHands();
      let coming = opening;
      const s = await createHandStage(canvas, palette, {
        first: faces(opening),
        next: () => faces((coming = hands.next().value)),
        onTurn: () => onHand(coming.name),
        // 表の絵は、画面に出る手前の牌の幅に合わせた大きさで作る
        facePx: Math.min(512, (canvas.clientWidth / BOX.w) * ROW.scale * density()),
      });
      if (gone) {
        s.dispose();
        return;
      }
      stage = s;
      observer.observe(canvas);
      fit();
      s.start();
      live = true;
    }
    build().catch(() => {
      // 立体で描けなければ静止画のまま
    });

    return () => {
      gone = true;
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', giveUp);
      stage?.dispose();
      stage = null;
    };
  });

  function follow(e: PointerEvent): void {
    if (e.pointerType !== 'mouse') return;
    stage?.point((e.clientX / innerWidth) * 2 - 1, (e.clientY / innerHeight) * 2 - 1);
  }
</script>

<svelte:window onpointermove={follow} />
<svelte:document onmouseleave={() => stage?.point(0, 0)} />

<div class="room" aria-hidden="true"></div>
<div class="stage" aria-hidden="true">
  <img class:off={live} src={poster} alt="" fetchpriority="high" />
  <canvas bind:this={canvas} class:on={live}></canvas>
</div>

<style>
  /*
   * 壁と床。牌の表が右を向いているので、この画面だけ明かりは右上に置く（ほかの画面の地は theme.css の body::before）。
   * 床は、壁とのつなぎ目に明かりがたまり、手前へ少し暗くなる
   */
  .room {
    position: fixed;
    inset: 0;
    background:
      url('../../assets/paper/grain.png') 0 0 / 128px 128px,
      linear-gradient(
        to bottom,
        transparent calc(var(--stage-y) + 20 * var(--u)),
        var(--lit) calc(var(--stage-y) + 120 * var(--u)),
        transparent calc(var(--stage-y) + 200 * var(--u)),
        var(--floor-shade) calc(var(--stage-y) + 480 * var(--u))
      ),
      radial-gradient(80% 78% at 58% 4%, var(--lit), transparent 72%),
      radial-gradient(125% 118% at 58% 20%, transparent 40%, var(--shade) 100%),
      var(--paper);
    pointer-events: none;
  }
  /* 構図の BOX（stage.ts）の範囲 */
  .stage {
    position: fixed;
    left: var(--stage-x);
    top: var(--stage-y);
    width: calc(1010 * var(--u));
    height: calc(480 * var(--u));
    pointer-events: none;
    animation: appear 1.1s ease-out both;
  }
  img,
  canvas {
    position: absolute;
    inset: 0;
    display: block;
    width: 100%;
    height: 100%;
  }
  img.off,
  canvas:not(.on) {
    visibility: hidden;
  }
  /* スマホの縦では、収まらないときに画面がスクロールするので、中身と一緒に流れるようにする */
  @media (orientation: portrait) and (max-width: 760px) {
    .stage {
      position: absolute;
    }
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stage {
      animation: none;
    }
  }
</style>
