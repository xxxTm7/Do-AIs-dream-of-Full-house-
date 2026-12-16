<script lang="ts">
  import type { Discard } from '../../engine/state';
  import type { RedFiveCounts } from '../../engine/tile';
  import Tile from './Tile.svelte';

  interface Props {
    discards: Discard[];
    red: RedFiveCounts;
    /** 直前の打牌（強調表示） */
    lastTile?: number | null;
    /** 河から除く牌（ロンの和了牌は和了した人の手元へ動かす） */
    hidden?: ReadonlySet<number>;
  }
  let { discards, red, lastTile = null, hidden }: Props = $props();

  // 鳴かれた牌は河から消える。立直宣言牌が鳴かれたら、次の牌を横にする
  const shown = $derived.by(() => {
    const out: { d: Discard; sideways: boolean }[] = [];
    let carry = false;
    for (const d of discards) {
      if (d.calledBy !== undefined) {
        if (d.riichi) carry = true;
        continue;
      }
      if (hidden?.has(d.tile)) continue;
      out.push({ d, sideways: d.riichi || carry });
      carry = false;
    }
    return out;
  });
</script>

<div class="river">
  {#each shown as { d, sideways } (d.tile)}
    <span class="slot" class:last={d.tile === lastTile}>
      <Tile tile={d.tile} {red} {sideways} dim={d.tsumogiri} />
    </span>
  {/each}
</div>

<style>
  .river {
    --tile-w: 33px;
    display: grid;
    grid-template-columns: repeat(6, auto);
    justify-content: start;
    align-content: start;
    gap: 3px 1px;
    width: calc((var(--tile-w) + 1px) * 6 + var(--tile-w) / 3);
  }
  .slot {
    display: inline-flex;
    align-items: flex-end;
  }
  /* 直前の打牌: 白い線で囲む */
  .slot.last :global(.tile) {
    outline: var(--rule-heavy) solid var(--ink);
    outline-offset: 1px;
  }
</style>
