<script lang="ts">
  import { seatWindOf, type Seat } from '../../engine/state';
  import type { PlayerView } from '../../engine/view';
  import { formatPoints, roundLabel, WIND_CHARS } from '../labels';

  interface Props {
    view: PlayerView;
    /** 席 → 画面上の位置（0=下 1=右 2=上 3=左） */
    posOf: (seat: Seat) => number;
    turnSeat: Seat | null;
  }
  let { view, posOf, turnSeat }: Props = $props();
  const n = $derived(view.rules.players);
  const seats = $derived(Array.from({ length: n }, (_, i) => i as Seat));
</script>

<div class="center">
  <div class="round">
    <div class="name">{roundLabel(view.table, view.extension)}</div>
    <!-- 供託（千点棒）と積み棒（百点棒）: 棒の形と本数で見せる。0 本は薄く -->
    <div class="sticks">
      {#each [{ kind: 'k1000', count: view.table.riichiSticks, label: '供託' }, { kind: 'k100', count: view.table.honba, label: '積み棒' }] as st (st.kind)}
        <span
          class="pile"
          class:zero={st.count === 0}
          aria-label="{st.label} {st.count}本"
          title="{st.label} {st.count}本"
        >
          <span class="bar {st.kind}" aria-hidden="true"></span>
          {#key st.count}<span class="count">{st.count}</span>{/key}
        </span>
      {/each}
    </div>
    {#if view.round}
      <div class="remain" aria-label="残り枚数">残り {view.round.wallRemaining}</div>
    {/if}
  </div>
  {#each seats as seat (seat)}
    {@const wind = seatWindOf(seat, view.table.dealer, n)}
    {@const pos = posOf(seat)}
    <div class="seat pos{pos}" class:turn={turnSeat === seat}>
      <span class="wind" class:dealer={wind === 0}>{WIND_CHARS[wind]}</span>
      <span class="score">{formatPoints(view.scores[seat] ?? 0)}</span>
      {#if view.round?.players[seat]?.riichi}
        <span class="stick" aria-label="立直"></span>
      {/if}
    </div>
  {/each}
</div>

<style>
  .center {
    position: absolute;
    left: 250px;
    top: 250px;
    width: 220px;
    height: 220px;
    background: var(--paper-3);
    box-shadow:
      inset 0 0 0 var(--rule-hair) var(--rule),
      inset 0 0 0 calc(var(--keyline-gap) + var(--rule-hair)) var(--paper-3),
      inset 0 0 0 calc(var(--keyline-gap) + var(--rule-hair) * 2) var(--rule-2);
  }
  .round {
    position: absolute;
    inset: 50px 56px;
    display: grid;
    place-content: center;
    text-align: center;
    gap: 4px;
  }
  .name {
    font-family: var(--font-display);
    font-size: 28px;
    font-weight: var(--display-weight);
    line-height: 1.05;
    letter-spacing: var(--tracking-display);
  }
  .sticks {
    display: grid;
    gap: 5px;
    justify-items: center;
    margin: 2px 0;
  }
  .pile {
    display: flex;
    align-items: center;
    gap: 8px;
    transition: opacity var(--dur-short) var(--ease-out);
  }
  .pile.zero {
    opacity: 0.35;
  }
  /* 点棒: 白い棒。千点棒は中央に赤い点 1 つ、百点棒は黒い点を 2 列 4 個ずつ */
  .bar {
    position: relative;
    width: 44px;
    height: 8px;
    border-radius: 2px;
    background: var(--ink);
  }
  .k1000::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: 5px;
    height: 5px;
    margin: -2.5px 0 0 -2.5px;
    border-radius: 50%;
    background: oklch(58% 0.2 25);
  }
  .k100 {
    background:
      radial-gradient(circle, var(--accent-ink) 1.1px, transparent 1.5px) 3px 0 / 4.5px 4px repeat,
      var(--ink);
    background-clip: content-box, border-box;
  }
  .k100 {
    padding: 0 12px;
  }
  .count {
    min-width: 1.2em;
    font-family: var(--font-figure);
    font-size: 17px;
    font-weight: 500;
    line-height: 1;
    color: var(--ink);
    text-align: left;
    animation: bump 0.45s var(--spring);
  }
  .zero .count {
    animation: none;
  }
  @keyframes bump {
    from {
      scale: 1.5;
    }
  }
  .remain {
    font-family: var(--font-figure);
    font-size: 13px;
    font-weight: 500;
    color: var(--ink-2);
  }
  /* 文字は回転させず、各席の方向の辺に置く */
  .seat {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .pos0 {
    left: 0;
    right: 0;
    bottom: 10px;
    justify-content: center;
  }
  .pos2 {
    left: 0;
    right: 0;
    top: 10px;
    justify-content: center;
  }
  .pos1,
  .pos3 {
    top: 0;
    bottom: 0;
    flex-direction: column;
    justify-content: center;
  }
  .pos1 {
    right: 8px;
  }
  .pos3 {
    left: 8px;
  }
  .wind {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    font-size: 14px;
    font-weight: 500;
    color: var(--muted);
    box-shadow: inset 0 0 0 var(--rule-hair) var(--rule-2);
  }
  /* 親は塗りを反転 */
  .wind.dealer {
    color: var(--accent-ink);
    background: var(--ink);
    box-shadow: none;
  }
  .score {
    font-family: var(--font-figure);
    font-size: 16px;
    font-weight: 500;
    color: var(--ink-2);
  }
  .pos1 .score,
  .pos3 .score {
    writing-mode: vertical-rl;
    text-orientation: mixed;
    font-size: 14px;
  }
  /* 手番: 点数を白くし、辺に太い線を引く */
  .turn .score {
    color: var(--ink);
  }
  .turn::after {
    content: '';
    position: absolute;
    background: var(--ink);
  }
  .pos0.turn::after {
    bottom: -7px;
    left: 50%;
    width: 64px;
    margin-left: -32px;
    height: var(--rule-heavy);
  }
  .pos2.turn::after {
    top: -7px;
    left: 50%;
    width: 64px;
    margin-left: -32px;
    height: var(--rule-heavy);
  }
  .pos1.turn::after,
  .pos3.turn::after {
    top: 50%;
    height: 64px;
    margin-top: -32px;
    width: var(--rule-heavy);
  }
  .pos1.turn::after {
    right: -6px;
  }
  .pos3.turn::after {
    left: -6px;
  }
  /* 立直棒: 白い棒に紙の色の点（色を増やさない） */
  .stick {
    position: absolute;
    background: var(--ink);
  }
  .pos0 .stick,
  .pos2 .stick {
    left: 50%;
    width: 80px;
    margin-left: -40px;
    height: 6px;
  }
  .pos0 .stick {
    top: -14px;
  }
  .pos2 .stick {
    bottom: -14px;
  }
  .pos1 .stick,
  .pos3 .stick {
    top: 50%;
    height: 80px;
    margin-top: -40px;
    width: 6px;
  }
  .pos1 .stick {
    left: -14px;
  }
  .pos3 .stick {
    right: -14px;
  }
  .stick::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 50%;
    width: 4px;
    height: 4px;
    margin: -2px 0 0 -2px;
    border-radius: 50%;
    background: var(--paper-3);
  }
</style>
