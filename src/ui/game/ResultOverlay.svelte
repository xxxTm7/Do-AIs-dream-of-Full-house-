<script lang="ts">
  import type { Seat } from '../../engine/state';
  import type { TileId } from '../../engine/tile';
  import type { PlayerView } from '../../engine/view';
  import { DRAW_REASON_NAMES, formatDelta, formatPoints, LIMIT_NAMES } from '../labels';
  import MeldRow from '../table/MeldRow.svelte';
  import Tile from '../table/Tile.svelte';

  interface Props {
    view: PlayerView;
    onNext: () => void;
    onExit: () => void;
  }
  let { view, onNext, onExit }: Props = $props();
  const red = $derived(view.rules.redFives);
  const n = $derived(view.rules.players);

  function seatName(seat: Seat): string {
    const rel = (seat - view.seat + n) % n;
    if (rel === 0) return 'あなた';
    if (rel === 1) return '下家';
    if (n === 3 || rel === 3) return '上家';
    return '対面';
  }
  const seats = $derived(Array.from({ length: n }, (_, i) => i as Seat));
  const sortTiles = (ts: readonly TileId[]): TileId[] => [...ts].sort((a, b) => a - b);
</script>

{#if view.pending.kind === 'roundEnd'}
  {@const res = view.pending.result}
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="result-title">
    <div class="panel">
      {#if res.type === 'win'}
        {#each res.wins as w, i (i)}
          <section class="win">
            <h2 id={i === 0 ? 'result-title' : undefined}>
              {seatName(w.winner)}の{w.loser === null ? 'ツモ' : 'ロン'}
              {#if w.loser !== null}<span class="from">（{seatName(w.loser)}から）</span>{/if}
            </h2>
            <div class="hand">
              {#each sortTiles(w.hand.filter((t) => t !== w.winningTile)) as t (t)}<Tile
                  tile={t}
                  {red}
                />{/each}
              <span class="winning"><Tile tile={w.winningTile} {red} highlight /></span>
              <MeldRow melds={w.melds} kita={[]} owner={w.winner} players={n} {red} />
            </div>
            <ul class="yaku">
              {#each w.score.yakuman as y (y.id)}
                <li><span>{y.name}</span><span>{y.multiplier === 2 ? 'ダブル役満' : '役満'}</span></li>
              {/each}
              {#each w.score.yaku as y (y.id)}
                <li><span>{y.name}</span><span>{y.han}翻</span></li>
              {/each}
              {#if w.score.yakuman.length === 0}
                {#if w.score.dora.dora > 0}<li><span>ドラ</span><span>{w.score.dora.dora}翻</span></li>{/if}
                {#if w.score.dora.aka > 0}<li><span>赤ドラ</span><span>{w.score.dora.aka}翻</span></li>{/if}
                {#if w.score.dora.ura > 0}<li><span>裏ドラ</span><span>{w.score.dora.ura}翻</span></li>{/if}
                {#if w.score.dora.kita > 0}<li>
                    <span>抜きドラ</span><span>{w.score.dora.kita}翻</span>
                  </li>{/if}
              {/if}
            </ul>
            <p class="total">
              {#if w.score.yakuman.length === 0}{w.score.fu}符 {w.score.han}翻{/if}
              {LIMIT_NAMES[w.score.limit]}
            </p>
          </section>
        {/each}
      {:else}
        <h2 id="result-title">{DRAW_REASON_NAMES[res.reason]}</h2>
        {#if res.reason === 'exhaustive'}
          <p class="tenpai">
            {#each seats as s (s)}
              <span>{seatName(s)}: {res.tenpai.includes(s) ? 'テンパイ' : 'ノーテン'}</span>
            {/each}
          </p>
          {#if res.nagashi.length > 0}<p>流し満貫: {res.nagashi.map(seatName).join('、')}</p>{/if}
        {/if}
        {#each res.revealed as r (r.seat)}
          <div class="revealed">
            <span class="who">{seatName(r.seat)}</span>
            {#each sortTiles(r.hand) as t (t)}<Tile tile={t} {red} />{/each}
          </div>
        {/each}
      {/if}
      <table class="deltas">
        <tbody>
          {#each seats as s (s)}
            {@const d = res.deltas[s] ?? 0}
            <tr>
              <th scope="row">{seatName(s)}</th>
              <td>{formatPoints(view.scores[s] ?? 0)}</td>
              <td class:plus={d > 0} class:minus={d < 0}>{formatDelta(d)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <button class="next" onclick={onNext}>{view.pending.gameOver ? '最終結果へ' : '次の局へ'}</button>
    </div>
  </div>
{:else if view.pending.kind === 'gameEnd'}
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="final-title">
    <div class="panel">
      <h2 id="final-title">対局終了</h2>
      <table class="deltas final">
        <thead><tr><th>順位</th><th></th><th>点数</th><th>ポイント</th></tr></thead>
        <tbody>
          {#each view.pending.result.standings as st (st.seat)}
            <tr class:me={st.seat === view.seat}>
              <td>{st.rank + 1}位</td>
              <th scope="row">{seatName(st.seat)}</th>
              <td>{formatPoints(st.score)}</td>
              <td class:plus={st.points > 0} class:minus={st.points < 0}>
                {st.points > 0 ? '+' : ''}{st.points.toFixed(1)}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
      <button class="next" onclick={onExit}>タイトルへ戻る</button>
    </div>
  </div>
{/if}

<style>
  .overlay {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 16px;
    background: rgb(8 12 20 / 0.55);
    z-index: 20;
    animation: fade 220ms ease-out;
  }
  .panel {
    --tile-w: clamp(20px, 5.2vw, 34px);
    width: min(640px, 100%);
    max-height: calc(100dvh - 32px);
    overflow: auto;
    padding: 20px 22px;
    border-radius: 16px;
    background: var(--panel);
    box-shadow:
      0 0 0 1px rgb(255 255 255 / 0.1),
      0 24px 60px rgb(0 0 0 / 0.5);
  }
  h2 {
    margin: 0 0 12px;
    font-size: 20px;
  }
  .from {
    font-size: 15px;
    font-weight: 400;
    color: var(--text-dim);
  }
  .win + .win {
    margin-top: 18px;
    padding-top: 14px;
    border-top: 1px solid var(--table-line);
  }
  .hand,
  .revealed {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 1px;
    margin-bottom: 10px;
  }
  .hand :global(.melds) {
    --tile-w: clamp(18px, 4.6vw, 30px);
    margin-left: 10px;
  }
  .winning {
    margin-left: 8px;
  }
  .who {
    width: 3.5em;
    font-size: 14px;
    color: var(--text-dim);
  }
  .yaku {
    list-style: none;
    margin: 0;
    padding: 0;
    columns: 2;
    column-gap: 24px;
  }
  .yaku li {
    display: flex;
    justify-content: space-between;
    padding: 2px 0;
    break-inside: avoid;
  }
  .total {
    margin: 10px 0 0;
    font-size: 18px;
    font-weight: 700;
    text-align: right;
  }
  .tenpai {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
  }
  .deltas {
    width: 100%;
    margin-top: 14px;
    border-collapse: collapse;
    font-variant-numeric: tabular-nums;
  }
  .deltas th,
  .deltas td {
    padding: 6px 4px;
    text-align: right;
    border-top: 1px solid var(--table-line);
  }
  .deltas th[scope='row'] {
    text-align: left;
    font-weight: 400;
  }
  .final thead th {
    font-size: 13px;
    font-weight: 400;
    color: var(--text-dim);
  }
  .me {
    color: var(--accent);
  }
  .plus {
    color: #8fd19e;
  }
  .minus {
    color: var(--danger);
  }
  .next {
    display: block;
    margin: 18px auto 0;
    min-height: 48px;
    min-width: 180px;
    border: 0;
    border-radius: 10px;
    background: var(--accent);
    color: var(--table-deep);
    font-size: 16px;
    font-weight: 700;
    cursor: pointer;
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
</style>
