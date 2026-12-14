<script lang="ts">
  import { clearStats, loadStats, type PlayerStats } from '../storage/stats';

  interface Props {
    onClose: () => void;
  }
  let { onClose }: Props = $props();
  let stats = $state(loadStats());
  let confirming = $state(false);

  const pct = (x: number, d: number) => (d === 0 ? '—' : `${((100 * x) / d).toFixed(1)}%`);
  const avgRank = (s: PlayerStats) =>
    s.games === 0 ? '—' : (s.ranks.reduce((a, c, i) => a + c * (i + 1), 0) / s.games).toFixed(2);
  const groups = $derived([
    { name: '四人麻雀', s: stats.p4 },
    { name: '三人麻雀', s: stats.p3 },
  ]);
</script>

<main class="page stats">
  <header class="page-head">
    <h1>戦績</h1>
    <button class="btn btn-primary" onclick={onClose}>閉じる</button>
  </header>
  {#each groups as g (g.name)}
    <section class="page-section">
      <h2>{g.name}</h2>
      {#if g.s.games === 0}
        <p class="empty">まだ終局した対局がありません。最後まで打つと記録されます。</p>
      {:else}
        <dl>
          <div>
            <dt>対局数</dt>
            <dd>{g.s.games}</dd>
          </div>
          <div>
            <dt>平均順位</dt>
            <dd>{avgRank(g.s)}</dd>
          </div>
          {#each g.s.ranks as c, i (i)}
            <div>
              <dt>{i + 1}位</dt>
              <dd>{c}回（{pct(c, g.s.games)}）</dd>
            </div>
          {/each}
          <div>
            <dt>累計ポイント</dt>
            <dd>{g.s.points > 0 ? '+' : ''}{g.s.points.toFixed(1)}</dd>
          </div>
          <div>
            <dt>和了率</dt>
            <dd>{pct(g.s.wins, g.s.rounds)}</dd>
          </div>
          <div>
            <dt>放銃率</dt>
            <dd>{pct(g.s.dealIns, g.s.rounds)}</dd>
          </div>
          <div>
            <dt>立直率</dt>
            <dd>{pct(g.s.riichi, g.s.rounds)}</dd>
          </div>
          <div>
            <dt>最高の和了</dt>
            <dd>{g.s.bestWin.toLocaleString('ja-JP')}点</dd>
          </div>
        </dl>
      {/if}
    </section>
  {/each}
  <div class="reset">
    {#if confirming}
      <span>戦績をすべて消します。元に戻せません。</span>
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
  </div>
</main>

<style>
  .stats {
    max-width: 560px;
  }
  dl {
    margin: 0;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0 20px;
  }
  dl div {
    display: flex;
    justify-content: space-between;
    padding: 7px 0;
    border-top: var(--rule-hair) solid var(--rule-2);
  }
  dt {
    color: var(--muted);
  }
  dd {
    margin: 0;
    font-family: var(--font-figure);
    font-weight: 500;
  }
  .empty {
    margin: 0;
    color: var(--muted);
  }
  .reset {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    margin-top: 24px;
    font-size: 14px;
  }
  @media (max-width: 420px) {
    dl {
      grid-template-columns: 1fr;
    }
  }
</style>
