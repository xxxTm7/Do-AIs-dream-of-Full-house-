<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { PlayerAction } from '../../engine/actions';
  import type { TileId } from '../../engine/tile';
  import Board from '../table/Board.svelte';
  import ActionBar from './ActionBar.svelte';
  import type { GameController } from './controller.svelte';
  import HandBar from './HandBar.svelte';
  import ResultOverlay from './ResultOverlay.svelte';
  import AssistLine from './AssistLine.svelte';
  import AutoToggles from './AutoToggles.svelte';
  import ScoreBoard from './ScoreBoard.svelte';
  import TableInfo from './TableInfo.svelte';
  import { deadWallSize } from '../../engine/wall';
  import { doraKindOf } from '../../engine/hand/dora';
  import { setDoraContext } from '../table/dora-context';
  import { waitInfo } from './assist';
  import { display } from '../display.svelte';
  import { WIND_CHARS } from '../labels';
  import { tiltFit, tiltShape } from '../table/tilt';
  import TableGL from '../table/gl/TableGL.svelte';

  interface Props {
    ctrl: GameController;
    /** ロード画面の下で用意している間は true。見えるようになってから対局を始める */
    covered?: boolean;
    onExit: () => void;
    /** 終局後、残した牌譜の検討を開く */
    onReview?: (id: string) => void;
  }
  let { ctrl, covered = false, onExit, onReview }: Props = $props();

  const view = $derived(ctrl.view);
  const doraKinds = $derived(
    new Set(view.round?.doraIndicators.map((i) => doraKindOf(i, view.rules.players)) ?? []),
  );
  setDoraContext({ isDoraKind: (k) => doraKinds.has(k) });
  const legal = $derived(ctrl.prompt?.legal ?? []);
  /** 大きな局の文字。デザインにより「南4」か、縦書きの「南四局」 */
  const KANJI_NUM = ['一', '二', '三', '四'];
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
  /** 卓の下に残る高さ。縦長の画面では、ここに局の大きな文字を置く */
  const below = $derived((areaH - reserve - (tilt ? boardSize * tiltShape().height : boardSize)) / 2);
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

  $effect(() => {
    if (!covered) untrack(() => void ctrl.start());
  });

  const drawn = () => (ctrl.drawn = true);
  /** 牌の絵がなかなか届かないときも、ロード画面のまま止まらないようにする（ms） */
  const DRAW_LIMIT = 5000;
  onMount(() => {
    const t = setTimeout(drawn, DRAW_LIMIT);
    return () => clearTimeout(t);
  });
  $effect(() => {
    // 平面の卓と CSS の立体は DOM なので、待たなくてよい
    if (!gl) drawn();
  });
</script>

