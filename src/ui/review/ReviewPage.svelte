<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import type { Seat } from '../../engine/state';
  import { isRed, kindOf, type TileId } from '../../engine/tile';
  import { doraKindOf } from '../../engine/hand/dora';
  import type { FinishedGame } from '../../storage/games';
  import Board from '../table/Board.svelte';
  import MeldRow from '../table/MeldRow.svelte';
  import Tile from '../table/Tile.svelte';
  import { setDoraContext } from '../table/dora-context';
  import { WIND_CHARS } from '../labels';
  import { ReviewSession } from './session.svelte';
  import ReviewLoading from './ReviewLoading.svelte';
  import { actionLabel, actionTiles, formatProb, formatPt } from './labels';

  interface Props {
    game: FinishedGame;
    onClose: () => void;
  }
  let { game, onClose }: Props = $props();

  // 対局ごとに 1 つ（game が変わるときは親が作り直す）
  // svelte-ignore state_referenced_locally
  const session = new ReviewSession(game);
  onMount(() => session.start());
  onDestroy(() => session.dispose());

  const n = session.players;
  const red = session.game.paifu.rules.redFives;
  const view = $derived(session.view);
  const doraKinds = $derived(new Set(view?.round?.doraIndicators.map((i) => doraKindOf(i, n)) ?? []));
  setDoraContext({ isDoraKind: (k) => doraKinds.has(k) });

  /** 視点の席: 自分から見た相対位置の名前 */
  const seatNames = $derived.by(() => {
    const names = n === 4 ? ['自分', '下家', '対面', '上家'] : ['自分', '下家', '上家'];
    return names.map((label, rel) => ({ label, seat: ((session.game.humanSeat + rel) % n) as Seat }));
  });

  const round = $derived(session.rounds[session.round]);
  const roundName = $derived(
    round ? `${WIND_CHARS[round.table.roundWind]}${round.table.roundNumber + 1}局` : '',
  );
  const decisions = $derived(session.decisions);
  const current = $derived(session.current);
  const analysis = $derived(session.analysis);
  const status = $derived(session.roundStatus(session.seat, session.round));
  const summary = $derived(session.summary);
  const roundSteps = $derived(status.kind === 'done' ? status.steps : []);
  const gradeAt = (actionIndex: number) => roundSteps.find((s) => s.actionIndex === actionIndex)?.grade;

  // 手牌と、牌ごとの Miai の打牌の確率（同じ種類・赤の牌はまとめる）
  const sameFace = (a: TileId, b: TileId) => kindOf(a) === kindOf(b) && isRed(a, red) === isRed(b, red);
  const hand = $derived(view?.round ? [...view.round.myHand].sort((a, b) => a - b) : []);
  const drawn = $derived(view?.round?.myDrawn ?? null);
  const discardProb = (t: TileId): number =>
    analysis?.candidates
      .filter((c) => c.action.type === 'discard' && sameFace(c.action.tile, t))
      .reduce((s, c) => s + c.prob, 0) ?? 0;
  const actualTile = $derived(current?.actual.type === 'discard' ? current.actual.tile : null);
  const topTile = $derived.by(() => {
    const top = analysis?.candidates[0]?.action;
    return top?.type === 'discard' ? top.tile : null;
  });
  /** Miai の 1 位の印を付ける牌（同じ種類の牌が複数あれば、実際に切った牌、ツモ牌、手牌の順に探す） */
  const topMark = $derived.by(() => {
    if (topTile === null) return null;
    if (actualTile !== null && sameFace(actualTile, topTile)) return actualTile;
    if (drawn !== null && sameFace(drawn, topTile)) return drawn;
    return hand.find((t) => sameFace(t, topTile)) ?? null;
  });
  const maxProb = $derived(Math.max(0.0001, ...(analysis?.candidates.map((c) => c.prob) ?? [0])));

  const claimInfo = $derived.by(() => {
    const p = view?.pending;
    if (!p || p.kind !== 'claim') return null;
    const rel = (p.from - session.seat + n) % n;
    const who = n === 4 ? ['', '下家', '対面', '上家'][rel] : ['', '下家', '上家'][rel];
    return { who: who ?? '', tile: p.tile };
  });

  const missing = $derived.by(() => {
    if (session.miai?.phase === 'loading' && status.kind !== 'done') {
      const { loaded, total } = session.miai;
      return `Miai を読み込み中 ${total ? Math.round((100 * loaded) / total) : 0}%`;
    }
    switch (status.kind) {
      case 'waiting':
        return '検討の順番待ち';
      case 'running':
        return `検討中 ${status.done} / ${status.total}`;
      case 'failed':
        return `検討できません: ${status.error}`;
      case 'done':
        if (!current) return 'この局は判断がありません';
        if (!analysis) return '検討の結果がありません';
        if (analysis.grade === 'unknown') return 'Miai はこの手を判断できませんでした';
        return null;
    }
  });

  const GRADE_NAME = { match: '一致', close: '次点', miss: '悪手', forced: '一択', unknown: '—' } as const;

  const histMax = $derived(Math.max(0.0001, ...(analysis?.valueHist ?? [0])));

  /** 見ている局の検討が終わるまではロード画面を出す（読み込めず 1 局も検討できなかったときもそこで知らせる） */
  const loading = $derived.by(() => {
    if (session.error) return false;
    if (status.kind === 'waiting' || status.kind === 'running') return true;
    const pr = session.progress;
    return pr.finished && pr.failed !== null && pr.roundsDone === 0;
  });

  let boardW = $state(0);
  let boardH = $state(0);
  // 卓の縁（4px）は卓の寸法の外に描くので、まわりを空けておく
  const boardSize = $derived(Math.max(200, Math.min(boardW, boardH) - 16));

  function onKey(e: KeyboardEvent): void {
    if (loading) return;
    const t = e.target as HTMLElement | null;
    if (t?.closest('input, select, textarea')) return;
    if (e.key === 'ArrowRight') session.move(1);
    else if (e.key === 'ArrowLeft') session.move(-1);
    else if (e.key === 'ArrowDown') session.jumpMiss(1);
    else if (e.key === 'ArrowUp') session.jumpMiss(-1);
    else return;
    e.preventDefault();
  }
