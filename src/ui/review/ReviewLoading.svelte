<script lang="ts">
  /**
   * 牌譜検討のロード画面。見ている局の検討が終わるまで出す（済んだ局は下の札から開ける）。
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

  // 見ている局の進み具合。順番待ちのときは、先に検討している局の残りも待つ手数に足す
  const cur = $derived(session.roundStatus(session.seat, session.round));
  const curTotal = $derived(session.decisionsOf(session.seat, session.round).length);
  const curDone = $derived(
    cur.kind === 'running' ? Math.min(cur.done, curTotal) : cur.kind === 'done' ? curTotal : 0,
  );
  const ahead = $derived.by(() => {
    let a = curTotal - curDone;
    if (cur.kind !== 'waiting') return a;
    for (let i = 0; i < session.rounds.length; i++) {
      const st = session.roundStatus(session.seat, i);
      if (i !== session.round && st.kind === 'running') a += Math.max(0, st.total - st.done);
    }
    return a;
  });
  const pct = $derived.by(() => {
    if (p.model) return p.model.total ? Math.floor((100 * p.model.loaded) / p.model.total) : 0;
    return curTotal === 0 ? 100 : Math.floor((100 * curDone) / curTotal);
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
    return Math.ceil((ahead * spent) / progressed);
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
  const here = $derived(rounds[session.round]);
  const hereName = $derived(here ? `${here.name}局${here.honba > 0 ? ` ${here.honba}本場` : ''}` : '');
  const label = $derived(
    loadingModel
      ? 'Miai を読み込み中'
      : cur.kind === 'waiting'
        ? `${hereName}は順番待ち`
        : `${hereName}を検討中`,
  );
  const anyDone = $derived(rounds.some((r) => r.status === 'done'));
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
      <p class="label">{label}</p>
      <p class="pct">{pct}<small>%</small></p>
      <div class="bar" aria-hidden="true"><i style:width="{pct}%"></i></div>
      <p class="sub">
        {#if loadingModel}
          {#if p.model?.total}{(p.model.loaded / 1048576).toFixed(1)} / {(p.model.total / 1048576).toFixed(1)} MB{/if}
        {:else}
          {curDone} / {curTotal} 手<span class="sep">/</span>{p.roundsDone} / {p.rounds} 局{#if remainingText}<span
              class="sep"
            >
              /
            </span>{remainingText}{/if}
        {/if}
      </p>
    {/if}
  </section>

  <footer class="foot">
    {#if anyDone}<p class="hint">済んだ局は開けます</p>{/if}
    <ol class="rounds" aria-label="局ごとの検討">
      {#each rounds as r, i (i)}
        <li class={r.status} class:here={i === session.round}>
          {#if r.status === 'done'}
            <button class="chip" onclick={() => session.setRound(i)}>
              <b>{r.name}</b><span>{r.honba}本場</span>
            </button>
          {:else}
            <span class="chip" aria-current={i === session.round ? 'step' : undefined}>
              <b>{r.name}</b><span>{r.honba}本場</span>
            </span>
          {/if}
        </li>
      {/each}
    </ol>
  </footer>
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
  .foot {
    display: grid;
    gap: 8px;
  }
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--muted);
  }
  .rounds li {
    display: flex;
    border: var(--rule-hair) solid var(--rule-2);
    color: var(--muted);
    transition:
      background var(--dur-long) var(--ease-out),
      color var(--dur-long) var(--ease-out);
  }
  .chip {
    display: flex;
    flex: 1;
    align-items: baseline;
    gap: 6px;
    padding: 10px 10px 8px;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    text-align: left;
  }
  button.chip {
    cursor: pointer;
  }
  button.chip:hover {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  button.chip:focus-visible {
    outline: 2px solid var(--ink);
    outline-offset: 2px;
  }
  .rounds li.here {
    outline: var(--rule-hair) solid var(--ink);
    outline-offset: 3px;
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
    .chip {
      padding: 6px 8px 4px;
    }
  }
</style>
