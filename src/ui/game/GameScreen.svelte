<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import type { PlayerAction } from '../../engine/actions';
  import type { TileId } from '../../engine/tile';
  import Board from '../table/Board.svelte';
  import ActionBar from './ActionBar.svelte';
  import type { GameController } from './controller.svelte';
  import HandBar from './HandBar.svelte';
  import ResultOverlay from './ResultOverlay.svelte';
  import AssistLine from './AssistLine.svelte';
  import AutoToggles from './AutoToggles.svelte';
  import TableInfo from './TableInfo.svelte';
  import { deadWallSize } from '../../engine/wall';
  import { doraKindOf } from '../../engine/hand/dora';
  import { setDoraContext } from '../table/dora-context';
  import { waitInfo } from './assist';
  import { display } from '../display.svelte';
  import { WIND_CHARS } from '../labels';
  import { tiltFit, tiltShape } from '../table/tilt';
  import TableGL from '../table/gl/TableGL.svelte';
  import GlyphBackdrop from '../title/GlyphBackdrop.svelte';
  import tablePhoto from '../../assets/title/table.jpg';

  interface Props {
    ctrl: GameController;
    onExit: () => void;
    /** 終局後、残した牌譜の検討を開く */
    onReview?: (id: string) => void;
  }
  let { ctrl, onExit, onReview }: Props = $props();

  const view = $derived(ctrl.view);
  const doraKinds = $derived(
    new Set(view.round?.doraIndicators.map((i) => doraKindOf(i, view.rules.players)) ?? []),
  );
  setDoraContext({ isDoraKind: (k) => doraKinds.has(k) });
  const legal = $derived(ctrl.prompt?.legal ?? []);
  /** 背景の大きな局の文字（東1 など）と、縁の小さな注記 */
  const WIND_EN = ['EAST', 'SOUTH', 'WEST', 'NORTH'] as const;
  const giant = $derived(`${WIND_CHARS[view.table.roundWind]}${view.table.roundNumber + 1}`);
  const edgeNote = $derived(
    `${view.rules.length === 'tonpuu' ? 'TONPUU' : 'HANCHAN'} / ${WIND_EN[view.table.roundWind]} ${view.table.roundNumber + 1} / HONBA ${view.table.honba}`,
  );
  let riichiMode = $state(false);
  let preview = $state<TileId | null>(null);
  const assist = $derived.by(() => {
    if (!display.showWaits || !view.round) return null;
    const hasDrawn = view.round.myDrawn !== null || view.round.myHand.length % 3 === 2;
    if (hasDrawn) return preview === null ? null : waitInfo(view, preview);
    return waitInfo(view);
  });
  $effect(() => {
    void ctrl.prompt;
    riichiMode = false;
  });

  let areaW = $state(0);
  let areaH = $state(0);
  let autosH = $state(0);
  let infoH = $state(0);
  // 縦長の画面では、上に自動操作と供託・王牌を並べ、卓はその下（手牌の側）に寄せる
  const portraitQuery = typeof matchMedia !== 'undefined' ? matchMedia('(orientation: portrait)') : null;
  let portrait = $state(portraitQuery?.matches ?? false);
  $effect(() => {
    if (!portraitQuery) return;
    const on = () => (portrait = portraitQuery.matches);
    portraitQuery.addEventListener('change', on);
    return () => portraitQuery.removeEventListener('change', on);
  });
  const infoTop = $derived(portrait ? 4 + autosH + 6 : 0);
  const reserve = $derived(portrait ? infoTop + infoH + 6 : 0);
  const tilt = $derived(display.table === 'tilt');
  /** 立体の卓は WebGL で描く。使えない端末では CSS の立体に戻す */
  let glFailed = $state(false);
  const gl = $derived(tilt && !glFailed);
  let boardEl = $state<HTMLElement>();
  let stageEl = $state<HTMLElement>();
  // 立体の卓は奥へ倒す分だけ低く見えるので、同じ場所により大きな卓が入る
  const boardSize = $derived(
    Math.max(240, tilt ? tiltFit(areaW - 8, areaH - reserve - 8) : Math.min(areaW, areaH - reserve) - 8),
  );
  /** 王牌の牌の幅。横長は卓の左の余白、縦長は画面の幅に収める */
  const deadW = $derived.by(() => {
    const stacks = deadWallSize(view.rules) / 2;
    const boardW = tilt ? boardSize * tiltShape().nearWidth : boardSize;
    const room = portrait ? areaW - 16 - 24 - 190 : (areaW - boardW) / 2 - 16 - 24;
    return Math.max(14, Math.min(portrait ? 26 : 30, Math.floor(room / stacks) - 1));
  });

  function act(a: PlayerAction) {
    riichiMode = false;
    preview = null;
    ctrl.choose(a);
  }
  function discard(tile: TileId, riichi: boolean) {
    act(riichi ? { type: 'discard', tile, riichi: true } : { type: 'discard', tile });
  }

  onMount(() => {
    void ctrl.start();
  });
  onDestroy(() => ctrl.dispose());
