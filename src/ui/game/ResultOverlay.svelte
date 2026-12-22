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
    class:win-colors={res.type === 'win'}
    role="dialog"
    aria-modal="true"
    aria-labelledby="result-title"
    tabindex="-1"
    style:--k={k}
    onclick={skip}
    onkeydown={onKey}
  >
    <div class="panel split" class:single={res.type === 'win' && res.wins.length === 1}>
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
                {#if w.score.yakuman.length === 0}<span class="fu">
                    {w.score.fu}符{w.score.limit === 'none' ? '' : ` ${w.score.han}翻`}
                  </span>{/if}
                <!-- 満貫に届かない手は、翻を大きく出す -->
                <span
                  class="limit"
                  class:long={w.score.limit === 'sanbaiman' || w.score.limit === 'kazoeYakuman'}
                >
                  {LIMIT_NAMES[w.score.limit] || `${w.score.han}翻`}
                </span>
              </p>
            </section>
          {/each}
        {:else}
          <h2 id="result-title" class="huge">{DRAW_REASON_NAMES[res.reason]}</h2>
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
        {#if res.type === 'win' && res.wins.length === 1}
          {#key flowKey}
            <p class="gain" style:--at="{flowWait}ms">
              {formatPoints(res.deltas[res.wins[0]!.winner] ?? 0)}<small>点</small>
            </p>
          {/key}
        {/if}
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
  {@const mine = view.pending.result.standings.find((st) => st.seat === view.seat)}
  <div class="overlay" role="dialog" aria-modal="true" aria-labelledby="final-title">
    <div class="panel final-panel">
      <h2 id="final-title">
        対局終了{#if mine}<span class="rank">{mine.rank + 1}<small>位</small></span>{/if}
      </h2>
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
  /* 画面全体を使う。和了のときは地の色ごと切り替える（--win、デザインごと） */
  .overlay {
    position: fixed;
    inset: 0;
    z-index: 20;
    overflow: auto;
    background: var(--paper);
    color: var(--ink);
    animation: fade var(--dur-long) var(--ease-out);
  }
  .win-colors {
    --paper: var(--win);
    --paper-2: var(--win);
    --ink: var(--win-ink);
    --ink-2: var(--win-ink);
    --muted: var(--win-muted);
    --rule: var(--win-ink);
    --rule-2: color-mix(in srgb, var(--win-ink) 26%, transparent);
    --surface: transparent;
    --surface-2: color-mix(in srgb, var(--win-ink) 9%, transparent);
    --accent: var(--win-ink);
    --accent-ink: var(--win);
  }
  .panel {
    --tile-w: clamp(24px, 3.5vw, 58px);
    min-height: 100%;
    max-width: 1680px;
    margin: 0 auto;
    padding: max(48px, env(safe-area-inset-top)) max(5vw, env(safe-area-inset-right))
      max(44px, env(safe-area-inset-bottom)) max(5vw, env(safe-area-inset-left));
  }
  /* 左に結果、右下に点数の動きと「次へ」 */
  .split {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(320px, 460px);
    gap: 26px 72px;
  }
  .detail {
    display: grid;
    align-content: center;
    gap: 22px;
  }
  .summary {
    align-self: end;
  }
  /*
   * 1 人の和了: 中の要素を直に格子へ並べる。手牌は端から端まで、その下に満貫などを大きく、いちばん下に役。
   * 2 人以上の和了では、1 人分ずつ上から並べる
   */
  .single {
    grid-template-rows: auto auto minmax(0, 1fr) auto;
  }
  .single .detail,
  .single .win {
    display: contents;
  }
  .single h2,
  .single .hand {
    grid-column: 1 / -1;
  }
  .single .total {
    grid-column: 1;
    grid-row: 3;
    align-self: end;
  }
  .single .yaku {
    grid-column: 1;
    grid-row: 4;
    align-self: end;
  }
  .single .summary {
    grid-column: 2;
    grid-row: 3 / 5;
  }

  h2 {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(28px, 3.1vw, 48px);
    font-weight: 900;
    line-height: 1.1;
  }
  .from {
    margin-left: 0.4em;
    font-family: var(--font-body);
    font-size: 0.5em;
    font-weight: 500;
  }
  /* 流局の名前。字数（2〜4）によらず 1 行に収める */
  .huge {
    font-size: min(13vw, 28vh);
    line-height: 1;
    letter-spacing: -0.05em;
    white-space: nowrap;
  }
  .win {
    display: grid;
    gap: 10px;
  }
  .win + .win {
    padding-top: 18px;
    border-top: var(--rule-heavy) solid var(--rule);
  }
  .hand,
  .revealed {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 2px;
  }
  .revealed {
    --tile-w: clamp(18px, 2.4vw, 36px);
  }
  .hand :global(.melds) {
    margin-left: 16px;
  }
  .winning {
    margin-left: 10px;
  }
  .who {
    align-self: center;
    width: 3.5em;
    font-size: 15px;
  }
  .yaku {
    list-style: none;
    margin: 0;
    padding: 0;
    columns: 2;
    column-gap: 40px;
  }
  .yaku li {
    position: relative;
    display: flex;
    justify-content: space-between;
    gap: 8px;
    padding: 10px 0;
    font-size: 22px;
    font-weight: 500;
    break-inside: avoid;
  }
  /* 小さな「1翻」は、極太の書体では字がつぶれるので本文の書体で出す */
  .yaku .val {
    font-weight: 600;
    white-space: nowrap;
  }
  /* 行の上の罫線（引く動きのため疑似要素にする） */
  .yaku li::after {
    content: '';
    position: absolute;
    top: 0;
    right: 0;
    left: 0;
    height: var(--rule-hair);
    background: var(--rule-2);
    transform-origin: left;
  }
  .total {
    display: flex;
    flex-direction: row-reverse;
    align-items: flex-end;
    justify-content: flex-end;
    gap: 24px;
    margin: 0;
  }
  .limit {
    color: var(--win-limit);
    font-family: var(--font-display);
    font-size: 64px;
    font-weight: 900;
    line-height: 0.95;
    letter-spacing: -0.06em;
    white-space: nowrap;
  }
  .single .limit {
    font-size: min(15vw, 30vh);
  }
  /* 「三倍満」「数え役満」は字数が多いので小さくする */
  .single .limit.long {
    font-size: min(11vw, 26vh);
  }
  .fu {
    padding-bottom: 0.5em;
    font-family: var(--font-figure);
    font-size: 26px;
    font-weight: var(--figure-weight);
    white-space: nowrap;
  }
  /* 和了した人が受け取った点 */
  .gain {
    margin: 0 0 14px;
    font-family: var(--font-figure);
    font-size: calc(clamp(60px, 7vw, 112px) * var(--figure-scale));
    font-weight: var(--figure-weight);
    line-height: 0.9;
    letter-spacing: var(--figure-tracking);
    text-align: right;
    white-space: nowrap;
    animation: fade calc(360ms * var(--k)) var(--ease-out) calc(var(--at) - 200ms * var(--k)) both;
  }
  .gain small {
    margin-left: 8px;
    font-family: var(--font-display);
    font-size: 26px;
    letter-spacing: 0;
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
    .total .fu,
    .total .limit {
      animation-name: fade;
    }
  }
  .tenpai {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 24px;
    margin: 0;
    font-size: 19px;
    font-weight: 500;
  }
  .next {
    width: 100%;
    min-height: 72px;
    margin-top: 20px;
    font-family: var(--font-display);
    font-size: 24px;
    font-weight: 900;
  }

  /* 終局: 自分の順位を大きく、右に全員の表 */
  .final-panel {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: 1fr auto;
    align-items: end;
    gap: 28px 72px;
    /* 順位の大きな数字は行の高さを詰めているので、字の上下の余白がはみ出してスクロールになるのを防ぐ */
    overflow: clip;
  }
  .final-panel h2 {
    grid-row: 1 / 3;
    align-self: stretch;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .rank {
    font-family: var(--font-figure);
    font-size: min(58vh, 36vw);
    font-weight: var(--figure-weight);
    line-height: 0.8;
    letter-spacing: var(--figure-tracking);
  }
  .rank small {
    font-family: var(--font-display);
    font-size: 0.2em;
    letter-spacing: 0;
  }
  .final {
    width: 100%;
    border-collapse: collapse;
    font-family: var(--font-figure);
    font-size: calc(26px * var(--figure-scale));
    font-weight: var(--figure-weight);
    letter-spacing: var(--figure-tracking);
  }
  .final th,
  .final td {
    padding: 14px 4px;
    border-top: var(--rule-hair) solid var(--rule-2);
    text-align: right;
  }
  .final th[scope='row'] {
    font-family: var(--font-body);
    font-size: 17px;
    font-weight: 500;
    letter-spacing: 0;
    text-align: left;
  }
  .final thead th {
    padding: 8px 4px;
    border-top: 0;
    border-bottom: var(--rule-heavy) solid var(--ink);
    font-family: var(--font-body);
    font-size: 14px;
    font-weight: 500;
    letter-spacing: 0;
  }
  .final thead th:first-child,
  .final td:first-child {
    width: 3.4em;
    padding-left: 12px;
    text-align: left;
  }
  .final thead th:last-child,
  .final td:last-child {
    padding-right: 12px;
  }
  /* 自分の行は反転する */
  .me {
    background: var(--ink);
    color: var(--paper);
  }
  .final-actions {
    display: flex;
    gap: 12px;
  }
  .final-actions .btn {
    flex: 1 1 auto;
    padding-inline: 12px;
    white-space: nowrap;
    min-height: 64px;
    font-size: 18px;
    font-weight: 600;
  }

  /* 縦長: 一列。符と翻は満貫などの横に縦書き */
  @media (orientation: portrait) {
    .panel {
      --tile-w: min(calc((100vw - 60px) / 14.4), 52px);
      padding: max(24px, env(safe-area-inset-top)) 18px max(18px, env(safe-area-inset-bottom));
    }
    .split {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: 1fr auto;
      gap: 12px;
    }
    .single {
      grid-template-rows: none;
      align-content: space-between;
    }
    .single .total,
    .single .yaku,
    .single .summary {
      grid-column: 1;
      grid-row: auto;
    }
    .single .total {
      order: 1;
    }
    .single .yaku {
      order: 2;
    }
    .single .summary {
      order: 3;
    }
    .hand {
      gap: 1px;
    }
    .hand :global(.melds) {
      margin-left: 8px;
    }
    .winning {
      margin-left: 5px;
    }
    .total {
      gap: 10px;
    }
    .single .limit {
      font-size: 36vw;
    }
    .single .limit.long {
      font-size: 23vw;
    }
    .limit {
      font-size: 48px;
    }
    .single .fu {
      font-size: 16px;
      writing-mode: vertical-rl;
    }
    .fu {
      font-size: 18px;
    }
    .huge {
      font-size: 23vw;
    }
    .yaku {
      column-gap: 20px;
    }
    .yaku li {
      padding: 6px 0;
      font-size: clamp(15px, 4vw, 24px);
    }
    .gain {
      margin: 0;
      font-size: calc(clamp(48px, 15.5vw, 100px) * var(--figure-scale));
    }
    .gain small {
      font-size: 18px;
    }
    .summary :global(.flow) {
      width: min(84%, 440px);
      margin-top: 14px;
    }
    .next {
      min-height: 56px;
      margin-top: 14px;
      font-size: 20px;
    }
    .final-panel {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: 1fr auto auto;
    }
    .final-panel h2 {
      grid-row: auto;
    }
    .rank {
      font-size: 62vw;
    }
    .final {
      font-size: calc(21px * var(--figure-scale));
    }
  }
  /* 背の低い縦長のスマホ（SE など）: 「次の局へ」まで 1 画面に収める */
  @media (orientation: portrait) and (max-height: 720px) {
    .panel {
      padding-top: max(16px, env(safe-area-inset-top));
      padding-bottom: max(14px, env(safe-area-inset-bottom));
    }
    .single .limit {
      font-size: 27vw;
    }
    .gain {
      font-size: calc(46px * var(--figure-scale));
    }
    .summary :global(.flow) {
      width: 74%;
      margin-top: 6px;
    }
    .next {
      margin-top: 8px;
    }
    .rank {
      font-size: 44vw;
    }
  }
  /* 背の低い PC の窓: 点数の動きを右の列の上から使い、詰めて 1 画面に収める */
  @media (orientation: landscape) and (max-height: 760px) {
    .panel {
      --tile-w: clamp(24px, 2.9vw, 44px);
      padding-top: 28px;
      padding-bottom: 24px;
    }
    .single .summary {
      grid-row: 1 / 5;
    }
    .single h2,
    .single .hand {
      grid-column: 1;
    }
    .yaku li {
      padding: 7px 0;
      font-size: 19px;
    }
    .next {
      min-height: 60px;
    }
  }
  /* 背の低い横長の画面（スマホ横） */
  @media (orientation: landscape) and (max-height: 560px) {
    .panel {
      --tile-w: clamp(16px, 3.1vw, 30px);
      padding-top: 12px;
      padding-bottom: 12px;
    }
    .split {
      grid-template-columns: minmax(0, 1fr) 270px;
      gap: 6px 26px;
    }
    .single .summary {
      grid-row: 1 / 5;
    }
    .single h2,
    .single .hand {
      grid-column: 1;
    }
    h2 {
      font-size: 20px;
    }
    .huge {
      font-size: 24vh;
    }
    .detail {
      gap: 10px;
    }
    .hand {
      gap: 1px;
    }
    .hand :global(.melds) {
      margin-left: 8px;
    }
    .single .limit {
      font-size: 28vh;
    }
    .single .limit.long {
      font-size: 22vh;
    }
    .limit {
      font-size: 32px;
    }
    .fu {
      font-size: 16px;
    }
    .total {
      gap: 12px;
    }
    .yaku li {
      padding: 4px 0;
      font-size: 15px;
    }
    .gain {
      margin: 0;
      font-size: calc(48px * var(--figure-scale));
    }
    .gain small {
      font-size: 16px;
    }
    .summary :global(.flow) {
      margin-top: 12px;
    }
    .next {
      min-height: 46px;
      margin-top: 8px;
      font-size: 18px;
    }
    .final-panel {
      gap: 10px 32px;
    }
    .final {
      font-size: calc(18px * var(--figure-scale));
    }
    .final th,
    .final td {
      padding-top: 6px;
      padding-bottom: 6px;
    }
    .final-actions .btn {
      min-height: 46px;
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
      letter-spacing: -0.06em;
      clip-path: inset(0 -0.5em 0 0);
    }
  }
</style>
