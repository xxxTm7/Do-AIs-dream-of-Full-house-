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
    <div class="panel keyline split">
      <div class="detail">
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
      </div>
      <div class="summary">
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
        <button class="btn btn-primary next" onclick={onNext}>
          {view.pending.gameOver ? '最終結果へ' : '次の局へ'}
        </button>
      </div>
    </div>
  </div>
{:else if view.pending.kind === 'gameEnd'}
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="final-title">
    <div class="panel keyline">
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
      <button class="btn btn-primary next" onclick={onExit}>タイトルへ戻る</button>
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
    background: var(--scrim);
    z-index: 20;
    animation: fade var(--dur-long) var(--ease-out);
  }
  /* 二重線の枠。影も角丸も付けない */
  .panel {
    --tile-w: clamp(20px, 5.2vw, 34px);
    width: min(640px, 100%);
    max-height: calc(100dvh - 32px);
    overflow: auto;
    padding: 24px 28px;
    background: var(--paper-2);
    animation: rise var(--dur-long) var(--ease-out);
  }
  h2 {
    margin: 0 0 14px;
    font-family: var(--font-display);
    font-size: 28px;
    font-weight: var(--display-weight);
    line-height: 1.1;
    letter-spacing: var(--tracking-display);
  }
  .from {
    font-family: var(--font-body);
    font-size: 15px;
    font-weight: 400;
    color: var(--muted);
  }
  .win + .win {
    margin-top: 20px;
    padding-top: 16px;
    border-top: var(--rule-hair) solid var(--rule);
  }
  .hand,
  .revealed {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 1px;
    margin-bottom: 12px;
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
    color: var(--muted);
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
    padding: 5px 0;
    border-bottom: var(--rule-hair) solid var(--rule-2);
    break-inside: avoid;
  }
  .yaku li span + span {
    font-family: var(--font-figure);
    font-weight: 500;
    color: var(--ink-2);
  }
  .total {
    margin: 12px 0 0;
    font-family: var(--font-display);
    font-size: 24px;
    font-weight: var(--display-weight);
    letter-spacing: var(--tracking-display);
    text-align: right;
  }
  .tenpai {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
  }
  .deltas {
    width: 100%;
    margin-top: 16px;
    border-collapse: collapse;
    font-family: var(--font-figure);
    font-weight: 500;
  }
  .deltas th,
  .deltas td {
    padding: 7px 4px;
    text-align: right;
    border-top: var(--rule-hair) solid var(--rule-2);
  }
  .deltas th[scope='row'] {
    text-align: left;
    font-family: var(--font-body);
    font-weight: 400;
  }
  .final thead th {
    border-top: 0;
    border-bottom: var(--rule-heavy) solid var(--rule);
    font-family: var(--font-body);
    font-size: 13px;
    font-weight: 500;
    color: var(--muted);
  }
  .final thead th:first-child,
  .final td:first-child {
    width: 4em;
    text-align: left;
  }
  /* 自分の行は地を一段暗くする */
  .me {
    background: var(--paper-3);
  }
  .me th[scope='row'] {
    font-weight: 500;
  }
  /* 増減は符号と明るさで表す（色は増やさない） */
  .plus {
    color: var(--ink);
  }
  .minus {
    color: var(--muted);
  }
  .next {
    display: flex;
    margin: 20px auto 0;
    min-width: 200px;
    font-size: 16px;
  }
  /* 「次へ」は枠の下端に留め、内容が長くてもスクロールせずに押せるようにする */
  .next {
    position: sticky;
    bottom: 0;
  }
  /* 背の低い横長の画面（スマホ横）: 左に手牌と役、右に点数と「次へ」を並べて 1 画面に収める */
  @media (orientation: landscape) and (max-height: 500px) {
    .overlay {
      padding: 8px;
    }
    .panel {
      --tile-w: clamp(16px, 3.4vw, 26px);
      width: min(860px, 100%);
      max-height: calc(100dvh - 16px);
      padding: 14px 18px;
    }
    .split {
      display: grid;
      grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr);
      column-gap: 20px;
      align-items: start;
    }
    .hand :global(.melds) {
      --tile-w: clamp(14px, 3vw, 22px);
    }
    h2 {
      font-size: 20px;
      margin-bottom: 8px;
    }
    .total {
      font-size: 18px;
      margin-top: 6px;
    }
    .yaku li {
      padding: 3px 0;
      font-size: 14px;
    }
    .deltas {
      margin-top: 0;
    }
    .deltas th,
    .deltas td {
      padding: 5px 4px;
    }
    .next {
      width: 100%;
      margin-top: 12px;
    }
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: scale(0.96);
    }
  }
</style>
