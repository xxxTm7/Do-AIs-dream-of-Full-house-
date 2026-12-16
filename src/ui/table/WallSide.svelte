<script lang="ts">
  import type { RedFiveCounts } from '../../engine/tile';
  import Tile from './Tile.svelte';
  import type { WallStack } from './wall-layout';

  interface Props {
    stacks: WallStack[];
    red: RedFiveCounts;
  }
  let { stacks, red }: Props = $props();
</script>

<!-- 席から見て右から左の順なので、表示は反転する。王牌（.dead）も置き、ドラ表示牌は表向き -->
<div class="wall" aria-hidden="true">
  {#each stacks as s (s.ring)}
    <span class="stack" class:dead={s.dead}>
      {#if s.bottom}<span class="lower" data-w="{s.ring}b"><Tile tile={null} /></span>{/if}
      {#if s.indicator !== null}
        <span class="upper" data-w="{s.ring}t"><Tile tile={s.indicator} {red} plain /></span>
      {:else if s.top}
        <span class="upper" data-w="{s.ring}t"><Tile tile={null} /></span>
      {/if}
    </span>
  {/each}
</div>

<style>
  .wall {
    --tile-w: 20px;
    display: flex;
    flex-direction: row-reverse;
    gap: 0;
    height: 34px;
    align-items: flex-end;
  }
  .stack {
    position: relative;
    width: 20px;
    height: 34px;
  }
  .lower,
  .upper {
    position: absolute;
    left: 0;
    transition:
      opacity 200ms ease-out,
      transform 200ms ease-out;
  }
  .lower {
    bottom: 0;
  }
  .upper {
    bottom: 6px;
  }
</style>
