<script lang="ts">
  import { clearStats, loadStats, type PlayerStats } from '../storage/stats';
  import RankDonut from './stats/RankDonut.svelte';
  import RankLine from './stats/RankLine.svelte';

  interface Props {
    onClose: () => void;
  }
  let { onClose }: Props = $props();
  const initial = loadStats();
  let stats = $state(initial);
  let confirming = $state(false);

  // 初めは対局の多い方を出す
  let mode = $state<3 | 4>(initial.p3.games > initial.p4.games ? 3 : 4);
  const s = $derived<PlayerStats>(mode === 4 ? stats.p4 : stats.p3);

  /** 推移に出す範囲 */
  const SPANS = [
    { n: 20, label: '20局' },
    { n: 50, label: '50局' },
    { n: 100, label: '100局' },
  ];
  let span = $state(20);
  const shown = $derived(s.recent.slice(-span));
  // 通し番号: 全対局数から数える（推移の記録を始める前の対局も番号には含める）
  const firstNo = $derived(s.games - shown.length + 1);

  const pct = (x: number, d: number) => (d === 0 ? '—' : `${((100 * x) / d).toFixed(1)}`);
  const tiles = $derived([
    { label: '対局', value: String(s.games), unit: '' },
    {
      label: '累計',
      value: s.games === 0 ? '—' : `${s.points > 0 ? '+' : ''}${s.points.toFixed(1)}`,
      unit: 'pt',
    },
    { label: 'トップ率', value: pct(s.ranks[0] ?? 0, s.games), unit: '%' },
    { label: '和了率', value: pct(s.wins, s.rounds), unit: '%' },
    { label: '放銃率', value: pct(s.dealIns, s.rounds), unit: '%' },
    { label: '立直率', value: pct(s.riichi, s.rounds), unit: '%' },
    { label: '最高打点', value: s.bestWin === 0 ? '—' : s.bestWin.toLocaleString('ja-JP'), unit: '' },
  ]);
</script>

