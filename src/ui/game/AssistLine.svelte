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
    --tile-w: 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 30px;
    font-size: 13px;
    color: var(--text-dim);
  }
  .wait {
    display: inline-flex;
    align-items: flex-end;
    gap: 2px;
  }
  .wait small {
    font-variant-numeric: tabular-nums;
  }
  .total {
    margin-left: 4px;
  }
  .furiten {
    padding: 1px 8px;
    border-radius: 999px;
    background: rgb(224 98 106 / 0.18);
    color: var(--danger);
  }
</style>
