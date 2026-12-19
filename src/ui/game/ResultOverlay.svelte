<script lang="ts">
  import { onMount } from 'svelte';
  import type { Seat } from '../../engine/state';
  import type { TileId } from '../../engine/tile';
  import type { PlayerView } from '../../engine/view';
  import { motionMs } from '../display.svelte';
  import { DRAW_REASON_NAMES, formatPoints, LIMIT_NAMES } from '../labels';
  import { revealPlan } from './reveal-plan';
  import MeldRow from '../table/MeldRow.svelte';
  import Tile from '../table/Tile.svelte';
  import PointFlow from './PointFlow.svelte';

  interface Props {
    view: PlayerView;
    onNext: () => void;
    onExit: () => void;
    /** 終局後に牌譜の検討を開く（牌譜を残せなかったときは渡さない） */
    onReview?: (() => void) | undefined;
  }
  let { view, onNext, onExit, onReview }: Props = $props();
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

  /*
   * 和了の役の読み上げ（音声なし）: 役を 1 行ずつ、罫線を引いてから名前と翻を出す。
   * 役を出し終えたら符・翻と満貫などを出し、その後で点数の移動の図を始める。
   * 尺は動きの設定に従い、「なし」なら最初から全部出す。途中で画面を押すと残りを一度に出す。
   */
  const k = motionMs(1000) / 1000;
  const plan = $derived(
    view.pending.kind === 'roundEnd' && view.pending.result.type === 'win'
      ? revealPlan(view.pending.result.wins, k)
      : revealPlan([], k),
  );
  const t0 = performance.now();
  let revealed = $state(k === 0);
  /** 点数の図の開始待ち。飛ばしたときは 0 にして図を描き直す */
  let flowDelay = $state<number | null>(null);
  let flowKey = $state(0);
  const flowWait = $derived(flowDelay ?? plan.flowAt);

  onMount(() => {
    if (revealed) return;
    const id = setTimeout(() => (revealed = true), plan.flowAt);
    return () => clearTimeout(id);
  });

  /** 残りの演出を飛ばす。点数の図がまだ始まっていなければ、すぐ始める */
  function skip(): void {
    if (revealed) return;
    revealed = true;
    if (performance.now() - t0 < plan.flowAt) {
      flowDelay = 0;
      flowKey++;
    }
  }
  /** 演出の途中なら Enter・Space・Esc で残りを出す（「次へ」に焦点があっても、まず演出を終える） */
  function onKey(e: KeyboardEvent): void {
    if (revealed || !['Enter', ' ', 'Escape'].includes(e.key)) return;
    e.preventDefault();
    skip();
  }
  function next(): void {
    if (revealed) onNext();
    else skip();
  }
</script>

