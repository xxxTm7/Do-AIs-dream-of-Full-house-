<script lang="ts">
  import type { Seat } from '../../engine/state';
  import type { PlayerView } from '../../engine/view';
  import type { Callout } from '../game/controller.svelte';
  import Callouts from './Callouts.svelte';
  import CenterInfo from './CenterInfo.svelte';
  import MeldRow from './MeldRow.svelte';
  import River from './River.svelte';
  import Tile from './Tile.svelte';
  import WallSide from './WallSide.svelte';
  import { wallLayout } from './wall-layout';

  interface Props {
    view: PlayerView;
    /** 表示する一辺の大きさ（px） */
    size: number;
    callouts?: Callout[];
  }
  let { view, size, callouts = [] }: Props = $props();

  const LOGICAL = 720;
  const n = $derived(view.rules.players);
  const red = $derived(view.rules.redFives);
  /** 画面上の位置: 0=下（自分） 1=右（下家） 2=上（対面） 3=左（上家）。三麻は上を空ける */
  const posOf = (seat: Seat): number => {
    const rel = (seat - view.seat + n) % n;
    return n === 3 && rel === 2 ? 3 : rel;
  };
  const seats = $derived(Array.from({ length: n }, (_, i) => i as Seat));
  const walls = $derived(wallLayout(view));
  const turnSeat = $derived(
    view.pending.kind === 'turn'
      ? view.pending.seat
      : view.pending.kind === 'claim'
        ? view.pending.from
        : null,
  );
  const lastTile = $derived(
    view.pending.kind === 'claim' && view.pending.source === 'discard' ? view.pending.tile : null,
  );
  const ROT = [0, -90, 180, 90];
</script>

<div class="board-frame" style:width="{size}px" style:height="{size}px">
  <div class="board" style:transform="scale({size / LOGICAL})">
    {#each seats as seat (seat)}
      {@const pos = posOf(seat)}
      {@const p = view.round?.players[seat]}
      <div class="layer" style:transform="rotate({ROT[pos]}deg)">
        {#if p}
          <div class="river"><River discards={p.discards} {red} {lastTile} /></div>
          <div class="wall"><WallSide stacks={walls[seat] ?? []} {red} /></div>
          {#if pos !== 0}
            <div class="hand" aria-label="手牌 {p.handCount + (p.hasDrawn ? 1 : 0)}枚">
              {#each { length: p.handCount }, i (i)}
                <Tile tile={null} />
              {/each}
              {#if p.hasDrawn}<span class="drawn"><Tile tile={null} /></span>{/if}
            </div>
          {/if}
          <div class="melds" class:mine={pos === 0}>
            <MeldRow melds={p.melds} kita={p.kita} owner={seat} players={n} {red} />
          </div>
        {/if}
      </div>
    {/each}
    <CenterInfo {view} {posOf} {turnSeat} />
    <Callouts {callouts} {posOf} />
  </div>
</div>

<style>
  /* 卓: 一段暗い紙に方眼（24px と 120px）。縁は二重線。角は四角で、影は付けない */
  .board-frame {
    --sheet-inset: 20px;
    position: relative;
    overflow: hidden;
    background:
      linear-gradient(var(--grid-2) 1px, transparent 1px) var(--sheet-inset) var(--sheet-inset) / 120px 120px,
      linear-gradient(90deg, var(--grid-2) 1px, transparent 1px) var(--sheet-inset) var(--sheet-inset) / 120px
        120px,
      linear-gradient(var(--grid) 1px, transparent 1px) var(--sheet-inset) var(--sheet-inset) / 24px 24px,
      linear-gradient(90deg, var(--grid) 1px, transparent 1px) var(--sheet-inset) var(--sheet-inset) / 24px
        24px,
      var(--paper-3);
    box-shadow:
      inset 0 0 0 var(--rule-hair) var(--rule),
      inset 0 0 0 calc(var(--keyline-gap) + var(--rule-hair)) var(--paper-3),
      inset 0 0 0 calc(var(--keyline-gap) + var(--rule-hair) * 2) var(--rule-2);
  }
  .board {
    position: absolute;
    left: 0;
    top: 0;
    width: 720px;
    height: 720px;
    transform-origin: 0 0;
  }
  .layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .river {
    position: absolute;
    left: 262px;
    top: 478px;
  }
  .wall {
    position: absolute;
    left: 0;
    right: 0;
    top: 632px;
    display: flex;
    justify-content: center;
  }
  .hand {
    --tile-w: 21px;
    position: absolute;
    left: 150px;
    top: 676px;
    display: flex;
    gap: 1px;
  }
  .drawn {
    margin-left: 6px;
  }
  .melds {
    position: absolute;
    right: 24px;
    top: 668px;
  }
  .melds.mine {
    top: 668px;
  }
</style>