<main class="stats">
  <header class="head">
    <h1>record/stats</h1>
    <div class="seg mode" role="radiogroup" aria-label="人数">
      <label>
        <input type="radio" name="stats-mode" checked={mode === 4} onchange={() => (mode = 4)} />四人麻雀
      </label>
      <label>
        <input type="radio" name="stats-mode" checked={mode === 3} onchange={() => (mode = 3)} />三人麻雀
      </label>
    </div>
    <button class="btn btn-primary close" onclick={onClose}>閉じる</button>
  </header>

  {#if s.games === 0}
    <section class="empty">
      <p class="big">No games yet</p>
      <p>最後まで打つと、ここに記録されます</p>
    </section>
  {:else}
    {#key mode}
      <dl class="tiles">
        {#each tiles as t (t.label)}
          <div class="tile">
            <dt>{t.label}</dt>
            <dd>
              {t.value}{#if t.unit && t.value !== '—'}<small>{t.unit}</small>{/if}
            </dd>
          </div>
        {/each}
      </dl>

      <div class="charts">
        <section class="card donut-card" aria-labelledby="dist-title">
          <h2 id="dist-title">順位分布</h2>
          <RankDonut ranks={s.ranks} />
        </section>

        <section class="card line-card" aria-labelledby="trend-title">
          <div class="card-head">
            <h2 id="trend-title">順位の推移</h2>
            {#if s.recent.length > 20}
              <div class="seg spans" role="radiogroup" aria-label="範囲">
                {#each SPANS.filter((x) => x.n === 20 || s.recent.length > x.n / 2) as sp (sp.n)}
                  <label>
                    <input
                      type="radio"
                      name="stats-span"
                      checked={span === sp.n}
                      onchange={() => (span = sp.n)}
                    />{sp.label}
                  </label>
                {/each}
              </div>
            {/if}
          </div>
          {#if shown.length === 0}
            <p class="note">次の対局から記録します</p>
          {:else}
            <div class="legend" aria-hidden="true">
              <span><i class="key solid"></i>順位</span>
              {#if shown.length >= 3}<span><i class="key dash"></i>5局平均</span>{/if}
            </div>
            <div class="plot"><RankLine records={shown} players={mode} {firstNo} /></div>
          {/if}
        </section>
      </div>
    {/key}
  {/if}

  <footer class="reset">
    {#if confirming}
      <span>すべての戦績を消します</span>
      <button
        class="btn btn-primary"
        onclick={() => {
          clearStats();
          stats = loadStats();
          confirming = false;
        }}
      >
        消す
      </button>
      <button class="btn btn-quiet" onclick={() => (confirming = false)}>やめる</button>
    {:else}
      <button class="btn btn-quiet" onclick={() => (confirming = true)}>戦績を消す</button>
    {/if}
  </footer>
</main>

<style>
  /* 順位の色: 1 色の明るさの段階（1 位が最も明るい）。ドーナツと推移の点で共通 */
  .stats {
    --rank-1: oklch(96% 0.02 250);
    --rank-2: oklch(80% 0.07 248);
    --rank-3: oklch(65% 0.1 252);
    --rank-4: oklch(52% 0.11 262);
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr) auto;
    gap: 16px;
    min-height: 100%;
    padding: max(16px, env(safe-area-inset-top)) max(20px, env(safe-area-inset-right))
      max(16px, env(safe-area-inset-bottom)) max(20px, env(safe-area-inset-left));
  }
  .head {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: center;
    gap: 16px;
  }
  h1 {
    margin: 0;
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: clamp(34px, 5vw, 64px);
    line-height: 1;
    letter-spacing: var(--tracking-display);
  }
  .mode {
    min-width: 260px;
  }
  .close {
    min-width: 96px;
  }

  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
    gap: 10px;
    margin: 0;
  }
  .tile {
    display: flex;
    flex-direction: column-reverse;
    gap: 4px;
    padding: 14px 16px;
    border-radius: var(--radius-card);
    background: var(--surface);
    box-shadow: inset 0 0 0 1px var(--rule-2);
  }
  .tile dt {
    font-size: 12px;
    color: var(--muted);
  }
  .tile dd {
    margin: 0;
    font-family: var(--font-figure);
    font-size: clamp(24px, 2.6vw, 34px);
    font-weight: 300;
    letter-spacing: -0.02em;
    white-space: nowrap;
  }
  .tile small {
    margin-left: 3px;
    font-size: 0.5em;
    color: var(--muted);
  }

  .charts {
    display: grid;
    grid-template-columns: minmax(280px, 1fr) minmax(0, 2.2fr);
    gap: 16px;
    min-height: 0;
  }
  .card {
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 12px;
    min-height: 0;
    padding: 18px 20px;
    border-radius: 28px;
    background: color-mix(in oklch, var(--paper-2) 70%, transparent);
    box-shadow: inset 0 0 0 1px var(--rule-2);
  }
  .line-card {
    grid-template-rows: auto auto minmax(0, 1fr);
  }
  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    color: var(--ink-2);
  }
  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 36px;
  }
  .spans {
    font-size: 13px;
  }
  .spans label {
    min-height: 32px;
    padding: 0 12px;
  }
  .legend {
    display: flex;
    gap: 18px;
    font-size: 12px;
    color: var(--muted);
  }
  .legend span {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .key {
    width: 18px;
    height: 0;
    border-top: 2px solid var(--ink);
  }
  .key.dash {
    border-top: 1.5px dashed var(--ink-2);
  }
  .plot {
    min-height: 240px;
  }
  .note {
    align-self: center;
    justify-self: center;
    margin: 0;
    color: var(--muted);
  }

  .empty {
    display: grid;
    place-content: center;
    justify-items: center;
    gap: 8px;
    color: var(--muted);
  }
  .empty p {
    margin: 0;
  }
  .big {
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: clamp(32px, 6vw, 72px);
    letter-spacing: var(--tracking-display);
    color: var(--ink-2);
  }

  .reset {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 10px;
    font-size: 14px;
    color: var(--muted);
  }

  /* 縦長・狭い画面: 一列に積む */
  @media (max-width: 860px), (orientation: portrait) {
    .charts {
      grid-template-columns: minmax(0, 1fr);
    }
    .plot {
      min-height: 260px;
    }
  }
  @media (max-width: 560px) {
    .head {
      grid-template-columns: 1fr auto;
    }
    .mode {
      grid-column: 1 / -1;
      grid-row: 2;
      min-width: 0;
    }
    .tiles {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
    .tile:last-child:nth-child(odd) {
      grid-column: 1 / -1;
    }
  }
  /* 背の低い横長: 数字の札を一段に詰め、グラフを並べる */
  @media (orientation: landscape) and (max-height: 560px) {
    .stats {
      gap: 10px;
    }
    .charts {
      grid-template-columns: minmax(220px, 1fr) minmax(0, 2fr);
    }
    .tiles {
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 6px;
    }
    .tile {
      padding: 8px 10px;
    }
    .tile dd {
      font-size: clamp(16px, 2.3vw, 24px);
    }
    .plot {
      min-height: 180px;
    }
  }
</style>
