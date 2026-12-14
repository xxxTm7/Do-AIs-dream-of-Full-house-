<script lang="ts">
  import { display } from '../display.svelte';
  import type { AutoPlay } from './auto-play';
  import type { GameController } from './controller.svelte';

  interface Props {
    ctrl: GameController;
  }
  let { ctrl }: Props = $props();

  const BASE: { key: keyof AutoPlay; label: string; hint: string }[] = [
    { key: 'win', label: '自動和了', hint: 'ロン・ツモができるときは自動で和了します' },
    { key: 'noCalls', label: '鳴きなし', hint: 'ポン・チー・カンを自動で見送ります（ロンは見送りません）' },
    {
      key: 'tsumogiri',
      label: 'ツモ切り',
      hint: 'ツモった牌をそのまま切ります（和了できるときと鳴いた後は止まります）',
    },
  ];
  const KITA = {
    key: 'kita' as const,
    label: '自動北抜き',
    hint: '北を引いたら自動で抜きます（国士無双などで北を手に残したいときはオフにしてください）',
  };
  // 北抜きのある三麻だけ「自動北抜き」を出す
  const ITEMS = $derived(ctrl.view.rules.sanma?.kita ? [...BASE, KITA] : BASE);
</script>

<div class="toggles" role="group" aria-label="自動操作" data-count={ITEMS.length + 1}>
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
    padding: 0 12px 0 8px;
    background: color-mix(in oklch, var(--paper-3) 80%, transparent);
    font-size: 13px;
    white-space: nowrap;
  }
  /* 状態は小さな切り替えスイッチで表す（チェックボックスと同じインクの広がり） */
  .mark {
    --sw-x: 0px;
    --sw-ink: 0px;
    --sw-knob: var(--ink-2);
    width: 26px;
    height: 16px;
    flex: none;
    border-radius: var(--radius-pill);
    background:
      radial-gradient(circle at calc(8px + var(--sw-x)) 50%, var(--sw-knob) 5.5px, transparent 6px),
      radial-gradient(
        circle at 8px 50%,
        var(--accent) var(--sw-ink),
        transparent calc(var(--sw-ink) + 0.5px)
      ),
      var(--rail);
    transition:
      --sw-x 0.52s var(--spring),
      --sw-ink 0.64s cubic-bezier(0.2, 0.75, 0.25, 1),
      --sw-knob 0.3s var(--ease-out);
  }
  .on {
    color: var(--ink);
    font-weight: 500;
  }
  .on .mark {
    --sw-x: 10px;
    --sw-ink: 30px;
    --sw-knob: var(--accent-ink);
  }
</style>