</script>

<svelte:window onkeydown={onKey} />

{#if loading}
  <ReviewLoading {session} {onClose} />
{:else}
  <main class="ch-page review">
    <header class="ch-head head">
      <h1>review</h1>
      {#if !session.error}
        <div class="seg seats" role="radiogroup" aria-label="視点">
          {#each seatNames as s (s.seat)}
            <label>
              <input
                type="radio"
                name="review-seat"
                checked={session.seat === s.seat}
                onchange={() => session.setSeat(s.seat)}
              />{s.label}
            </label>
          {/each}
        </div>
        <div class="round-nav">
          <button
            class="arrow"
            aria-label="前の局"
            disabled={session.round === 0}
            onclick={() => session.setRound(session.round - 1)}
          >
            ◂
          </button>
          <span class="round-name"><b>{roundName}</b> {round?.table.honba ?? 0}本場</span>
          <button
            class="arrow"
            aria-label="次の局"
            disabled={session.round >= session.rounds.length - 1}
            onclick={() => session.setRound(session.round + 1)}
          >
            ▸
          </button>
        </div>
      {/if}
      <button class="ch-close" onclick={onClose}>閉じる</button>
    </header>

    {#if session.error}
      <section class="empty"><p>{session.error}</p></section>
    {:else}
      <dl class="sum">
        <div>
          <dt>一致率</dt>
          <dd>
            {summary.counted
              ? ((100 * summary.match) / summary.counted).toFixed(1)
              : '—'}{#if summary.counted}<small>%</small>{/if}
          </dd>
        </div>
        <div>
          <dt>悪手</dt>
          <dd>{summary.miss}</dd>
        </div>
        <div>
          <dt>次点</dt>
          <dd>{summary.close}</dd>
        </div>
        <div>
          <dt>
            検討した手{summary.doneRounds < summary.totalRounds
              ? ` ${summary.doneRounds}/${summary.totalRounds}局`
              : ''}
          </dt>
          <dd>{summary.counted}</dd>
        </div>
        <div class="lost">
          <dt>悪手で失った期待値</dt>
          <dd>{summary.lost > 0 ? `−${summary.lost.toFixed(1)}` : '0'}<small>pt</small></dd>
        </div>
      </dl>

      <div class="main">
        <div class="table-col">
          <div class="board" bind:clientWidth={boardW} bind:clientHeight={boardH}>
            {#if view && boardW > 0}
              <Board {view} size={boardSize} />
            {/if}
          </div>
          <p class="hint">{current?.kind === 'turn' ? '棒の高さ = Miai の選択確率' : ''}</p>
          <div class="hand-wrap">
            <div class="hand-label">
              <span>
                {#if current}{String(current.junme).padStart(2, '0')} 巡目 / {current.kind === 'claim'
                    ? '鳴きの判断'
                    : '打牌'}{/if}
              </span>
            </div>
            <div class="hand" class:turn={current?.kind === 'turn'}>
              {#each [...hand, ...(drawn !== null ? [drawn] : [])] as t, i (t)}
                {@const p = current?.kind === 'turn' ? discardProb(t) : 0}
                <div class="t" class:gap={drawn !== null && i === hand.length} class:you={t === actualTile}>
                  <div class="bar">
                    {#if p >= 0.01}<em>{formatProb(p)}</em>{/if}
                    <i style:height="{(p / maxProb) * 100}%"></i>
                  </div>
                  <Tile tile={t} {red} />
                  <span class="mk">{t === actualTile ? 'YOU' : t === topMark ? 'MIAI' : ''}</span>
                </div>
              {/each}
              {#if view?.round}
                {@const me = view.round.players[session.seat]}
                {#if me && (me.melds.length > 0 || me.kita.length > 0)}
                  <div class="melds">
                    <MeldRow melds={me.melds} kita={me.kita} owner={session.seat} players={n} {red} />
                  </div>
                {/if}
              {/if}
            </div>
          </div>
        </div>

        <aside>
          <div class="ch">
            <h2 class="ch-n">01</h2>
            <span>Miai の候補</span>
            <span class="note">{session.nonStandard ? '標準外のルール / ' : ''}B</span>
          </div>
          {#if claimInfo}
            <p class="claim">
              {claimInfo.who}の <span class="ctile"><Tile tile={claimInfo.tile} {red} /></span> に
            </p>
          {/if}
          {#if missing}
            <p class="missing" role="status">{missing}</p>
          {:else if analysis}
            <ol class="cand">
              {#each analysis.candidates as c, i (i)}
                <li class:you={i === analysis.actualIndex}>
                  <span class="n">{String(i + 1).padStart(2, '0')}</span>
                  <span class="ct">
                    {#each actionTiles(c.action) as t (t)}<Tile tile={t} {red} />{/each}
                  </span>
                  <span class="lb">
                    {actionLabel(c.action, red)}{#if i === analysis.actualIndex}<span class="tag">
                        YOU
                      </span>{/if}
                  </span>
                  <span class="pb"><i style:width="{c.prob * 100}%"></i></span>
                  <span class="p">{formatProb(c.prob)}%</span>
                  <span class="ev">{c.ev === null ? '' : formatPt(c.ev)}</span>
                </li>
              {/each}
            </ol>
            <div class="grade {analysis.grade}">{GRADE_NAME[analysis.grade]}</div>
            {#if analysis.value !== null}
              <div class="val">
                <div>
                  <b>{formatPt(analysis.value)}<small>pt</small></b>
                  <span>この局面の評価</span>
                </div>
                {#if analysis.valueHist}
                  <div class="hist" aria-hidden="true">
                    {#each analysis.valueHist as v, i (i)}<i style:height="{(v / histMax) * 100}%"></i>{/each}
                  </div>
                {/if}
              </div>
            {/if}
          {/if}

          <div class="ch flow-head">
            <h2 class="ch-n">02</h2>
            <span>局の流れ</span>
            <span class="note">{roundName} {round?.table.honba ?? 0}本場</span>
          </div>
          <div class="flow" style:--cols={Math.max(decisions.length, 1)}>
            {#each decisions as d, i (d.actionIndex)}
              <button
                class="cell {gradeAt(d.actionIndex) ?? ''}"
                class:call={d.kind === 'claim'}
                class:now={i === session.step}
                aria-label="{d.junme}巡目 {GRADE_NAME[gradeAt(d.actionIndex) ?? 'unknown']}"
                onclick={() => session.go(i)}
              ></button>
            {/each}
          </div>
          <div class="legend" aria-hidden="true">
            <span><i class="k match"></i>一致</span>
            <span><i class="k close"></i>次点</span>
            <span><i class="k miss"></i>悪手</span>
            <span><i class="k call"></i>鳴きの判断</span>
          </div>

          <nav class="steps" aria-label="手の移動">
            <button onclick={() => session.move(-1)}>◂ 前の手<kbd>←</kbd></button>
            <button onclick={() => session.move(1)}>次の手 ▸<kbd>→</kbd></button>
            <button onclick={() => session.jumpMiss(-1)}>前の悪手<kbd>↑</kbd></button>
            <button class="pri" onclick={() => session.jumpMiss(1)}>次の悪手<kbd>↓</kbd></button>
          </nav>
        </aside>
      </div>
    {/if}
  </main>
{/if}

<style>
  .review {
    display: grid;
    grid-template-rows: auto auto minmax(0, 1fr);
    gap: 0;
    height: 100dvh;
    padding-bottom: max(14px, env(safe-area-inset-bottom));
  }
  .head {
    display: grid;
    grid-template-columns: 1fr auto auto auto;
    align-items: end;
    gap: 12px 28px;
    padding-bottom: 14px;
  }
  .head h1 {
    font-size: clamp(52px, 7.6vw, 112px);
  }
  .seats label {
    min-height: 38px;
    padding: 0 12px;
    font-size: 14px;
  }
  .round-nav {
    display: flex;
    align-items: center;
    gap: 6px;
    font-family: var(--font-figure);
    font-size: 20px;
    font-weight: 500;
    white-space: nowrap;
  }
  .round-nav b {
    font-weight: 500;
  }
  .arrow {
    min-width: var(--hit);
    min-height: var(--hit);
    border: 0;
    background: none;
    color: var(--ink);
    font-size: 16px;
    cursor: pointer;
  }
  .arrow:disabled {
    opacity: 0.25;
    cursor: default;
  }

  .sum {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    margin: 0;
    border-bottom: var(--rule-hair) solid var(--rule-2);
  }
  .sum div {
    display: flex;
    flex-direction: column-reverse;
    gap: 4px;
    padding: 12px 0 10px 14px;
    border-left: var(--rule-hair) solid var(--rule-2);
  }
  .sum div:first-child {
    padding-left: 0;
    border-left: 0;
  }
  .sum dt {
    font-size: 12px;
    color: var(--muted);
  }
  .sum dd {
    margin: 0;
    font-family: var(--font-figure);
    font-size: calc(clamp(24px, 2.6vw, 38px) * var(--figure-scale));
    font-weight: var(--figure-weight);
    line-height: 1;
    letter-spacing: var(--figure-tracking);
    white-space: nowrap;
  }
  .sum small {
    margin-left: 2px;
    font-size: 0.48em;
    color: var(--ink-2);
  }

  .main {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(360px, 460px);
    gap: 0 36px;
    min-height: 0;
  }
  .table-col {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr) auto auto;
    min-width: 0;
    min-height: 0;
  }
  /* 中の卓の大きさで広がらない（画面の向きを変えたときに前の大きさのまま残らない） */
  .board {
    display: grid;
    place-items: center;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
    contain: size;
  }
  /* 卓の下の注記 */
  .hint {
    min-height: 1.4em;
    margin: 4px 0 0;
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
    text-align: center;
  }
  /* 手牌の牌の幅は列の幅から決める（狭い列で検討の欄に重ならない） */
  .hand-wrap {
    container-type: inline-size;
    padding: 6px 0 4px;
  }
  .hand-label {
    display: flex;
    justify-content: space-between;
    margin-bottom: 4px;
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
  }
  .hand {
    --tile-w: clamp(18px, calc((100cqi - 48px) / 15.4), 50px);
    display: flex;
    align-items: flex-end;
    gap: 3px;
  }
  .t {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 5px;
    width: var(--tile-w);
  }
  .t.gap {
    margin-left: calc(var(--tile-w) * 0.3);
  }
  .bar {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    align-items: center;
    width: 100%;
    height: calc(var(--tile-w) * 1.5);
  }
  .hand:not(.turn) .bar {
    height: 0;
  }
  .bar i {
    display: block;
    width: 100%;
    background: var(--ink);
  }
  .bar em {
    margin-bottom: 3px;
    font-size: 11px;
    font-style: normal;
    font-weight: 500;
    color: var(--ink-2);
  }
  .t.you :global(.tile) {
    outline: var(--rule-heavy) solid var(--warn);
    outline-offset: 3px;
  }
  .mk {
    height: 13px;
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0.08em;
    color: var(--good);
  }
  .t.you .mk {
    margin-top: 2px;
    padding: 0 4px;
    background: var(--warn);
    color: var(--warn-ink);
    line-height: 13px;
  }
  .melds {
    --tile-w: clamp(14px, calc((100cqi - 48px) / 22), 34px);
    margin-left: auto;
    align-self: flex-end;
    padding-bottom: 18px;
  }

  aside {
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding-top: 14px;
    overflow: auto;
  }
  .ch {
    display: flex;
    align-items: baseline;
    gap: 12px;
    padding-bottom: 6px;
    border-bottom: var(--rule-hair) solid var(--rule);
    font-size: 14px;
  }
  .ch-n {
    margin: 0;
    font-family: var(--font-figure);
    font-size: 32px;
    font-weight: var(--figure-weight);
    letter-spacing: var(--figure-tracking);
  }
  .note {
    margin-left: auto;
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
  }
  .claim {
    display: flex;
    align-items: center;
    gap: 6px;
    margin: 10px 0 0;
    font-size: 14px;
    color: var(--ink-2);
    --tile-w: 24px;
  }
  .missing {
    margin: 0;
    padding: 28px 0;
    font-size: 14px;
    color: var(--muted);
  }
  .cand {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .cand li {
    display: grid;
    grid-template-columns: 20px 58px minmax(0, 1fr) minmax(40px, 0.9fr) 54px 50px;
    align-items: center;
    gap: 8px;
    padding: 7px 0;
    border-bottom: var(--rule-hair) solid var(--rule-2);
    font-size: 15px;
  }
  .cand li.you {
    background: linear-gradient(90deg, color-mix(in srgb, var(--warn) 16%, transparent), transparent);
  }
  .n {
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
  }
  .ct {
    --tile-w: 26px;
    display: flex;
    gap: 1px;
  }
  .lb {
    display: flex;
    align-items: baseline;
    min-width: 0;
    white-space: nowrap;
  }
  .lbt {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tag {
    flex: none;
    margin-left: 6px;
    font-size: 10px;
    font-weight: 500;
    letter-spacing: 0.06em;
    padding: 1px 5px;
    background: var(--warn);
    color: var(--warn-ink);
  }
  .pb {
    height: 5px;
    background: var(--rule-2);
  }
  .pb i {
    display: block;
    height: 100%;
    background: var(--ink);
  }
  li.you .pb i {
    background: var(--warn);
  }
  .p,
  .ev {
    font-variant-numeric: tabular-nums;
    font-weight: 500;
    text-align: right;
  }
  .p {
    font-size: 16px;
  }
  .ev {
    font-size: 13px;
    color: var(--ink-2);
  }
  .grade {
    margin-top: 8px;
    font-size: 12px;
    letter-spacing: 0.1em;
    color: var(--muted);
  }
  .grade.miss {
    justify-self: start;
    width: fit-content;
    padding: 1px 8px;
    background: var(--warn);
    color: var(--warn-ink);
  }
  .grade.match {
    color: var(--good);
  }
  .val {
    display: flex;
    align-items: flex-end;
    gap: 16px;
    margin: 10px 0 4px;
  }
  .val b {
    display: block;
    font-family: var(--font-figure);
    font-size: 34px;
    font-weight: var(--figure-weight);
    line-height: 1;
    letter-spacing: var(--figure-tracking);
  }
  .val b small {
    font-size: 0.45em;
    color: var(--ink-2);
  }
  .val span {
    font-size: 12px;
    color: var(--muted);
  }
  .hist {
    display: flex;
    flex: 1;
    align-items: flex-end;
    gap: 1px;
    height: 56px;
  }
  .hist i {
    flex: 1;
    min-height: 1px;
    background: var(--ink-2);
    opacity: 0.75;
  }

  .flow-head {
    margin-top: 18px;
  }
  .flow {
    display: grid;
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
    gap: 2px;
    margin-top: 10px;
  }
  .cell {
    height: 28px;
    padding: 0;
    border: var(--rule-hair) solid var(--rule-2);
    background: transparent;
    cursor: pointer;
  }
  .cell.match,
  .cell.forced {
    background: var(--surface-2);
  }
  .cell.close {
    background: var(--surface-2);
    border-bottom: 3px solid var(--ink-2);
  }
  .cell.miss {
    background: color-mix(in srgb, var(--warn) 35%, transparent);
    border-bottom: 3px solid var(--warn);
  }
  .cell.call {
    background-image: repeating-linear-gradient(135deg, var(--rule-2) 0 3px, transparent 3px 7px);
  }
  .cell.now {
    outline: var(--rule-heavy) solid var(--ink);
    outline-offset: 1px;
  }
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: 14px;
    margin-top: 10px;
    font-size: 11px;
    color: var(--muted);
  }
  .k {
    display: inline-block;
    width: 11px;
    height: 11px;
    margin-right: 5px;
    vertical-align: -1px;
    border: var(--rule-hair) solid var(--rule-2);
  }
  .k.match {
    background: var(--surface-2);
  }
  .k.close {
    border-bottom: 3px solid var(--ink-2);
  }
  .k.miss {
    background: color-mix(in srgb, var(--warn) 35%, transparent);
  }
  .k.call {
    background: repeating-linear-gradient(135deg, var(--rule-2) 0 3px, transparent 3px 7px);
  }
  .steps {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-top: auto;
    padding-top: 14px;
  }
  .steps button {
    min-height: 48px;
    border: 0;
    border-top: var(--rule-hair) solid var(--rule);
    border-left: var(--rule-hair) solid var(--rule-2);
    background: none;
    color: var(--ink);
    font-family: var(--font-body);
    font-size: 14px;
    white-space: nowrap;
    cursor: pointer;
  }
  .steps button:first-child {
    border-left: 0;
  }
  .steps .pri {
    background: var(--accent);
    color: var(--accent-ink);
    font-weight: 500;
  }
  kbd {
    margin-left: 6px;
    font-size: 11px;
    color: var(--muted);
  }
  .pri kbd {
    color: inherit;
    opacity: 0.7;
  }
  .empty {
    display: grid;
    place-content: center;
    color: var(--muted);
  }

  /* 縦長の画面: 一列に積み、操作の行は画面の下に留める */
  @media (orientation: portrait) {
    .review {
      height: auto;
      min-height: 100dvh;
    }
    .head {
      grid-template-columns: 1fr auto;
    }
    .seats {
      grid-column: 1 / -1;
      grid-row: 2;
    }
    .round-nav {
      grid-column: 1 / -1;
      grid-row: 3;
      justify-content: space-between;
      font-size: 16px;
    }
    .sum {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
    .sum div:nth-child(n + 4) {
      display: none;
    }
    .main {
      grid-template-columns: minmax(0, 1fr);
    }
    .board {
      height: min(92vw, 420px);
    }
    .hand {
      --tile-w: min(6.2vw, 34px);
      gap: 1px;
    }
    .steps {
      position: sticky;
      bottom: 0;
      background: var(--paper);
    }
    kbd {
      display: none;
    }
  }
  /* 背の低い横長（スマホ横）: 見出しと集計を詰め、ページごと縦に送る */
  @media (orientation: landscape) and (max-height: 560px) {
    .review {
      height: auto;
      min-height: 100dvh;
    }
    .board {
      height: calc(100dvh - 120px);
    }
    aside {
      overflow: visible;
    }
    .head h1 {
      font-size: 40px;
    }
    .head {
      gap: 8px 16px;
      padding: 8px 0;
    }
    .seats label {
      min-height: 34px;
      padding: 0 6px;
      font-size: 13px;
    }
    .round-nav {
      font-size: 15px;
    }
    .sum dd {
      font-size: 20px;
    }
    .sum div {
      padding-top: 6px;
      padding-bottom: 6px;
    }
    .main {
      grid-template-columns: minmax(0, 1fr) minmax(260px, 340px);
      gap: 0 20px;
    }
    .hand {
      --tile-w: clamp(16px, 2.2vw, 30px);
      gap: 1px;
    }
    .cand li {
      grid-template-columns: 18px 44px minmax(0, 1fr) minmax(24px, 0.6fr) 46px 40px;
      gap: 6px;
    }
    .ct {
      --tile-w: 20px;
    }
    .cand li {
      padding: 3px 0;
      font-size: 13px;
    }
    .val b {
      font-size: 24px;
    }
    .hist {
      height: 34px;
    }
    .steps button {
      min-height: 40px;
    }
    kbd {
      display: none;
    }
  }
</style>
