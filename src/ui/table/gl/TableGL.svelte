<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import type { PlayerView } from '../../../engine/view';
  import { PERSPECTIVE_RATIO, TILT_DEG } from '../tilt';
  import { collectTiles, seatPos, stickLayout } from './collect';
  import type { TableScene } from './scene';

  interface Props {
    view: PlayerView;
    /** Board.svelte の盤面（平面の配置。牌の位置をここから読む）と、傾ける土台 */
    board: HTMLElement | undefined;
    stage: HTMLElement | undefined;
    /** 卓の一辺（傾ける前、CSS px） */
    size: number;
    /** WebGL が使えなかったとき */
    onFail: () => void;
  }
  let { view, board, stage, size, onFail }: Props = $props();

  let canvas: HTMLCanvasElement;
  let scene: TableScene | null = null;
  let disposed = false;
  let ro: ResizeObserver | null = null;

  function draw(): void {
    if (!scene || !board || !stage || disposed) return;
    const c = canvas.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const t = view.table;
    const sticks = stickLayout(t.riichiSticks, t.honba, seatPos(t.dealer, view.seat, view.rules.players));
    scene.update(collectTiles(board), sticks, {
      size,
      tiltDeg: TILT_DEG,
      perspective: size * PERSPECTIVE_RATIO,
      cx: s.left + s.width / 2 - c.left,
      cy: s.top + s.height / 2 - c.top,
    });
  }

  function resize(): void {
    if (!scene) return;
    scene.resize(canvas.clientWidth, canvas.clientHeight, globalThis.devicePixelRatio || 1);
    draw();
  }

  onMount(() => {
    // three.js は立体の卓を選んだときだけ読み込む
    void import('./scene')
      .then(({ createTableScene }) => {
        if (disposed) return;
        scene = createTableScene(canvas, draw);
        resize();
        ro = new ResizeObserver(resize);
        ro.observe(canvas);
      })
      .catch(() => onFail());
  });
  onDestroy(() => {
    disposed = true;
    ro?.disconnect();
    scene?.dispose();
  });

  // 盤面・大きさが変わったら、DOM の配置が終わってから描き直す
  $effect(() => {
    void view;
    void size;
    void board;
    void stage;
    void tick().then(draw);
  });
</script>

<canvas bind:this={canvas} class="gl" aria-hidden="true"></canvas>

<style>
  .gl {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
</style>
