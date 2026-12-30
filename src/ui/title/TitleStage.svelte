<!--
  タイトル画面の背景: 紙の壁と床、その上に手前から奥へ 1 列に立てた役満の 14 枚。
  しばらくすると、手前から順に牌が 1 回転して次の役満に替わる。牌を押すと、押した牌から両側へ順に回ってすぐに替わる。
  視点はゆっくり揺れ、ポインタに少しだけ付いて動く。置き場所は Title.svelte の --u・--stage-x・--stage-y で決まる。

  最初は静止画（hand-*.webp、背景は透明）を出し、three.js の準備ができたら同じ絵の canvas に差し替える。
  動きを減らす設定のときは、押されるまで静止画のままにする（three.js も読み込まない）。押されたら、回さずに絵だけを替える。
  WebGL が使えないときは静止画のままで、押すこともできない。
-->
<script lang="ts">
  import { onMount } from 'svelte';
  import { tileImageUrl } from '../table/tile-images';
  import { activeTheme, themeAssets } from '../theme/theme.svelte';
  import type { HandStage } from './gl/hand-stage';
  import { BOX, OUTLINE, ROW, tileAt } from './stage';
  import { OPENING, type TitleHand, titleHand, titleHands } from './title-hands';
  import { titleStill } from './title-motion.svelte';

  interface Props {
    /** 出ている役満が替わったとき（役の名前と、押して替えられるか） */
    onHand: (name: string, tappable: boolean) => void;
  }
  let { onHand }: Props = $props();

  const MAX_PIXELS = 2.6e6;
  const POINTS = OUTLINE.map(({ x, y }) => `${x} ${y}`).join(' ');
  const CLIP = `polygon(${OUTLINE.map(({ x, y }) => `${(100 * (x - BOX.x)) / BOX.w}% ${(100 * (y - BOX.y)) / BOX.h}%`).join(', ')})`;
  const { stage: palette, poster } = themeAssets();
  const opening = titleHand(OPENING[activeTheme()]);
  let canvas: HTMLCanvasElement;
  let stage: HandStage | null = null;
  /** canvas に絵が出ているか（出るまでは静止画） */
  let live = $state(false);

  /**
   * CSS の 1 px を何画素で描くか。彫りの縁の細い照りがぎざぎざに見えないよう、画素の粗い画面でも 2 倍で描いて縮める。
   * 牌の小さいスマホでは、奥の牌の細い線がつぶれないよう、画面の画素の数に合わせる。
   * 大きな画面では、描く画素が多くなりすぎない所で止める
   */
  function density(): number {
    const area = Math.max(1, canvas.clientWidth * canvas.clientHeight);
    return Math.min(Math.max(2, devicePixelRatio), Math.max(1, Math.sqrt(MAX_PIXELS / area)));
  }
  function fit(): void {
    stage?.resize(canvas.clientWidth, canvas.clientHeight, density());
  }
  // 白は絵柄がないので、画像を使わない
  const faces = (h: TitleHand) => ({ faces: h.faces.map((f) => (f === 'haku' ? null : tileImageUrl(f))) });

  let tappable = $state(true);
  /** 押して替えた役満の名前（読み上げ用） */
  let said = $state('');
  /** three.js の準備ができる前に押された牌 */
  let early: number | null = null;
  let pressed = false;
  let building = false;
  let gone = false;

  const observer = new ResizeObserver(fit);

  /** 静止画に戻し、押せないようにする */
  function giveUp(): void {
    if (gone) return;
    live = tappable = false;
    stage?.stop();
    onHand(opening.name, false);
  }

  async function build(): Promise<void> {
    building = true;
    const { createHandStage } = await import('./gl/hand-stage');
    if (gone) return;
    const hands = titleHands(opening);
    let coming = opening;
    const s = await createHandStage(canvas, palette, {
      first: faces(opening),
      next: () => faces((coming = hands.next().value)),
      onChange: () => {
        onHand(coming.name, true);
        if (pressed) said = coming.name;
        pressed = false;
      },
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
    if (!titleStill()) s.start();
    if (early !== null) s.change(early);
    live = true;
  }

  onMount(() => {
    onHand(opening.name, true);
    canvas.addEventListener('webglcontextlost', giveUp);
    if (!titleStill()) build().catch(giveUp);
    return () => {
      gone = true;
      observer.disconnect();
      canvas.removeEventListener('webglcontextlost', giveUp);
      stage?.dispose();
      stage = null;
    };
  });

  function tap(e: MouseEvent & { currentTarget: HTMLElement }): void {
    const area = e.currentTarget.getBoundingClientRect();
    // キーボードで押したときは手前から
    const i = e.detail === 0 ? 0 : tileAt(BOX.x + ((e.clientX - area.left) / area.width) * BOX.w);
    pressed = true;
    if (stage) stage.change(i);
    else {
      early = i;
      if (!building) build().catch(giveUp);
    }
  }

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
{#if tappable}
  <!-- 押せるのは牌の列の輪郭の中だけ。役の名前（Title.svelte の label）を押しても同じ -->
  <button id="next-hand" type="button" style:clip-path={CLIP} aria-label="次の役満" onclick={tap}>
    <svg viewBox="{BOX.x} {BOX.y} {BOX.w} {BOX.h}" aria-hidden="true"><polygon points={POINTS} /></svg>
  </button>
{/if}
<p class="said" role="status">{said}</p>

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
  .stage,
  button {
    position: fixed;
    left: var(--stage-x);
    top: var(--stage-y);
    width: calc(1010 * var(--u));
    height: calc(480 * var(--u));
  }
  .stage {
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
  /* 牌は画面の中身（見出しや戦績）の後ろにあるので、押す範囲だけを手前に置く */
  button {
    z-index: 1;
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
    user-select: none;
    -webkit-user-select: none;
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
    fill: none;
  }
  /* キーボードで選んだときの枠は、輪郭に沿って引く（外側の半分は clip-path で切れる） */
  button:focus-visible {
    outline: none;
  }
  button:focus-visible polygon {
    stroke: var(--focus);
    stroke-width: calc(2 * var(--rule-heavy));
    vector-effect: non-scaling-stroke;
  }
  .said {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: 0;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  /* スマホの縦では、収まらないときに画面がスクロールするので、中身と一緒に流れるようにする */
  @media (orientation: portrait) and (max-width: 760px) {
    .stage,
    button {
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
