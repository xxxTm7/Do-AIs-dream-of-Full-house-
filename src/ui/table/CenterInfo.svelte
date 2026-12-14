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
    <div class="sub">
      <span aria-label="積み棒">{view.table.honba}本場</span>
      <span aria-label="供託">供託 {view.table.riichiSticks}</span>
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
    border-radius: 14px;
    background: var(--table-deep);
    box-shadow: inset 0 0 0 1px var(--table-line);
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
    font-size: 22px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }
  .sub {
    display: flex;
    gap: 10px;
    justify-content: center;
    font-size: 13px;
    color: var(--text-dim);
  }
  .remain {
    font-size: 14px;
    font-variant-numeric: tabular-nums;
  }
  /* 文字は回転させず、各席の方向の辺に置く */
  .seat {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 6px;
    font-variant-numeric: tabular-nums;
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
    border-radius: 6px;
    font-size: 15px;
    color: var(--text-dim);
    box-shadow: inset 0 0 0 1px var(--table-line);
  }
  .wind.dealer {
    color: var(--table-deep);
    background: var(--accent);
  }
  .score {
    font-size: 17px;
  }
  .pos1 .score,
  .pos3 .score {
    writing-mode: vertical-rl;
    text-orientation: mixed;
    font-size: 15px;
  }
  .turn .score {
    color: var(--accent);
  }
  .turn::after {
    content: '';
    position: absolute;
    border-radius: 2px;
    background: var(--accent);
  }
  .pos0.turn::after {
    bottom: -7px;
    left: 50%;
    width: 64px;
    margin-left: -32px;
    height: 3px;
  }
  .pos2.turn::after {
    top: -7px;
    left: 50%;
    width: 64px;
    margin-left: -32px;
    height: 3px;
  }
  .pos1.turn::after,
  .pos3.turn::after {
    top: 50%;
    height: 64px;
    margin-top: -32px;
    width: 3px;
  }
  .pos1.turn::after {
    right: -6px;
  }
  .pos3.turn::after {
    left: -6px;
  }
  .stick {
    position: absolute;
    border-radius: 3px;
    background: #f1ece0;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.15);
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
    background: var(--ink-red);
  }
</style>
