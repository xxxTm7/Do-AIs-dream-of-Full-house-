<script lang="ts">
  import { seatWindOf, type Seat } from '../../engine/state';
  import type { PlayerView } from '../../engine/view';
  import { onDestroy, untrack } from 'svelte';
  import { motionMs } from '../display.svelte';
  import { formatDelta, formatPoints, roundLabel, WIND_CHARS } from '../labels';

  interface Props {
    view: PlayerView;
    /** 席 → 画面上の位置（0=下 1=右 2=上 3=左） */
    posOf: (seat: Seat) => number;
    turnSeat: Seat | null;
  }
  let { view, posOf, turnSeat }: Props = $props();
  const n = $derived(view.rules.players);
  const seats = $derived(Array.from({ length: n }, (_, i) => i as Seat));

  /*
   * 卓の点数は、局の結果を出している間は局の前の値のまま据え置き、
   * 結果を閉じて次の局へ進むときにメーターのように数え上げて反映する（増減の札も一緒に出す）。
   * アガリやめの確認の間も同じく据え置く。立直棒などの局の途中の増減はすぐ反映する。
   */
  const COUNT_MS = 1400;
  const GAIN_HOLD_MS = 1400;
  let shown = $state<number[]>(untrack(() => initialScores()));
  let gain = $state<number[] | null>(null);
  /** 増減の札が出ている時間（現れて、数え終えるまで留まり、消える） */
  let gainLife = $state(0);
  /** 前回、結果の表示のために値を据え置いていたか */
  let held = untrack(() => view.pending.kind === 'roundEnd');
  let anim: { from: number[]; to: number[]; t0: number; dur: number } | null = null;
  let raf = 0;
  let gainTimer: ReturnType<typeof setTimeout> | undefined;

  function initialScores(): number[] {
    const p = view.pending;
    return p.kind === 'roundEnd'
      ? view.scores.map((v, i) => v - (p.result.deltas[i] ?? 0))
      : [...view.scores];
  }

  function frame(now: number): void {
    if (!anim) return;
    const t = Math.min(1, (now - anim.t0) / anim.dur);
    const e = 1 - (1 - t) ** 3;
    const a = anim;
    shown = a.to.map((to, i) => Math.round(((a.from[i] ?? to) + (to - (a.from[i] ?? to)) * e) / 100) * 100);
    if (t < 1) {
      raf = requestAnimationFrame(frame);
      return;
    }
    shown = [...a.to];
    anim = null;
    gainTimer = setTimeout(() => (gain = null), GAIN_HOLD_MS + 50);
  }

  $effect(() => {
    const target = [...view.scores];
    const p = view.pending;
    if (p.kind === 'roundEnd') {
      held = true;
      untrack(() => {
        cancelAnimationFrame(raf);
        anim = null;
        clearTimeout(gainTimer);
        gain = null;
        shown = target.map((v, i) => v - (p.result.deltas[i] ?? 0));
      });
      return;
    }
    // アガリやめの確認（オーラスの親の和了・聴牌）: エンジンはもう点数を動かしているが、結果の画面の前なので
    // 局の前の値（今出している値）のまま据え置く。結果を閉じて終局・次の局へ進むときに数え上げる
    if (p.kind === 'yame') {
      held = true;
      return;
    }
    untrack(() => {
      if (anim) {
        anim.to = target;
        return;
      }
      const from = [...shown];
      const dur = motionMs(COUNT_MS);
      if (!held || dur === 0 || from.every((v, i) => v === target[i])) {
        held = false;
        shown = target;
        return;
      }
      held = false;
      const diff = target.map((v, i) => v - (from[i] ?? v));
      gain = diff.some((d) => d !== 0) ? diff : null;
      gainLife = dur + GAIN_HOLD_MS;
      anim = { from, to: target, t0: performance.now(), dur };
      raf = requestAnimationFrame(frame);
    });
  });
  onDestroy(() => {
    cancelAnimationFrame(raf);
    clearTimeout(gainTimer);
  });
</script>

