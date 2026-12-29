<script lang="ts">
  import type { PlayerAction } from '../../engine/actions';
  import type { TileId } from '../../engine/tile';
  import type { PlayerView } from '../../engine/view';
  import { display, motionMs } from '../display.svelte';
  import { boardTiming, drawIn, flipMove, TILE_MOVE_MS } from '../motion';
  import { snapshotHand } from '../table/hand-origins';
  import { arrangeHand } from './hand-order';
  import Tile from '../table/Tile.svelte';

  interface Props {
    view: PlayerView;
    legal: PlayerAction[];
    /** 立直の打牌を選んでいる */
    riichiMode: boolean;
    /** 立体の卓: 倒牌では牌を卓の手前へ動かす（卓の側が描く）ので、ここでは手牌を隠す */
    toTable?: boolean;
    onDiscard: (tile: TileId, riichi: boolean) => void;
    /** 切る牌の検討（ホバー・1回目のタップ） */
    onPreview?: (tile: TileId | null) => void;
  }
  let { view, legal, riichiMode, toTable = false, onDiscard, onPreview }: Props = $props();

  const r = $derived(view.round);
  const red = $derived(view.rules.redFives);
  // 自動整理がオフのときは前の並びを引き継ぐ。局が変わったら引き継がない
  let prevOrder: TileId[] = [];
  let prevRound = '';
  const hand = $derived.by(() => {
    if (!r) return [];
    const t = view.table;
    const round = `${view.extension}-${t.roundWind}-${t.roundNumber}-${t.honba}`;
    const next = arrangeHand(round === prevRound ? prevOrder : [], r.myHand, display.autoSort);
    prevOrder = next;
    prevRound = round;
    return next;
  });
  /** 局の終わりに自分の手牌を倒す（和了・聴牌の公開）。ロンの和了牌はツモ牌の場所に置く */
  const reveal = $derived.by(() => {
    if (view.pending.kind !== 'roundEnd') return null;
    const res = view.pending.result;
    if (res.type === 'win') {
      const w = res.wins.find((x) => x.winner === view.seat);
      return w ? { ron: w.loser !== null ? w.winningTile : null } : null;
    }
    return res.revealed.some((x) => x.seat === view.seat) ? { ron: null } : null;
  });
  const drawn = $derived(r?.myDrawn ?? reveal?.ron ?? null);
  const toppleMs = $derived(motionMs(TILE_MOVE_MS));
  const toppleBlur = $derived(boardTiming().blur);

  // 盤面が変わる直前の手牌の位置を写す。打牌・鳴きで、卓の側はこの位置から牌を動かす
  let root: HTMLElement | undefined = $state();
  $effect.pre(() => {
    void view;
    snapshotHand(root);
  });
  const discardable = $derived(
    new Set(
      legal
        .filter((a) => a.type === 'discard' && (riichiMode ? a.riichi === true : a.riichi !== true))
        .map((a) => (a.type === 'discard' ? a.tile : -1)),
    ),
  );

  /** タッチでは1回目で選び、2回目で切る（誤タップ防止）。マウスとキーボードは1回で切る */
  let selected = $state<TileId | null>(null);
  let lastPointer = 'mouse';
  $effect(() => {
    // 選べる牌が変わったら選択を解除
    if (selected !== null && !discardable.has(selected)) selected = null;
  });

  function onTile(tile: TileId) {
    if (!discardable.has(tile)) return;
    if (lastPointer === 'touch' && selected !== tile) {
      selected = tile;
      onPreview?.(tile);
      return;
    }
    selected = null;
    onPreview?.(null);
    onDiscard(tile, riichiMode);
  }
</script>

