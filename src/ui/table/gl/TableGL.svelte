<script lang="ts">
  import { onDestroy, onMount, tick } from 'svelte';
  import type { PlayerView } from '../../../engine/view';
  import { PERSPECTIVE_RATIO, TILT_DEG } from '../tilt';
  import { collectTiles, riichiSticks, seatPos, stickLayout, type TileSpec } from './collect';
  import { computeMotions, roundKey, sameRound } from '../board-motion';
  import { handOrigins, stageGeometry } from '../hand-origins';
  import { boardTiming } from '../../motion';
  import { themeAssets } from '../../theme/theme.svelte';
  import type { TableScene } from './scene';

  interface Props {
    view: PlayerView;
    /** Board.svelte の盤面（平面の配置。牌の位置をここから読む）と、傾ける土台 */
    board: HTMLElement | undefined;
    stage: HTMLElement | undefined;
    /** 卓の一辺（傾ける前、CSS px） */
    size: number;
    /** 牌の絵まで揃った卓を描いたとき（描く準備に時間がかかる） */
    onDrawn: () => void;
    /** WebGL が使えなかったとき */
    onFail: () => void;
  }
  let { view, board, stage, size, onDrawn, onFail }: Props = $props();

  let canvas: HTMLCanvasElement;
  let scene: TableScene | null = null;
  let disposed = false;
  let ro: ResizeObserver | null = null;
  /** 前に描いた盤面（牌の動きは前の盤面との差で決める） */
  let prevTiles: TileSpec[] = [];
  let prevRound = '';

  function draw(): void {
    if (!scene || !board || !stage || disposed) return;
    const c = canvas.getBoundingClientRect();
    const s = stage.getBoundingClientRect();
    const t = view.table;
    const n = view.rules.players;
    const seats = Array.from({ length: n }, (_, i) => i);
    // 今の局でリーチした人の千点棒はリー棒置き場に、前の局から持ち越した供託は親の手前右に置く
    const declared = seats.filter((seat) => view.round?.players[seat]?.riichi === true);
    const inSlots = riichiSticks(
      declared.map((seat) => seatPos(seat, view.seat, n)),
      t.riichiSticks,
    );
    const sticks = [
      ...inSlots,
      ...stickLayout(t.riichiSticks - inSlots.length, t.honba, seatPos(t.dealer, view.seat, n)),
    ];
    const slots = seats.map((seat) => seatPos(seat, view.seat, n));
    const tiles = collectTiles(board);
    const round = roundKey(view);
    const motions = computeMotions(
      prevTiles,
      tiles,
      view.seat,
      handOrigins(stageGeometry(stage, size, true), view.seat),
      boardTiming(),
      Math.random,
      sameRound(prevRound, round),
    );
    prevTiles = tiles;
    prevRound = round;
    scene.update(
      tiles,
      sticks,
      slots,
      {
        size,
        tiltDeg: TILT_DEG,
        perspective: size * PERSPECTIVE_RATIO,
        cx: s.left + s.width / 2 - c.left,
        cy: s.top + s.height / 2 - c.top,
      },
      motions,
    );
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
        scene = createTableScene(canvas, themeAssets().table, () => {
          draw();
          onDrawn();
        });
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