</script>

<div class="screen">
  <!-- 背景: 卓の写真を文字の粒で描く（2026-12-20 まではタイトル画面の背景だった） -->
  <div class="backdrop"><GlyphBackdrop image={tablePhoto} layout="game" /></div>
  <!-- 立体の卓は画面全体の canvas に描く。倒牌で自分の手牌（下の HandBar）から卓へ牌を動かすため -->
  {#if gl && areaW > 0}
    <div class="gl-layer">
      <TableGL {view} board={boardEl} stage={stageEl} size={boardSize} onFail={() => (glFailed = true)} />
    </div>
  {/if}
  <header class="top">
    <button class="btn btn-quiet menu" onclick={onExit}>中断してタイトルへ</button>
    {#if ctrl.saveFailed}<span class="warn" role="status">この端末に途中経過を保存できません</span>{/if}
    {#if ctrl.miai?.phase === 'loading'}
      <span class="warn" role="status">
        Miai 読込中{ctrl.miai.total ? ` ${Math.floor((100 * ctrl.miai.loaded) / ctrl.miai.total)}%` : ''}
      </span>
    {:else if ctrl.miai?.phase === 'failed'}
      <span class="warn" role="status" title={ctrl.miai.error}>Miai を読み込めません</span>
    {/if}
  </header>
  <div
    class="area"
    style:padding-top={portrait ? `${reserve}px` : null}
    bind:clientWidth={areaW}
    bind:clientHeight={areaH}
  >
    <div class="giant" aria-hidden="true">{giant}</div>
    {#if areaW > 0}<Board
        {view}
        size={boardSize}
        callouts={ctrl.callouts}
        {tilt}
        {gl}
        bind:boardEl
        bind:stageEl
      />{/if}
    <div class="autos" bind:clientHeight={autosH}><AutoToggles {ctrl} /></div>
    <div
      class="info-wrap"
      class:row={portrait}
      style:top={portrait ? `${infoTop}px` : null}
      style:--dead-w="{deadW}px"
      bind:clientHeight={infoH}
    >
      <TableInfo {view} />
    </div>
  </div>
  <p class="edge left" aria-hidden="true">{edgeNote}</p>
  <p class="edge right" aria-hidden="true">DO AIS DREAM OF FULL HOUSE?</p>
  <div class="controls">
    <div class="actions">
      {#if ctrl.clock}
        <p class="clock" class:low={ctrl.clock.turn === 0} role="timer" aria-live="off">
          {Math.ceil(ctrl.clock.turn / 1000)}<small>+{Math.ceil(ctrl.clock.bank / 1000)}秒</small>
        </p>
      {/if}
      <ActionBar {view} {legal} {riichiMode} onAction={act} onRiichi={(on) => (riichiMode = on)} />
    </div>
    {#if display.showWaits}<div class="assist-wrap">
        <AssistLine info={assist} preview={preview !== null} />
      </div>{/if}
    <HandBar {view} {legal} {riichiMode} toTable={gl} onDiscard={discard} onPreview={(t) => (preview = t)} />
  </div>
  {#if ctrl.waitingNext || view.pending.kind === 'gameEnd'}
    <ResultOverlay
      {view}
      onNext={() => ctrl.next()}
      {onExit}
      onReview={ctrl.finishedId && onReview ? () => onReview(ctrl.finishedId!) : undefined}
    />
  {/if}
</div>

<style>
  /*
   * 対局画面は「大きな数字の誌面」: 枠を置かず、背景に局（東1 など）の大きな輪郭文字、
   * 卓の上下に細い線、縁に小さな等幅の注記。点数と局は細い等幅の数字で大きく出す
   */
  .screen {
    /* 対局画面の地の色（卓の外側）。待ちの表示の縁取りにも使う */
    --screen-bg: oklch(19% 0.055 262);
    position: relative;
    /* 背景（.backdrop、z-index -1）をこの中だけで後ろに回す */
    isolation: isolate;
    background: var(--screen-bg);
    height: 100dvh;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom)
      env(safe-area-inset-left);
  }
  .top {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 6px 8px 4px;
  }
  .menu {
    min-height: var(--hit);
    padding: 0 12px;
    font-size: 13px;
  }
  .clock {
    margin: 0 auto 4px;
    width: max-content;
    padding: 2px 12px;
    border: var(--rule-hair) solid var(--rule);
    background: var(--paper-3);
    font-family: var(--font-figure);
    font-size: 18px;
    font-weight: 500;
  }
  .clock small {
    margin-left: 4px;
    font-size: 13px;
    color: var(--muted);
  }
  /* 残りが追加の持ち時間だけになったら塗りを反転する */
  .clock.low {
    border-color: var(--ink);
    background: var(--ink);
    color: var(--accent-ink);
  }
  .clock.low small {
    color: var(--accent-ink);
  }
  .warn {
    padding: 2px 8px;
    border: var(--rule-heavy) solid var(--ink);
    font-size: 13px;
    font-weight: 500;
  }
  .top {
    grid-row: 1;
  }
  .backdrop {
    position: absolute;
    inset: 0;
    z-index: -1;
    pointer-events: none;
  }
  /* 立体の卓の canvas。卓の文字（点数・発声）は Board の DOM がこの上に重ねる */
  .gl-layer {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
  }
  /* 背景の局の文字。輪郭だけを細い線で描き、牌や数字の邪魔をしない */
  .giant {
    position: absolute;
    left: 50%;
    top: 50%;
    z-index: 0;
    translate: -50% -50%;
    font-family: var(--font-display);
    font-size: min(68cqh, 46cqw);
    font-weight: 300;
    line-height: 1;
    letter-spacing: -0.08em;
    white-space: nowrap;
    color: transparent;
    -webkit-text-stroke: 1px oklch(100% 0 0 / 0.1);
    pointer-events: none;
    user-select: none;
  }
  .area > :global(:not(.giant)) {
    z-index: 1;
  }
  /* 縁の注記（縦書きの等幅） */
  .edge {
    position: absolute;
    z-index: 0;
    margin: 0;
    font-family: var(--font-figure);
    font-size: 11px;
    letter-spacing: 0.2em;
    color: var(--muted);
    writing-mode: vertical-rl;
    pointer-events: none;
  }
  .edge.left {
    left: max(14px, env(safe-area-inset-left));
    bottom: 140px;
  }
  .edge.right {
    right: max(14px, env(safe-area-inset-right));
    top: 72px;
  }
  /* 狭い画面では注記を出さない（自動操作や王牌と重なる） */
  @media (max-height: 560px), (max-width: 760px) {
    .edge {
      display: none;
    }
  }
  .area {
    grid-row: 2;
    position: relative;
    container-type: size;
    min-height: 0;
    display: grid;
    place-items: center;
    overflow: hidden;
  }
  .controls {
    grid-row: 3;
    position: relative;
    padding-bottom: 6px;
  }
  /* 待ちの表示は立体の卓の canvas（.gl-layer）より手前に出す。卓の手前の縁が下へ張り出して隠していた */
  .assist-wrap {
    position: relative;
    z-index: 3;
    /* 卓の縁に文字がかかっても読めるよう、背景色のにじみで縁取る */
    text-shadow:
      0 0 3px var(--screen-bg),
      0 0 8px var(--screen-bg);
  }
  /* 行動ボタンは手牌の上に重ねて出す（出たり消えたりしても卓の大きさが変わらないように） */
  .actions {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 100%;
    z-index: 4;
    pointer-events: none;
  }
  /* 横いっぱいの帯は素通しにして、ボタンだけ押せるようにする（帯が右下の自動操作のボタンを覆っていた） */
  .actions :global(button) {
    pointer-events: auto;
  }
  /* 供託・積み棒と王牌: 左上。縦長の画面では自動操作の下（top は計算で入れる） */
  .info-wrap {
    position: absolute;
    left: 8px;
    top: 8px;
    z-index: 3;
  }
  .info-wrap.row :global(.info .body) {
    grid-auto-flow: column;
    align-items: center;
    gap: 14px;
  }
  /* 自動操作: 横長の画面では卓の右下に縦に並べ、縦長の画面では卓の上に横に並べる */
  .autos {
    position: absolute;
    right: 8px;
    bottom: 8px;
    z-index: 3;
  }
  .autos :global(.toggles) {
    flex-direction: column;
    align-items: stretch;
  }
  @media (orientation: portrait) {
    .autos {
      left: 0;
      right: 0;
      top: 4px;
      bottom: auto;
      display: flex;
      justify-content: center;
      padding: 0 8px;
    }
    .autos :global(.toggles) {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      width: min(100%, 480px);
    }
    /* 三麻で「自動北抜き」が加わったときは 3 列 2 段にする */
    .autos :global(.toggles[data-count='5']) {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .autos :global(.toggle) {
      justify-content: center;
      gap: 6px;
      padding: 0 6px;
    }
  }
  /* 横長の画面では、操作を卓の右に置かず下にまとめたまま、卓を最大化する */
  @media (orientation: landscape) and (max-height: 560px) {
    .top {
      position: absolute;
      z-index: 5;
    }
    /* 上の「中断してタイトルへ」の下に置く */
    .info-wrap {
      top: 56px;
    }
    /* 背の低い横長の画面では、待ちの表示を手牌の上の左端に重ね、その分だけ卓を大きくする */
    .assist-wrap {
      position: absolute;
      left: 8px;
      bottom: 100%;
      z-index: 3;
    }
    .assist-wrap :global(.assist) {
      justify-content: flex-start;
    }
    .controls :global(.slot) {
      padding-top: 6px;
    }
  }
</style>
