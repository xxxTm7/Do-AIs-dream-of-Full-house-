<script lang="ts">
  import { clearStats, loadStats, type PlayerStats } from '../storage/stats';
  import { listGames } from '../storage/games';
  import RankDonut from './stats/RankDonut.svelte';
  import RankLine from './stats/RankLine.svelte';

  interface Props {
    onClose: () => void;
    /** 残してある牌譜の検討を開く */
    onReview?: (id: string) => void;
  }
  let { onClose, onReview }: Props = $props();
  const games = listGames();
  const shownGames = $derived(games.filter((g) => g.paifu.rules.players === mode));
  const when = (t: number) =>
    new Date(t).toLocaleString('ja-JP', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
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

<main class="ch-page stats">
  <header class="ch-head head">
    <h1>record/<wbr />stats</h1>
    <div class="seg mode" role="radiogroup" aria-label="人数">
      <label>
        <input type="radio" name="stats-mode" checked={mode === 4} onchange={() => (mode = 4)} />四人麻雀
      </label>
      <label>
        <input type="radio" name="stats-mode" checked={mode === 3} onchange={() => (mode = 3)} />三人麻雀
      </label>
    </div>
    <button class="ch-close" onclick={onClose}>閉じる</button>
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
          <h2 id="dist-title" class="ch-num">順位分布</h2>
          <RankDonut ranks={s.ranks} />
        </section>

        <section class="card line-card" aria-labelledby="trend-title">
          <div class="card-head">
            <h2 id="trend-title" class="ch-num">順位の推移</h2>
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

  {#if onReview && shownGames.length > 0}
    <section class="card games" aria-labelledby="games-title">
      <h2 id="games-title" class="ch-num">牌譜</h2>
      <ol class="game-list">
        {#each shownGames as g (g.id)}
          <li>
            <span class="g-when">{when(g.finishedAt)}</span>
            <span class="g-len">{g.paifu.rules.length === 'tonpuu' ? '東風' : '半荘'}</span>
            <span class="g-rank">{(g.ranks[g.humanSeat] ?? 0) + 1}<small>位</small></span>
            <span class="g-score">{(g.scores[g.humanSeat] ?? 0).toLocaleString('ja-JP')}</span>
            <button class="ch-close g-open" onclick={() => onReview(g.id)}>Review</button>
          </li>
        {/each}
      </ol>
    </section>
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
    grid-template-rows: auto auto minmax(0, 1fr) auto auto;
    gap: 28px;
    min-height: 100%;
    padding-bottom: max(16px, env(safe-area-inset-bottom));
  }
  /* 見出し・人数・閉じるを一行に。章の組み方は theme.css の .ch-* */
  .head {
    display: grid;
    grid-template-columns: 1fr auto auto;
    align-items: end;
    gap: 16px 32px;
  }
  .head h1 {
    font-size: clamp(48px, 7vw, 110px);
  }

  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(128px, 1fr));
    gap: 10px;
    margin: 0;
  }
  /* 数字: 枠を置かず、左の細い線で区切る */
  .tile {
    display: flex;
    flex-direction: column-reverse;
    gap: 6px;
    padding: 2px 0 4px 14px;
    border-left: var(--rule-hair) solid var(--rule);
  }
  .tile dt {
    font-size: 12px;
    color: var(--muted);
  }
  .tile dd {
    margin: 0;
    font-family: var(--font-figure);
    font-size: clamp(28px, 3.2vw, 46px);
    font-weight: 200;
    line-height: 1;
    letter-spacing: -0.05em;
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
    padding: 20px 0 0;
    border-top: var(--rule-hair) solid var(--rule);
    counter-increment: chapter;
  }
  .line-card {
    grid-template-rows: auto auto minmax(0, 1fr);
  }
  h2 {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
    color: var(--ink);
  }
  h2::before {
    font-size: 48px;
    margin-bottom: 8px;
  }
  .card-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 36px;
  }
  .spans label {
    min-height: 32px;
    font-size: 14px;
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

  .games {
    grid-template-rows: auto auto;
  }
  .game-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .game-list li {
    display: grid;
    grid-template-columns: minmax(0, 1.4fr) 56px 64px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    min-height: 52px;
    border-bottom: var(--rule-hair) solid var(--rule-2);
    font-family: var(--font-figure);
    font-weight: 300;
  }
  .g-when {
    font-size: 15px;
  }
  .g-len {
    font-family: var(--font-body);
    font-size: 13px;
    color: var(--muted);
  }
  .g-rank {
    font-size: 24px;
  }
  .g-rank small {
    margin-left: 2px;
    font-family: var(--font-body);
    font-size: 12px;
    color: var(--muted);
  }
  .g-score {
    font-size: 17px;
    text-align: right;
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
      gap: 12px;
    }
    .head h1 {
      font-size: 44px;
    }
    .charts {
      grid-template-columns: minmax(220px, 1fr) minmax(0, 2fr);
    }
    .tiles {
      grid-template-columns: repeat(7, minmax(0, 1fr));
      gap: 6px;
    }
    .tile {
      padding: 0 0 2px 10px;
    }
    h2::before {
      font-size: 32px;
    }
    .tile dd {
      font-size: clamp(16px, 2.3vw, 24px);
    }
    .plot {
      min-height: 180px;
    }
  }
</style>