<div class="center">
  <div class="round">
    <div class="name" class:long={view.extension}>{roundLabel(view.table, view.extension)}</div>
    {#if view.round}
      <div class="remain" aria-label="残り枚数">残り {view.round.wallRemaining}</div>
    {/if}
  </div>
  {#each seats as seat (seat)}
    {@const wind = seatWindOf(seat, view.table.dealer, n)}
    {@const pos = posOf(seat)}
    <div class="seat pos{pos}" class:turn={turnSeat === seat}>
      <span class="wind" class:dealer={wind === 0}>{WIND_CHARS[wind]}</span>
      <span class="score-wrap">
        <span class="score" class:counting={gain !== null}>{formatPoints(shown[seat] ?? 0)}</span>
        {#if gain && (gain[seat] ?? 0) !== 0}
          {@const g = gain[seat] ?? 0}
          <span class="gain" class:plus={g > 0} style:--life="{gainLife}ms">{formatDelta(g)}</span>
        {/if}
      </span>
      {#if view.round?.players[seat]?.riichi}
        <span class="stick" aria-label="立直"></span>
      {/if}
    </div>
  {/each}
</div>

<style>
  .center {
    position: absolute;
    left: 244px;
    top: 244px;
    width: 232px;
    height: 232px;
    /* 中央の台はどのデザインでも黒く、文字は白い。立体の卓では台を 3D で描く（Board.svelte） */
    --ink: #ffffff;
    --ink-2: #ffffffd9;
    --muted: #ffffffa6;
    background: linear-gradient(160deg, #1b2022, #0b0d0e 46%);
    color: var(--ink);
  }
  /* 台の縁に沿う細い線 */
  .center::before {
    position: absolute;
    inset: 5px;
    border: 1px solid color-mix(in srgb, var(--table-line) 72%, transparent);
    content: '';
  }
  .round {
    position: absolute;
    inset: 44px 36px;
    display: grid;
    place-content: center;
    text-align: center;
    gap: 4px;
  }
  .name {
    font-family: var(--font-display);
    font-size: 44px;
    font-weight: 900;
    line-height: 1;
    letter-spacing: -0.03em;
    white-space: nowrap;
  }
  .name.long {
    font-size: 30px;
  }
  .remain {
    font-family: var(--font-figure);
    font-size: 15px;
    font-weight: var(--figure-weight);
    letter-spacing: 0.04em;
    color: var(--muted);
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
  /* 方角の字。隣の点数の数字と同じくらいの高さに見える大きさ */
  .wind {
    display: inline-grid;
    place-items: center;
    width: 28px;
    height: 28px;
    font-family: var(--font-display);
    font-size: 24px;
    font-weight: 900;
    line-height: 1;
    color: var(--muted);
  }
  /* 親の方角は色の付いた字で示す */
  .wind.dealer {
    color: var(--dealer-dark);
  }
  .score {
    font-family: var(--font-figure);
    font-size: calc(26px * var(--figure-scale));
    font-weight: var(--figure-weight);
    line-height: 1;
    letter-spacing: var(--figure-tracking);
    color: var(--ink-2);
  }
  .pos1 .score,
  .pos3 .score {
    writing-mode: vertical-rl;
    text-orientation: mixed;
    font-size: calc(22px * var(--figure-scale));
  }
  /* 点数を数え上げている間は白く */
  .score.counting {
    color: var(--ink);
  }
  /* 局の精算の増減。点数の内側（卓の中央寄り）に出して、数え終えたら消える */
  .gain {
    position: absolute;
    font-family: var(--font-figure);
    font-size: 16px;
    font-weight: var(--figure-weight);
    letter-spacing: 0;
    color: var(--muted);
    white-space: nowrap;
    animation: gain-life var(--life) linear both;
  }
  .gain.plus {
    color: var(--ink);
  }
  .score-wrap {
    position: relative;
    display: inline-flex;
  }
  /* 上下の席は点数の内側（卓の中央寄り）で、台の幅の中央に置く（点数に揃えると、右の席の増減と重なる） */
  .pos0 .score-wrap,
  .pos2 .score-wrap {
    position: static;
  }
  .pos0 .gain,
  .pos2 .gain {
    left: 0;
    right: 0;
    text-align: center;
  }
  .pos0 .gain {
    bottom: calc(100% + 2px);
  }
  .pos2 .gain {
    top: calc(100% + 2px);
  }
  /*
   * 左右の席の点数は縦書きで長いので、増減は横書きの小さな字で方角の字の上に置く
   * （点数の下は手前の席の点数と、内側は局の文字と重なるため）
   */
  .pos1 .gain,
  .pos3 .gain {
    bottom: calc(100% + 30px);
    font-size: 13px;
  }
  .pos1 .gain {
    right: 0;
  }
  .pos3 .gain {
    left: 0;
  }
  @keyframes gain-life {
    0% {
      opacity: 0;
      translate: 0 3px;
    }
    12% {
      opacity: 1;
      translate: 0 0;
    }
    82% {
      opacity: 1;
    }
    100% {
      opacity: 0;
    }
  }
  /* 手番: 点数を白くし、辺に色の付いた太い線を引く */
  .turn .score {
    color: var(--ink);
  }
  .turn::after {
    content: '';
    position: absolute;
    background: var(--turn);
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
    background: #0b0d0e;
  }
</style>
