<script lang="ts">
  /**
   * 牌譜検討のロード画面。見ている席の全局の検討が終わるまで出す。
   * 大きな百分率・細い進み具合の線・局ごとの札（済んだ局から白くなる）で組む。角丸は使わない
   */
  import { onDestroy } from 'svelte';
  import { WIND_CHARS } from '../labels';
  import type { ReviewSession } from './session.svelte';

  interface Props {
    session: ReviewSession;
    onClose: () => void;
  }
  let { session, onClose }: Props = $props();

  const p = $derived(session.progress);
  const loadingModel = $derived(p.model !== null);
  const pct = $derived.by(() => {
    if (p.model) return p.model.total ? Math.floor((100 * p.model.loaded) / p.model.total) : 0;
    return p.total === 0 ? 100 : Math.floor((100 * p.done) / p.total);
  });

  // 残り時間: 検討を始めてからの速さで見積もる（モデルの読み込みの時間は含めない）
  let now = $state(Date.now());
  const timer = setInterval(() => (now = Date.now()), 1000);
  onDestroy(() => clearInterval(timer));
  let started: { at: number; done: number } | null = null;
  const remaining = $derived.by(() => {
    if (loadingModel || p.done === 0) return null;
    started ??= { at: now, done: p.done };
    const spent = (now - started.at) / 1000;
    const progressed = p.done - started.done;
    if (spent < 3 || progressed <= 0) return null;
    return Math.ceil(((p.total - p.done) * spent) / progressed);
  });
  const remainingText = $derived(
    remaining === null
      ? ''
      : remaining < 60
        ? `残り 約${remaining}秒`
        : `残り 約${Math.ceil(remaining / 60)}分`,
  );

  const rounds = $derived(
    session.rounds.map((r, i) => ({
      name: `${WIND_CHARS[r.table.roundWind]}${r.table.roundNumber + 1}`,
      honba: r.table.honba,
      status: session.roundStatus(session.seat, i).kind,
    })),
  );
  const failedAll = $derived(p.finished && p.failed !== null && p.roundsDone === 0);
</script>

<main class="ch-page loading" aria-busy={!failedAll}>
  <header class="top">
    <span class="mark">review</span>
    <button class="ch-close" onclick={onClose}>閉じる</button>
  </header>

  <section class="center" role="status" aria-live="polite">
    {#if failedAll}
      <p class="label">検討できません</p>
      <p class="error">{p.failed}</p>
    {:else}
      <p class="label">{loadingModel ? 'Miai を読み込み中' : 'Miai が牌譜を検討中'}</p>
      <p class="pct">{pct}<small>%</small></p>
      <div class="bar" aria-hidden="true"><i style:width="{pct}%"></i></div>
      <p class="sub">
        {#if loadingModel}
          {#if p.model?.total}{(p.model.loaded / 1048576).toFixed(1)} / {(p.model.total / 1048576).toFixed(1)} MB{/if}
        {:else}
          {p.roundsDone} / {p.rounds} 局<span class="sep">/</span>{p.done} / {p.total} 手{#if remainingText}<span
              class="sep"
            >
              /
            </span>{remainingText}{/if}
        {/if}
      </p>
    {/if}
  </section>

  <ol class="rounds" aria-label="局ごとの検討">
    {#each rounds as r, i (i)}
      <li class={r.status}>
        <b>{r.name}</b><span>{r.honba}本場</span>
      </li>
    {/each}
  </ol>
</main>

<style>
  .loading {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    min-height: 100dvh;
    padding-bottom: max(24px, env(safe-area-inset-bottom));
  }
  .top {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    padding: 20px 0 14px;
    border-bottom: var(--rule-hair) solid var(--rule);
  }
  .mark {
    font-family: var(--font-poster);
    font-size: clamp(40px, 6vw, 72px);
    font-weight: 900;
    line-height: 0.82;
    letter-spacing: -0.01em;
    text-transform: uppercase;
  }
  .center {
    display: grid;
    align-content: center;
    justify-items: start;
    gap: 14px;
    width: min(880px, 100%);
    margin: 0 auto;
    padding: 32px 0;
  }
  .label {
    margin: 0;
    font-size: 15px;
    color: var(--ink-2);
  }
  .pct {
    margin: 0;
    font-family: var(--font-figure);
    font-size: clamp(96px, 18vw, 240px);
    font-weight: var(--figure-weight);
    line-height: 0.8;
    letter-spacing: var(--figure-tracking);
    font-variant-numeric: tabular-nums;
  }
  .pct small {
    margin-left: 0.04em;
    font-size: 0.28em;
    color: var(--muted);
  }
  .bar {
    width: 100%;
    height: 8px;
    background: var(--rule-2);
  }
  .bar i {
    display: block;
    height: 100%;
    background: var(--ink);
    transition: width var(--dur-long) var(--ease-out);
  }
  .sub {
    margin: 0;
    min-height: 1.4em;
    font-size: 14px;
    font-weight: 500;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }
  .sep {
    margin: 0 10px;
    opacity: 0.5;
  }
  .error {
    margin: 0;
    color: var(--muted);
  }
  .rounds {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .rounds li {
    display: flex;
    align-items: baseline;
    gap: 6px;
    padding: 10px 10px 8px;
    border: var(--rule-hair) solid var(--rule-2);
    color: var(--muted);
    transition:
      background var(--dur-long) var(--ease-out),
      color var(--dur-long) var(--ease-out);
  }
  .rounds b {
    font-weight: 500;
    font-size: 15px;
  }
  .rounds span {
    font-family: var(--font-figure);
    font-size: 11px;
  }
  .rounds li.running {
    border-color: var(--ink);
    color: var(--ink);
    animation: pulse 1.6s var(--ease-out) infinite;
  }
  .rounds li.done {
    background: var(--ink);
    border-color: var(--ink);
    color: var(--paper);
  }
  .rounds li.failed {
    border-style: dashed;
  }
  @keyframes pulse {
    50% {
      background: var(--surface-2);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .rounds li.running {
      animation: none;
    }
    .bar i {
      transition: none;
    }
  }
  /* 縦長の狭い画面: 下のアイコン列の分だけ縮める */
  @media (orientation: portrait) and (max-width: 760px) {
    .loading {
      min-height: calc(100dvh - var(--rail-h) - max(12px, env(safe-area-inset-bottom)));
      padding-bottom: 16px;
    }
    .rounds {
      grid-template-columns: repeat(auto-fill, minmax(76px, 1fr));
    }
  }
  /* 背の低い横長（スマホ横） */
  @media (orientation: landscape) and (max-height: 560px) {
    .top {
      padding: 10px 0 8px;
    }
    .mark {
      font-size: 36px;
    }
    .center {
      padding: 12px 0;
      gap: 8px;
    }
    .pct {
      font-size: clamp(64px, 22vh, 120px);
    }
    .rounds li {
      padding: 6px 8px 4px;
    }
  }
</style>
