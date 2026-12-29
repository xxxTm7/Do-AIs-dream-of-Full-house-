<script lang="ts" module>
  export type Page = 'title' | 'help' | 'stats' | 'settings';
</script>

<script lang="ts">
  /**
   * ページを切り替えるアイコンの列（quiet-desk の枠組みを参考）。対局画面以外のすべての画面に出す。
   * 横長は左端に縦に、縦長で幅の狭い画面は下端に横に並べる
   */
  interface Props {
    /** 今いるページ。ルール編集など、列にないページでは null */
    current: Page | null;
    onNavigate: (page: Page) => void;
  }
  let { current, onNavigate }: Props = $props();

  // 表示名は作成者の指定（2026-12-14）
  const ITEMS: { page: Page; label: string }[] = [
    { page: 'title', label: 'home' },
    { page: 'help', label: 'rule' },
    { page: 'stats', label: 'record/stats' },
    { page: 'settings', label: 'setting' },
  ];
</script>

{#snippet icon(name: Page)}
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {#if name === 'title'}
      <rect x="4" y="4" width="6.5" height="6.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" />
      <rect x="13.5" y="13.5" width="6.5" height="6.5" />
    {:else if name === 'help'}
      <path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H18v14H6.5A1.5 1.5 0 0 0 5 19.5z" />
      <path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H18" />
      <path d="M9 8.5h5" />
    {:else if name === 'stats'}
      <path d="M5 20V11" /><path d="M10 20V5" /><path d="M15 20v-6" /><path d="M20 20V8" />
    {:else}
      <path d="M4 7h9" /><path d="M17 7h3" /><circle cx="15" cy="7" r="2" /><path d="M4 17h3" />
      <path d="M11 17h9" /><circle cx="9" cy="17" r="2" />
    {/if}
  </svg>
{/snippet}

<nav class="rail" aria-label="ページ">
  {#each ITEMS as it (it.page)}
    <button
      class="rail-btn"
      aria-current={current === it.page ? 'page' : undefined}
      onclick={() => current !== it.page && onNavigate(it.page)}
    >
      {@render icon(it.page)}
      <!-- 「/」の後で折り返せるようにする -->
      <span class="label">
        {#each it.label.split('/') as part, i (i)}{#if i > 0}/<wbr />{/if}{part}{/each}
      </span>
    </button>
  {/each}
</nav>

<style>
  /* 画面の端に並べたアイコン。今いるページは端に太い線を付け、ほかは淡くする */
  .rail {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    z-index: 30;
    display: flex;
    flex-direction: column;
    width: calc(var(--rail-w) + env(safe-area-inset-left));
    padding: env(safe-area-inset-top) 0 0 env(safe-area-inset-left);
  }
  .rail-btn {
    position: relative;
    display: grid;
    place-items: center;
    align-content: center;
    gap: 4px;
    width: 100%;
    aspect-ratio: 1;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 11px;
    font-weight: 500;
    cursor: pointer;
    transition: color var(--dur-short) var(--ease-out);
  }
  .label {
    max-width: 100%;
    line-height: 1.15;
    text-align: center;
  }
  .rail-btn svg {
    width: 24px;
    height: 24px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
  }
  .rail-btn[aria-current='page'] {
    color: var(--ink);
    cursor: default;
  }
  .rail-btn[aria-current='page']::before {
    position: absolute;
    inset: 24% auto 24% 0;
    width: 3px;
    background: var(--mark);
    content: '';
  }
  .rail-btn:focus-visible {
    outline-offset: -4px;
  }
  @media (hover: hover) {
    .rail-btn:not([aria-current]):hover {
      color: var(--ink);
    }
  }
  /* 縦長で幅の狭い画面: 下端に横に並べる */
  @media (orientation: portrait) and (max-width: 760px) {
    .rail {
      top: auto;
      right: 0;
      flex-direction: row;
      width: auto;
      height: calc(var(--rail-h) + env(safe-area-inset-bottom));
      padding: 0 0 env(safe-area-inset-bottom);
      /* 下を中身が流れるので、地の色で隠す */
      background: var(--paper-2);
      box-shadow: inset 0 1px 0 var(--rule-2);
    }
    .rail-btn {
      width: auto;
      height: 100%;
      flex: 1;
      aspect-ratio: auto;
    }
    .rail-btn[aria-current='page']::before {
      inset: 0 28% auto;
      width: auto;
      height: 3px;
    }
  }
  /* 背の低い横長: 少し小さく */
  @media (orientation: landscape) and (max-height: 500px) {
    .rail-btn {
      gap: 2px;
      font-size: 10px;
    }
    .rail-btn svg {
      width: 20px;
      height: 20px;
    }
  }
</style>
