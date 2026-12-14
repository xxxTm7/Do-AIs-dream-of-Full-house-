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
  import { waitInfo } from './assist';
  import { display } from '../display.svelte';

  interface Props {
    ctrl: GameController;
    onExit: () => void;
  }
  let { ctrl, onExit }: Props = $props();

  const view = $derived(ctrl.view);
  const legal = $derived(ctrl.prompt?.legal ?? []);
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
  const boardSize = $derived(Math.max(240, Math.min(areaW, areaH) - 8));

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
  <header class="top">
    <button class="btn btn-quiet menu" onclick={onExit}>中断してタイトルへ</button>
    {#if ctrl.saveFailed}<span class="warn" role="status">この端末に途中経過を保存できません</span>{/if}
  </header>
  <div class="area" bind:clientWidth={areaW} bind:clientHeight={areaH}>
    {#if areaW > 0}<Board {view} size={boardSize} callouts={ctrl.callouts} />{/if}
    <div class="autos"><AutoToggles {ctrl} /></div>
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
    <HandBar {view} {legal} {riichiMode} onDiscard={discard} onPreview={(t) => (preview = t)} />
  </div>
  {#if ctrl.waitingNext || view.pending.kind === 'gameEnd'}
    <ResultOverlay {view} onNext={() => ctrl.next()} {onExit} />
  {/if}
</div>

<style>
  .screen {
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
  .area {
    grid-row: 2;
    position: relative;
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