<div class="screen" inert={covered}>
  <!-- 立体の卓は画面全体の canvas に描く。倒牌で自分の手牌（下の HandBar）から卓へ牌を動かすため -->
  {#if gl && areaW > 0}
    <div class="gl-layer">
      <TableGL
        {view}
        board={boardEl}
        stage={stageEl}
        size={boardSize}
        onDrawn={drawn}
        onFail={() => (glFailed = true)}
      />
    </div>
  {/if}
  <header class="top">
    <button class="btn btn-quiet menu" onclick={onExit}>中断してタイトルへ</button>
    {#if ctrl.saveFailed}<span class="warn" role="status">この端末に途中経過を保存できません</span>{/if}
    {#if ctrl.miai?.phase === 'failed'}
      <span class="warn" role="status" title={ctrl.miai.error}>Miai を読み込めません</span>
    {/if}
  </header>
  <div
    class="area"
    class:flat={!tilt}
    style:padding-top={portrait ? `${reserve}px` : null}
    style:--below="{below}px"
    bind:clientWidth={areaW}
    bind:clientHeight={areaH}
  >
    <div class="giant" aria-hidden="true">
      <span class="g-wind">{WIND_CHARS[view.table.roundWind]}</span><span class="g-num">
        {view.table.roundNumber + 1}
      </span><span class="g-kanji">{KANJI_NUM[view.table.roundNumber]}局</span>
    </div>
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
      <ScoreBoard {view} />
    </div>
  </div>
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
   * 対局画面: 無地の地に卓、左に点数表、局は大きな文字。大きな文字の置き方だけはデザインごとに変える
   * - 白: 右上に黒い「南4」、發: 右に縦書きの「南四局」、中: 卓の後ろに左右へはみ出す「南」と「4」
   */
  .screen {
    /* 対局画面の地の色（卓の外側）。待ちの表示の縁取りにも使う */
    --screen-bg: var(--paper);
    position: relative;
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
    padding: 6px 8px 4px 14px;
  }
  .menu {
    min-height: var(--hit);
    padding: 0 10px;
    box-shadow: none;
    color: var(--ink);
    font-size: 13px;
  }
  .clock {
    margin: 0 auto 4px;
    width: max-content;
    padding: 2px 12px;
    background: var(--paper-3);
    font-family: var(--font-figure);
    font-size: calc(20px * var(--figure-scale));
    font-weight: var(--figure-weight);
  }
  .clock small {
    margin-left: 4px;
    font-size: 13px;
    color: var(--muted);
  }
  /* 残りが追加の持ち時間だけになったら塗りを反転する */
  .clock.low {
    background: var(--ink);
    color: var(--paper);
  }
  .clock.low small {
    color: var(--paper);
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
  /* 立体の卓の canvas。卓の文字（点数・発声）は Board の DOM がこの上に重ねる */
  .gl-layer {
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
  }
  /* 白: 平面の卓の影が、卓の枠の端で切れないようにする */
  :global([data-theme='haku']) .area.flat {
    overflow: visible;
  }
  .giant {
    position: absolute;
    z-index: 0;
    font-family: var(--font-display);
    font-weight: 900;
    line-height: 0.8;
    white-space: nowrap;
    /* 紙に押した字に見えるよう、左上（明かりの側）の縁に陰、右下の縁に照りを付ける */
    text-shadow:
      -1px -1.5px 0 var(--press-shade),
      1px 1.5px 0 var(--press-light);
    pointer-events: none;
    user-select: none;
  }
  .g-num {
    font-family: var(--font-figure);
    font-weight: var(--figure-weight);
  }
  .g-kanji {
    display: none;
  }
  /* 白 */
  .giant {
    top: 20px;
    right: 24px;
    font-size: min(24cqh, calc((100cqw - 100cqh) * 0.3));
    letter-spacing: -0.06em;
  }
  .g-wind {
    margin-right: 0.04em;
    font-size: 0.72em;
  }
  /* 發 */
  :global([data-theme='hatsu']) .giant {
    top: 14px;
    right: 40px;
    font-size: min(18cqh, calc((100cqw - 100cqh) * 0.24));
    line-height: 1;
    writing-mode: vertical-rl;
  }
  :global([data-theme='hatsu']) .g-wind {
    margin: 0;
    font-size: inherit;
  }
  :global([data-theme='hatsu']) .g-num {
    display: none;
  }
  :global([data-theme='hatsu']) .g-kanji {
    display: inline;
  }
  /* 中 */
  :global([data-theme='chun']) .giant {
    inset: 0;
    overflow: hidden;
    color: var(--paper-2);
    font-size: min(92cqh, 52cqw);
    letter-spacing: 0;
    /* 点数表の後ろを通るので、縁は控えめにする */
    text-shadow:
      -1px -1.5px 0 color-mix(in srgb, var(--press-shade) 45%, transparent),
      1px 1.5px 0 color-mix(in srgb, var(--press-light) 40%, transparent);
  }
  :global([data-theme='chun']) .giant span {
    position: absolute;
    top: 50%;
  }
  :global([data-theme='chun']) .g-wind {
    left: -0.12em;
    margin: 0;
    font-size: inherit;
    transform: translateY(-50%) scaleX(0.72);
    transform-origin: 0 50%;
  }
  :global([data-theme='chun']) .g-num {
    right: 0.02em;
    font-size: 1.1em;
    transform: translateY(-50%);
  }
  .area > :global(:not(.giant)) {
    z-index: 1;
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
  /* 手牌も canvas より手前に置く。卓が背景に落とす影（白）が手牌の上にかからないように */
  .controls :global(.hand) {
    position: relative;
    z-index: 2;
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
    left: 24px;
    top: 14px;
    z-index: 3;
    display: grid;
    gap: 28px;
    width: 236px;
  }
  .info-wrap.row {
    left: 14px;
    right: 14px;
    gap: 10px;
    width: auto;
  }
  .info-wrap.row :global(.info .body) {
    grid-auto-flow: column;
    align-items: center;
    gap: 14px;
  }
  /* 自動操作: 横長の画面では卓の右下に縦に並べ、縦長の画面では卓の上に横に並べる */
  .autos {
    position: absolute;
    right: 24px;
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
      min-width: 0;
      font-size: 11.5px;
    }
    /* 局の大きな文字は、卓の下（手牌の上）の空きに置く。行動のボタンは左に寄せて重ならないようにする */
    .giant {
      top: auto;
      right: 14px;
      bottom: 10px;
      /* 卓に隠れない大きさ（字の高さは 0.8em）。空きがなければ 0 になって消える */
      font-size: min(74px, calc((var(--below) - 16px) / 0.8));
    }
    :global([data-theme='hatsu']) .giant {
      top: auto;
      right: 14px;
      bottom: 10px;
      font-size: min(54px, calc(var(--below) - 16px));
      writing-mode: horizontal-tb;
    }
    :global([data-theme='chun']) .giant {
      font-size: 74cqw;
    }
    :global([data-theme='chun']) .giant span {
      top: 62%;
    }
    .actions :global(.bar) {
      justify-content: flex-start;
    }
  }
  /* 背の低い縦長のスマホ（SE など）: 卓の下に空きがないので、局の大きな文字は出さない（卓の中央に出ている） */
  @media (orientation: portrait) and (max-height: 720px) {
    :global(:root:not([data-theme='chun'])) .giant {
      display: none;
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
      left: 14px;
      top: 48px;
      gap: 8px;
      width: 176px;
    }
    .info-wrap :global(.info),
    .info-wrap :global(.info .body) {
      gap: 6px;
    }
    .autos {
      right: 14px;
      bottom: 4px;
    }
    .autos :global(.toggle) {
      min-width: 104px;
      font-size: 12px;
    }
    .giant {
      top: 14px;
      right: 14px;
    }
    /* 白の三麻で「自動北抜き」が加わったときは、下の切り替えの列とぶつからない大きさにする */
    :global([data-theme='haku']) .screen:has(:global(.toggles[data-count='5'])) .giant {
      font-size: 56px;
    }
    :global([data-theme='hatsu']) .giant {
      top: 12px;
      right: 14px;
      font-size: 40px;
      writing-mode: horizontal-tb;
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
