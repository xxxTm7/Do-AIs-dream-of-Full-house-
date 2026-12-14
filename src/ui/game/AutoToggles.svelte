<script lang="ts">
  import { display } from '../display.svelte';
  import type { AutoPlay } from './auto-play';
  import type { GameController } from './controller.svelte';

  interface Props {
    ctrl: GameController;
  }
  let { ctrl }: Props = $props();

  const ITEMS: { key: keyof AutoPlay; label: string; hint: string }[] = [
    { key: 'win', label: '自動和了', hint: 'ロン・ツモができるときは自動で和了します' },
    { key: 'noCalls', label: '鳴きなし', hint: 'ポン・チー・カンを自動で見送ります（ロンは見送りません）' },
    {
      key: 'tsumogiri',
      label: 'ツモ切り',
      hint: 'ツモった牌をそのまま切ります（和了できるときと鳴いた後は止まります）',
    },
  ];
</script>

<div class="toggles" role="group" aria-label="自動操作">
  <button
    class="btn btn-quiet toggle"
    class:on={display.autoSort}
    aria-pressed={display.autoSort}
    title="手牌を自動で並べ替えます（オフのときは新しい牌を右端に置きます）"
    onclick={() => (display.autoSort = !display.autoSort)}
  >
    <span class="mark" aria-hidden="true"></span>自動整理
  </button>
  {#each ITEMS as it (it.key)}
    <button
      class="btn btn-quiet toggle"
      class:on={ctrl.auto[it.key]}
      aria-pressed={ctrl.auto[it.key]}
      title={it.hint}
      onclick={() => ctrl.setAuto(it.key, !ctrl.auto[it.key])}
    >
      <span class="mark" aria-hidden="true"></span>{it.label}
    </button>
  {/each}
</div>

<style>
  .toggles {
    display: flex;
    gap: 6px;
  }
  .toggle {
    justify-content: flex-start;
    gap: 8px;
    min-height: var(--hit);
    padding: 0 12px;
    background: var(--paper-3);
    font-size: 13px;
    white-space: nowrap;
  }
  /* 状態は四角い印の塗りと文字の明るさで表す */
  .mark {
    width: 10px;
    height: 10px;
    flex: none;
    border: var(--rule-hair) solid var(--rule);
    transition: background-color var(--dur-micro) var(--ease-out);
  }
  .on {
    border-color: var(--rule);
    color: var(--ink);
    font-weight: 500;
  }
  .on .mark {
    border-color: var(--ink);
    background: var(--ink);
  }
</style>
