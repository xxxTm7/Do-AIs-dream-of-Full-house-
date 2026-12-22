<!-- 4 人（三麻は 3 人）の点数表。卓の中央の点数は遠近で小さくなるので、卓の外で読める大きさで出す -->
<script lang="ts">
  import { seatWindOf, type Seat } from '../../engine/state';
  import type { PlayerView } from '../../engine/view';
  import { formatPoints, WIND_CHARS } from '../labels';

  interface Props {
    view: PlayerView;
  }
  let { view }: Props = $props();
  const n = $derived(view.rules.players);

  function nameOf(rel: number): string {
    if (rel === 0) return 'あなた';
    if (rel === 1) return '下家';
    return n === 3 || rel === 3 ? '上家' : '対面';
  }
  const turnSeat = $derived(view.pending.kind === 'turn' ? view.pending.seat : null);
  /*
   * 局の結果を出している間と、その前のアガリやめの確認の間は、卓の中央の点数と同じく局の前の点数を出す
   * （結果を先に見せない）。確認の間は点数の増減を受け取れないので、直前に出していた点数を使う
   */
  let before: readonly number[] | null = null;
  const scores = $derived.by(() => {
    const p = view.pending;
    if (p.kind === 'yame' && before) return before;
    const held = p.kind === 'roundEnd' ? p.result.deltas : null;
    before = view.scores.map((v, i) => v - (held?.[i] ?? 0));
    return before;
  });
  const rows = $derived(
    Array.from({ length: n }, (_, rel) => {
      const seat = ((view.seat + rel) % n) as Seat;
      const wind = seatWindOf(seat, view.table.dealer, n);
      return {
        seat,
        name: nameOf(rel),
        wind: WIND_CHARS[wind],
        dealer: wind === 0,
        riichi: view.round?.players[seat]?.riichi === true,
        score: scores[seat] ?? 0,
      };
    }),
  );
</script>

<ol class="scores" aria-label="点数">
  {#each rows as r (r.seat)}
    <li class:me={r.seat === view.seat} class:turn={r.seat === turnSeat}>
      <span class="wind" class:dealer={r.dealer}>{r.wind}</span>
      <span class="name">{r.name}</span>
      <span class="riichi">
        {#if r.riichi}<b>立直</b>{/if}
      </span>
      <span class="score">{formatPoints(r.score)}</span>
    </li>
  {/each}
</ol>

<style>
  .scores {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    position: relative;
    display: grid;
    grid-template-columns: 24px auto 1fr auto;
    align-items: center;
    gap: 8px;
    height: 54px;
    border-top: var(--rule-hair) solid var(--rule-2);
  }
  .me {
    border-top: var(--rule-heavy) solid var(--ink);
  }
  /* 手番: 行の左に太い縦線 */
  .turn::before {
    position: absolute;
    inset: 8px auto 8px -12px;
    width: 4px;
    background: var(--ink);
    content: '';
  }
  .wind {
    font-family: var(--font-display);
    font-size: 20px;
    font-weight: 900;
  }
  .wind.dealer {
    color: var(--dealer);
  }
  .name {
    font-size: 13px;
    color: var(--muted);
    white-space: nowrap;
  }
  .riichi b {
    padding: 1px 6px;
    background: var(--ink);
    color: var(--paper);
    font-size: 12px;
    font-weight: 500;
    white-space: nowrap;
  }
  .score {
    font-family: var(--font-figure);
    font-size: calc(30px * var(--figure-scale));
    font-weight: var(--figure-weight);
    font-variant-numeric: tabular-nums;
    line-height: 1;
    letter-spacing: var(--figure-tracking);
  }
  /* 縦長: 卓の上に横に並べる */
  @media (orientation: portrait) {
    .scores {
      display: grid;
      grid-auto-columns: minmax(0, 1fr);
      grid-auto-flow: column;
      gap: 10px;
    }
    li {
      grid-template-columns: auto auto minmax(0, 1fr);
      gap: 1px 5px;
      height: auto;
      padding: 6px 0 2px;
    }
    .me,
    li {
      border-top-width: 2px;
    }
    .turn::before {
      inset: -2px 0 auto;
      width: auto;
      height: 5px;
    }
    .wind {
      font-size: 15px;
    }
    .name {
      font-size: 11px;
    }
    .riichi {
      justify-self: end;
    }
    .riichi b {
      padding: 0 3px;
      font-size: 10px;
    }
    .score {
      grid-column: 1 / -1;
      font-size: calc(clamp(19px, 5.7vw, 34px) * var(--figure-scale));
    }
  }
  /* 背の低い横長 */
  @media (orientation: landscape) and (max-height: 560px) {
    li {
      grid-template-columns: 18px auto 1fr auto;
      gap: 5px;
      height: 27px;
    }
    .turn::before {
      inset: 5px auto 5px -8px;
      width: 3px;
    }
    .wind {
      font-size: 14px;
    }
    .name {
      font-size: 11px;
    }
    .riichi b {
      padding: 0 3px;
      font-size: 10px;
    }
    .score {
      font-size: calc(18px * var(--figure-scale));
    }
  }
</style>
