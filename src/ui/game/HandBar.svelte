<script lang="ts">
  import type { PlayerAction } from '../../engine/actions';
  import type { TileId } from '../../engine/tile';
  import type { PlayerView } from '../../engine/view';
  import { display } from '../display.svelte';
  import { dropIn, flipMove } from '../motion';
  import { arrangeHand } from './hand-order';
  import Tile from '../table/Tile.svelte';

  interface Props {
    view: PlayerView;
    legal: PlayerAction[];
    /** 立直の打牌を選んでいる */
    riichiMode: boolean;
    onDiscard: (tile: TileId, riichi: boolean) => void;
    /** 切る牌の検討（ホバー・1回目のタップ） */
    onPreview?: (tile: TileId | null) => void;
  }
  let { view, legal, riichiMode, onDiscard, onPreview }: Props = $props();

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
  const drawn = $derived(r?.myDrawn ?? null);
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

<div class="hand" class:riichi-mode={riichiMode} role="group" aria-label="自分の手牌">
  <!-- 幅は手牌14枚＋ツモの間隔で固定し、左詰めにする。打牌・ツモ・理牌で牌の位置がずれない -->
  <div class="row">
    {#each hand as t (t)}
      {@const ok = discardable.has(t)}
      <button
        class="slot"
        class:selected={selected === t}
        disabled={!ok}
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
          in:dropIn
          class="slot drawn"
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
    --tile-w: clamp(24px, min(calc((100vw - 32px) / 15), 9dvh), 54px);
    display: flex;
    justify-content: center;
    align-items: flex-end;
    padding: 4px 8px 0;
    min-height: calc(var(--tile-w) * 4 / 3 + 20px);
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
    margin-top: 3px;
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
  /* 立直で切れる牌: 白い線で囲む */
  .riichi-mode .slot:not(:disabled) :global(.tile) {
    outline: var(--rule-heavy) solid var(--ink);
    outline-offset: 2px;
  }
</style>
