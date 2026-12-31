<script lang="ts">
  /**
   * 対局画面に移る前のロード画面。Miai を読み込み（途中の局からの再開では、それまでの進行も伝え）、
   * 下に重ねた対局画面の卓を描き終えるまで出す。
   * 進み具合を、伏せた 14 枚が 1 枚ずつ表になって役満ができていく形で見せる。最後の 1 枚（和了牌）は、始められるようになったときに返る
   */
  import { untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import { motionMs } from '../display.svelte';
  import Tile from '../table/Tile.svelte';
  import { yakumanFor } from '../title/yakuman-hands';
  import type { GameController } from './controller.svelte';
  import { openTiles } from './loading-progress';

  interface Props {
    ctrl: GameController;
    /** 対局画面に移る（読み込みが終わったとき、または読み込めず Miai なしで始めるとき） */
    onDone: () => void;
    onRetry: () => void;
    onExit: () => void;
  }
  let { ctrl, onDone, onRetry, onExit }: Props = $props();

  /** 牌が 1 枚返る長さ、続けて返るときの間隔、最後の 1 枚が返り始めてから対局画面に移るまで（ms） */
  const TURN = motionMs(400);
  const STEP = motionMs(40);
  const HOLD = motionMs(360);

  const rules = $derived(ctrl.setup.rules);
  const dream = untrack(() => yakumanFor(rules.players));
  const tiles = [...dream.hand, dream.winning];

  const failed = $derived(ctrl.miai?.phase === 'failed' ? ctrl.miai.error : null);
  const download = $derived(ctrl.miai?.phase === 'loading' ? ctrl.miai : null);
  const label = $derived(
    failed !== null
      ? 'Miai を読み込めません'
      : ctrl.miai?.phase === 'ready'
        ? '対局を準備中'
        : 'Miai を読み込み中',
  );
  const pct = $derived(Math.floor(100 * ctrl.progress));
  const target = $derived(openTiles(ctrl.progress));
  /** 表になっている枚数。一度に何枚ぶん進んでも、左から順に返す（読み込めなかったら伏せ直す） */
  let shown = $state(0);
  const step = $derived(Math.sign(target - shown));

  $effect(() => {
    if (step === 0) return;
    const t = setInterval(() => (shown += step), STEP);
    return () => clearInterval(t);
  });
  const done = $derived(shown === tiles.length);
  $effect(() => {
    if (!done) return;
    const t = setTimeout(onDone, HOLD);
    return () => clearTimeout(t);
  });

  const MB = 1048576;
</script>

<main class="loading lit-paper" aria-busy={failed === null} out:fade={{ duration: motionMs(280) }}>
  <button class="btn btn-quiet back" onclick={onExit}>タイトルへ戻る</button>

  <section class="body">
    <div class="head">
      <p class="label" role="status">{label}</p>
      {#if failed === null}<p class="pct">{pct}<small>%</small></p>{/if}
    </div>
    <div class="hand" style:--turn="{TURN}ms" role="progressbar" aria-label="読み込み" aria-valuenow={pct}>
      {#each tiles as t, i (i)}
        <span class="slot" class:open={i < shown}>
          <span class="face"><Tile tile={t} red={rules.redFives} /></span>
          <span class="under"><Tile tile={null} /></span>
        </span>
      {/each}
    </div>
    <div class="foot">
      {#if failed !== null}
        <p class="sub">{failed}</p>
        <div class="buttons">
          <button class="btn btn-primary" onclick={onRetry}>もう一度読み込む</button>
          <button class="btn" onclick={onDone}>Miai なしで始める</button>
        </div>
      {:else if download?.total}
        <p class="sub">{(download.loaded / MB).toFixed(1)} / {(download.total / MB).toFixed(1)} MB</p>
      {/if}
    </div>
  </section>
</main>

<style>
  /* 対局画面の上に重ね、消えるときに下の対局画面を見せる */
  .loading {
    --pad: clamp(18px, 6vw, 96px);
    position: fixed;
    inset: 0;
    z-index: 40;
    display: grid;
    align-items: center;
    padding: 0 calc(var(--pad) + env(safe-area-inset-right)) 0 calc(var(--pad) + env(safe-area-inset-left));
  }
  /* 対局画面の「中断してタイトルへ」と同じ所に置く */
  .back {
    position: absolute;
    top: calc(6px + env(safe-area-inset-top));
    left: calc(14px + env(safe-area-inset-left));
    min-height: var(--hit);
    padding: 0 10px;
    box-shadow: none;
    color: var(--ink);
    font-size: 13px;
  }
  .body {
    --gap: 0.34;
    --tile-w: calc((100vw - 2 * var(--pad)) / (14 + var(--gap) + 13 * 0.06));
    display: grid;
    gap: calc(var(--tile-w) * 0.42);
  }
  .head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 16px;
  }
  .label {
    margin: 0;
    font-size: clamp(14px, 1.4vw, 20px);
    font-weight: 500;
  }
  .pct {
    margin: 0;
    font-family: var(--font-figure);
    font-size: calc(clamp(72px, 13vw, 200px) * var(--figure-scale));
    font-weight: var(--figure-weight);
    line-height: 0.74;
    letter-spacing: var(--figure-tracking);
    font-variant-numeric: tabular-nums;
  }
  .pct small {
    margin-left: 0.14em;
    font-size: 0.3em;
    letter-spacing: 0;
    color: var(--muted);
  }
  .hand {
    --tile-cast: var(--tile-shadow);
    display: flex;
    gap: calc(var(--tile-w) * 0.06);
    perspective: calc(var(--tile-w) * 12);
  }
  .slot {
    position: relative;
    transform-style: preserve-3d;
    transform: rotateX(180deg);
    transition: transform var(--turn) var(--ease-out);
  }
  .slot.open {
    transform: none;
  }
  .slot:last-child {
    margin-left: calc(var(--tile-w) * var(--gap));
  }
  .face,
  .under {
    display: block;
    backface-visibility: hidden;
  }
  .under {
    position: absolute;
    inset: 0;
    transform: rotateX(180deg);
  }
  .foot {
    min-height: calc(var(--control-h) + 40px);
  }
  .sub {
    margin: 0;
    color: var(--muted);
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 16px;
  }
  /* 縦長の画面: 百分率を画面の幅いっぱいまで大きくし、牌の列の上に積む */
  @media (orientation: portrait) and (max-width: 760px) {
    .head {
      flex-direction: column;
      gap: 26px;
    }
    .pct {
      font-size: calc(41vw * var(--figure-scale));
    }
    .body {
      gap: 26px;
    }
    .buttons .btn {
      flex: 1;
      padding: 0 12px;
      white-space: nowrap;
    }
  }
</style>
