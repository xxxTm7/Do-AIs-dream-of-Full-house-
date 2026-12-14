<script lang="ts">
  import type { Discard } from '../../engine/state';
  import type { RedFiveCounts } from '../../engine/tile';
  import { discardIn } from '../motion';
  import Tile from './Tile.svelte';

  interface Props {
    discards: Discard[];
    red: RedFiveCounts;
    /** 直前の打牌（強調表示） */
    lastTile?: number | null;
  }
  let { discards, red, lastTile = null }: Props = $props();

  // 鳴かれた牌は河から消える。立直宣言牌が鳴かれたら、次の牌を横にする
  const shown = $derived.by(() => {
    const out: { d: Discard; sideways: boolean }[] = [];
    let carry = false;
    for (const d of discards) {
      if (d.calledBy !== undefined) {
        if (d.riichi) carry = true;
        continue;
      }
      out.push({ d, sideways: d.riichi || carry });
      carry = false;
    }
    return out;
  });
</script>

<div class="river">
  {#each shown as { d, sideways } (d.tile)}
    <span class="slot" class:last={d.tile === lastTile} in:discardIn>
      <Tile tile={d.tile} {red} {sideways} dim={d.tsumogiri} />
    </span>
  {/each}
</div>

<style>
  .river {
    --tile-w: 30px;
    display: grid;
    grid-template-columns: repeat(6, auto);
    justify-content: start;
    align-content: start;
    gap: 3px 1px;
    width: 196px;
  }
  .slot {
    display: inline-flex;
    align-items: flex-end;
  }
  .slot.last :global(.tile) {
    transform: translateY(-3px);
    box-shadow:
      0 0 0 2px var(--accent),
      0 6px 10px rgb(0 0 0 / 0.35);
  }
</style>