{#if view.pending.kind === 'roundEnd'}
  {@const res = view.pending.result}
  <div
    class="overlay"
    class:done={revealed}
    role="dialog"
    aria-modal="true"
    aria-labelledby="result-title"
    tabindex="-1"
    style:--k={k}
    onclick={skip}
    onkeydown={onKey}
  >
    <div class="panel keyline split">
      <div class="detail">
        {#if res.type === 'win'}
          {#each res.wins as w, i (i)}
            {@const p = plan.wins[i]!}
            <section class="win" style:--at="{p.start}ms">
              <h2 id={i === 0 ? 'result-title' : undefined} class="reveal">
                {seatName(w.winner)}の{w.loser === null ? 'ツモ' : 'ロン'}
                {#if w.loser !== null}<span class="from">{seatName(w.loser)}から</span>{/if}
              </h2>
              <div class="hand reveal">
                {#each sortTiles(w.hand.filter((t) => t !== w.winningTile)) as t (t)}<Tile
                    tile={t}
                    {red}
                  />{/each}
                <span class="winning"><Tile tile={w.winningTile} {red} highlight /></span>
                <MeldRow melds={w.melds} kita={[]} owner={w.winner} players={n} {red} />
              </div>
              <ul class="yaku" class:yakuman={p.yakuman}>
                {#each p.rows as r (r.key)}
                  <li style:--at="{r.at}ms">
                    <span class="name">{r.name}</span><span class="val">{r.value}</span>
                  </li>
                {/each}
              </ul>
              <p class="total" style:--at="{p.totalAt}ms">
                {#if w.score.yakuman.length === 0}<span class="fu">{w.score.fu}符 {w.score.han}翻</span>{/if}
                <span class="limit">{LIMIT_NAMES[w.score.limit]}</span>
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
        {#key flowKey}
          <PointFlow {view} deltas={res.deltas} transfers={res.transfers} {seatName} delay={flowWait} />
        {/key}
        <button
          class="btn btn-primary next"
          onclick={(e) => {
            e.stopPropagation();
            next();
          }}
        >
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
      <div class="final-actions">
        {#if onReview}
          <button class="btn btn-primary" onclick={onReview}>Review</button>
        {/if}
        <button class={['btn', onReview ? 'btn-quiet' : 'btn-primary']} onclick={onExit}>
          タイトルへ戻る
        </button>
      </div>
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
    /* 結果の画面は角丸を使わない（作成者の指定、2026-12-14） */
    --radius-pill: 0;
    --radius-card: 0;
    --radius-field: 0;
    background: var(--scrim);
    z-index: 20;
    animation: fade var(--dur-long) var(--ease-out);
  }
  /* 二重線の枠。影も角丸も付けない */
  .panel {
    --tile-w: clamp(20px, 5.2vw, 34px);
    width: min(700px, 100%);
    max-height: calc(100dvh - 32px);
    overflow: auto;
    padding: 24px 28px;
    background: var(--paper-2);
    animation: rise var(--dur-long) var(--ease-out);
  }
  h2 {
    margin: 0 0 14px;
    font-family: var(--font-display);
    font-size: 34px;
    font-weight: var(--display-weight);
    line-height: 1.1;
    letter-spacing: var(--tracking-display);
  }
  .from {
    font-family: var(--font-body);
    font-size: 17px;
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
    font-size: 16px;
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
    position: relative;
    display: flex;
    justify-content: space-between;
    padding: 6px 0;
    font-size: 21px;
    break-inside: avoid;
  }
  .yaku li span + span {
    font-family: var(--font-figure);
    font-weight: 500;
    color: var(--ink-2);
  }
  /* 行の下の罫線（引く動きのため疑似要素にする） */
  .yaku li::after {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: var(--rule-hair);
    background: var(--rule-2);
    transform-origin: left;
  }
  .total {
    position: relative;
    margin: 12px 0 0;
    padding-top: 8px;
    font-family: var(--font-display);
    font-size: 30px;
    font-weight: var(--display-weight);
    letter-spacing: var(--tracking-display);
    text-align: right;
  }
  /* 合計の上の太めの罫線。右から左へ引く */
  .total::before {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    width: min(100%, 320px);
    height: var(--rule-hair);
    background: var(--rule);
    transform-origin: right;
  }
  .fu,
  .limit {
    display: inline-block;
  }

  /*
   * 役の読み上げ。罫線を引き → 役の名前を左から書き出し → 翻を置く、を 1 行ずつ。
   * 時刻は --at（reveal-plan.ts）、尺は --k（動きの設定の倍率）。
   */
  .win .reveal {
    animation: settle calc(420ms * var(--k)) var(--ease-out) var(--at) both;
  }
  .yaku li::after {
    animation: rule calc(360ms * var(--k)) var(--ease-out) var(--at) both;
  }
  .yaku li .name {
    animation: write calc(300ms * var(--k)) var(--ease-out) calc(var(--at) + 60ms * var(--k)) both;
  }
  .yaku li .val {
    animation: place calc(260ms * var(--k)) var(--ease-out) calc(var(--at) + 170ms * var(--k)) both;
  }
  .yakuman li .name {
    animation-duration: calc(520ms * var(--k));
  }
  .total::before {
    animation: rule calc(380ms * var(--k)) var(--ease-out) var(--at) both;
  }
  .total .fu {
    animation: place calc(300ms * var(--k)) var(--ease-out) calc(var(--at) + 120ms * var(--k)) both;
  }
  /* 満貫などは字間を締めながら書き出す */
  .total .limit {
    animation: stamp calc(460ms * var(--k)) var(--ease-out) calc(var(--at) + 160ms * var(--k)) both;
  }
  .done .win .reveal,
  .done .yaku li::after,
  .done .yaku li .name,
  .done .yaku li .val,
  .done .total::before,
  .done .total .fu,
  .done .total .limit {
    animation: none;
  }
  /* 動きを減らす設定: 動かさず、順に浮かび上がるだけにする */
  @media (prefers-reduced-motion: reduce) {
    .win .reveal,
    .yaku li::after,
    .yaku li .name,
    .yaku li .val,
    .total::before,
    .total .fu,
    .total .limit {
      animation-name: fade;
    }
  }
  .tenpai {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 16px;
    font-size: 17px;
  }
  .summary :global(.flow) {
    margin-top: 16px;
  }
  .deltas {
    width: 100%;
    margin-top: 16px;
    border-collapse: collapse;
    font-family: var(--font-figure);
    font-size: 18px;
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
    font-size: 14px;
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
    font-size: 18px;
  }
  /* 終局: 検討とタイトルへ戻るを並べる */
  .final-actions {
    display: flex;
    justify-content: center;
    gap: 12px;
    margin-top: 20px;
  }
  .final-actions .btn {
    min-width: 180px;
    font-size: 18px;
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
      font-size: 24px;
      margin-bottom: 8px;
    }
    .total {
      font-size: 22px;
      margin-top: 6px;
    }
    .yaku li {
      padding: 3px 0;
      font-size: 18px;
    }
    .summary :global(.flow) {
      margin-top: 0;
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
  @keyframes settle {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
  @keyframes rule {
    from {
      transform: scaleX(0);
    }
  }
  @keyframes write {
    from {
      opacity: 0;
      clip-path: inset(0 100% 0 0);
      transform: translateX(-8px);
    }
    to {
      opacity: 1;
      clip-path: inset(0 0 0 0);
      transform: none;
    }
  }
  @keyframes place {
    from {
      opacity: 0;
      transform: translateY(4px);
    }
  }
  @keyframes stamp {
    from {
      opacity: 0;
      letter-spacing: 0.32em;
      clip-path: inset(0 100% 0 0);
    }
    to {
      opacity: 1;
      letter-spacing: var(--tracking-display);
      clip-path: inset(0 -0.5em 0 0);
    }
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: scale(0.96);
    }
  }
</style>
