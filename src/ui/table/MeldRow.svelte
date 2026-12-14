<script lang="ts">
  import type { Meld } from '../../engine/meld';
  import type { Seat } from '../../engine/state';
  import type { RedFiveCounts, TileId } from '../../engine/tile';
  import { dropIn } from '../motion';
  import Tile from './Tile.svelte';

  interface Props {
    melds: Meld[];
    kita: TileId[];
    owner: Seat;
    players: 3 | 4;
    red: RedFiveCounts;
  }
  let { melds, kita, owner, players, red }: Props = $props();

  /** 鳴いた相手の方向に横向きの牌を置く（上家=左、対面=中央、下家=右） */
  function layout(m: Meld): { tile: TileId | null; sideways: boolean }[] {
    if (m.type === 'ankan') {
      return m.tiles.map((t, i) => ({ tile: i === 0 || i === 3 ? null : t, sideways: false }));
    }
    const rel = (m.from - owner + players) % players; // 1=下家 2=対面 3=上家（三麻は 2=上家）
    const others = m.tiles.filter((t) => t !== m.called && (m.type !== 'kakan' || t !== m.added));
    const called = { tile: m.called, sideways: true };
    const rest = others.map((t) => ({ tile: t, sideways: false }));
    const fromLeft = rel === players - 1;
    const fromRight = rel === 1;
    const items = fromLeft
      ? [called, ...rest]
      : fromRight
        ? [...rest, called]
        : [rest[0]!, called, ...rest.slice(1)];
    return items;
  }
</script>

<div class="melds">
  {#if kita.length > 0}
    <div class="group kita" aria-label="抜き北 {kita.length}枚">
      {#each kita as t (t)}
        <Tile tile={t} {red} />
      {/each}
    </div>
  {/if}
  {#each melds as m, i (i)}
    <div class="group" in:dropIn={{ distance: 14 }}>
      {#each layout(m) as item, j (j)}
        {#if item.sideways && m.type === 'kakan'}
          <span class="stack">
            <Tile tile={m.added} {red} sideways />
            <Tile tile={item.tile} {red} sideways />
          </span>
        {:else}
          <Tile tile={item.tile} {red} sideways={item.sideways} />
        {/if}
      {/each}
    </div>
  {/each}
</div>

<style>
  .melds {
    --tile-w: 26px;
    display: flex;
    flex-direction: row-reverse;
    align-items: flex-end;
    gap: 8px;
  }
  .group {
    display: flex;
    align-items: flex-end;
    gap: 1px;
  }
  .stack {
    display: inline-flex;
    flex-direction: column;
    gap: 1px;
  }
</style>