<div class="hand" class:riichi-mode={riichiMode} role="group" aria-label="自分の手牌" bind:this={root}>
  <!-- 幅は手牌14枚＋ツモの間隔で固定し、左詰めにする。打牌・ツモ・理牌で牌の位置がずれない -->
  <div
    class="row"
    class:toppled={reveal !== null && !toTable}
    class:moved={reveal !== null && toTable}
    class:blur={toppleBlur}
    style:--topple-ms="{toppleMs}ms"
    style:--topple-step="{Math.round(toppleMs * 0.07)}ms"
  >
    {#each hand as t, i (t)}
      {@const ok = discardable.has(t)}
      <button
        class="slot"
        class:selected={selected === t}
        disabled={!ok}
        style:--i={i}
        animate:flipMove
        onpointerdown={(e) => (lastPointer = e.pointerType)}
        onpointerenter={(e) => e.pointerType === 'mouse' && ok && onPreview?.(t)}
        onpointerleave={(e) => e.pointerType === 'mouse' && onPreview?.(null)}
        onclick={() => onTile(t)}
      >
        <Tile tile={t} {red} dim={discardable.size > 0 && !ok} />
      </button>
    {/each}
    {#if drawn !== null}
      {#key drawn}
        <button
          in:drawIn
          class="slot drawn"
          style:--i={hand.length + 1}
          class:selected={selected === drawn}
          disabled={!discardable.has(drawn)}
          onpointerdown={(e) => (lastPointer = e.pointerType)}
          onpointerenter={(e) => e.pointerType === 'mouse' && discardable.has(drawn) && onPreview?.(drawn)}
          onpointerleave={(e) => e.pointerType === 'mouse' && onPreview?.(null)}
          onclick={() => onTile(drawn)}
        >
          <Tile tile={drawn} {red} dim={discardable.size > 0 && !discardable.has(drawn)} />
        </button>
      {/key}
    {/if}
  </div>
</div>

<style>
  .hand {
    --tile-cast: var(--tile-shadow);
    --tile-w: clamp(20px, min(calc((100vw - 48px) / 14.4), 9dvh), 54px);
    display: flex;
    justify-content: center;
    align-items: flex-end;
    padding: 4px 8px 0;
    min-height: calc(var(--tile-w) * 1.42 + 20px);
  }
  .row {
    display: flex;
    justify-content: flex-start;
    align-items: flex-end;
    width: calc((var(--tile-w) + 2px) * 14 + var(--tile-w) * 0.35);
    max-width: 100%;
  }
  .slot {
    appearance: none;
    border: 0;
    background: none;
    padding: 12px 1px 6px;
    margin: 0;
    min-height: 44px;
    cursor: pointer;
    touch-action: manipulation;
    -webkit-tap-highlight-color: transparent;
  }
  .slot:disabled {
    cursor: default;
  }
  /* 牌の下に小さな番号（01〜14）。誌面の図版番号のように */
  .row {
    counter-reset: tile;
  }
  .slot {
    counter-increment: tile;
    display: grid;
    justify-items: center;
    padding-bottom: 2px;
  }
  .slot::after {
    content: counter(tile, decimal-leading-zero);
    /* 牌の厚み（2 段）の下に置く */
    margin-top: calc(3px + var(--tile-w) * 0.08);
    font-family: var(--font-figure);
    font-size: 10px;
    line-height: 1;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  /* 背の低い画面では番号を出さず、その分だけ卓を大きくする */
  @media (max-height: 460px) {
    .slot {
      padding-bottom: 6px;
    }
    .slot::after {
      display: none;
    }
  }
  .slot :global(.tile) {
    transition: transform var(--dur-micro) var(--ease-out);
  }
  @media (hover: hover) {
    .slot:not(:disabled):hover :global(.tile) {
      transform: translateY(-6px);
    }
  }
  .slot.selected :global(.tile) {
    transform: translateY(-12px);
  }
  .drawn {
    margin-left: calc(var(--tile-w) * 0.35);
  }
  /*
   * 倒牌: 手牌を奥へ倒す（下の辺を軸に、上の辺が遠ざかる）。左から少しずつずらし、倒れる間だけ縦にぼかす
   */
  .toppled .slot :global(.tile) {
    transform-origin: 50% 100%;
    animation: topple var(--topple-ms) cubic-bezier(0.33, 1, 0.68, 1) calc(var(--i, 0) * var(--topple-step))
      both;
  }
  .toppled.blur .slot :global(.tile) {
    animation-name: topple, topple-blur;
  }
  @keyframes topple {
    from {
      transform: perspective(var(--topple-p, 420px)) rotateX(0deg);
    }
    to {
      transform: perspective(var(--topple-p, 420px)) rotateX(52deg);
    }
  }
  @keyframes topple-blur {
    0% {
      filter: url(#mb-y1);
    }
    25% {
      filter: url(#mb-y3);
    }
    60% {
      filter: url(#mb-y2);
    }
    100% {
      filter: none;
    }
  }
  /* 立体の卓の倒牌: 牌は卓の手前へ移るので、手牌の場所は空けておく（高さは変えない） */
  .moved .slot {
    visibility: hidden;
  }
  /* 立直で切れる牌: 白い線で囲む */
  .riichi-mode .slot:not(:disabled) :global(.tile) {
    outline: var(--rule-heavy) solid var(--ink);
    outline-offset: 2px;
  }
</style>
