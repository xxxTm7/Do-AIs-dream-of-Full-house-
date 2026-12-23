<script lang="ts">
  import { tileId } from '../../engine/tile';
  import Tile from '../table/Tile.svelte';
  import type { WaitInfo } from './assist';

  interface Props {
    info: WaitInfo | null;
    /** 切る牌を検討中の表示か */
    preview: boolean;
  }
  let { info, preview }: Props = $props();
  const total = $derived(info?.kinds.reduce((a, k) => a + k.left, 0) ?? 0);
</script>

<div class="assist" aria-live="polite">
  {#if info}
    <span class="label">{preview ? '切ると待ち' : '待ち'}</span>
    {#each info.kinds as w (w.kind)}
      <span class="wait"><Tile tile={tileId(w.kind, 1)} /><small>{w.left}</small></span>
    {/each}
    <span class="total">残り{total}枚</span>
    {#if info.furiten}<span class="furiten">フリテン</span>{/if}
  {/if}
</div>

<style>
  .assist {
    --tile-cast: var(--tile-shadow);
    --tile-w: clamp(22px, 3.2vw, 30px);
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 6px 10px;
    min-height: 44px;
    font-size: 16px;
    color: var(--ink);
  }
  .wait {
    display: inline-flex;
    align-items: flex-end;
    gap: 3px;
  }
  .wait small {
    font-family: var(--font-figure);
    font-size: 17px;
    font-weight: var(--figure-weight);
    color: var(--ink-2);
  }
  .total {
    margin-left: 4px;
  }
  /* フリテン: 太い線で囲む（色は増やさない） */
  .furiten {
    padding: 0 8px;
    border: var(--rule-heavy) solid var(--ink);
    color: var(--ink);
    font-weight: 500;
  }
</style>
