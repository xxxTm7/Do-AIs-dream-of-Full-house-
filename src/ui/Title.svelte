<script lang="ts">
  import { tick } from 'svelte';
  import { fade } from 'svelte/transition';
  import { AI_LEVEL_NAMES, AI_LEVELS, type AiLevel } from '../ai/types';
  import { randomSeed } from '../engine/rng';
  import type { Seat } from '../engine/state';
  import type { RuleConfig } from '../rules/types';
  import type { GameSetup } from './game/controller.svelte';
  import { loadStats } from '../storage/stats';
  import HoldButton from './controls/HoldButton.svelte';
  import TitleHeading from './title/TitleHeading.svelte';
  import TitleStage from './title/TitleStage.svelte';

  interface Props {
    canResume: boolean;
    rules: RuleConfig;
    levels: AiLevel[];
    onPlayers: (players: 3 | 4) => void;
    onRules: (rules: RuleConfig) => void;
    onLevels: (levels: AiLevel[]) => void;
    onEditRules: () => void;
    onOpen: (screen: 'settings' | 'stats' | 'help') => void;
    onStart: (setup: GameSetup) => void;
    onResume: () => void;
  }
  let {
    canResume,
    rules,
    levels,
    onPlayers,
    onRules,
    onLevels,
    onEditRules,
    onOpen,
    onStart,
    onResume,
  }: Props = $props();

  const players = $derived(rules.players);
  /** 自分から見た下家・対面・上家（三麻は対面なし） */
  // 三麻でも対面の行を「空席」として残し、四麻と同じ形の一つの枠にする（人数を替えても配置がずれない）
  const opponents = $derived([
    { name: '下家', idx: 0, vacant: false },
    { name: '対面', idx: 1, vacant: players === 3 },
    { name: '上家', idx: 2, vacant: false },
  ]);

  function setLevel(idx: number, l: AiLevel) {
    const next = [...levels];
    next[idx] = l;
    onLevels(next);
  }

  function start() {
    const seed = randomSeed();
    // 座順（起家）はランダム
    const pick = new Uint32Array(1);
    crypto.getRandomValues(pick);
    const humanSeat = (pick[0]! % players) as Seat;
    const seatLevels: (AiLevel | null)[] = Array.from({ length: players }, () => null);
    const opp = players === 4 ? levels : [levels[0]!, levels[2]!];
    for (let i = 1; i < players; i++) seatLevels[(humanSeat + i) % players] = opp[i - 1]!;
    onStart({ rules: structuredClone(rules), seed, humanSeat, levels: seatLevels });
  }

  /** 並んでいる役満の名前と、押して次の役満に替えられるか */
  let hand = $state({ name: '', tappable: true });

  // 左下の数字の列: 選んでいる人数の戦績
  const stats = loadStats();
  const figures = $derived.by(() => {
    const s = players === 4 ? stats.p4 : stats.p3;
    const avg = s.games === 0 ? '—' : (s.ranks.reduce((a, c, i) => a + c * (i + 1), 0) / s.games).toFixed(2);
    const winRate = s.rounds === 0 ? '—' : `${((100 * s.wins) / s.rounds).toFixed(1)}%`;
    return [
      { value: String(s.games), label: '対局数' },
      { value: avg, label: '平均順位' },
      { value: winRate, label: '和了率' },
    ];
  });

  /*
   * ブラウザの縦横比に合わせて画面全体を収める。
   * 縦横比ごとの並べ方（CSS）で詰めたうえで、まだはみ出す分だけ全体を一様に縮める（余るときは少し拡大する）。
   * 縮めすぎると文字やボタンが小さくなりすぎるので MIN_SCALE で止め、それでも収まらなければスクロールにする。
   */
  const MIN_SCALE = 0.72;
  const MAX_SCALE = 1.3;
  let screenEl = $state<HTMLElement>();
  let fitEl = $state<HTMLElement>();
  let fits = $state(true);

  /** 中身を s 倍にしたとき、画面からはみ出すか。スクロールにしている間は .fit が中身に合わせて伸びるので、画面と比べる */
  function overflows(el: HTMLElement, s: number): boolean {
    const view = el.parentElement!;
    el.style.setProperty('--s', String(s));
    return el.scrollHeight > view.clientHeight / s + 1 || el.scrollWidth > view.clientWidth / s + 1;
  }

  /** 収まる最大の倍率を二分探索で探す（幅が変わると折り返しも変わるため、毎回測る） */
  function largestFitting(el: HTMLElement, lo: number, hi: number): number {
    for (let i = 0; i < 7; i++) {
      const mid = (lo + hi) / 2;
      if (overflows(el, mid)) hi = mid;
      else lo = mid;
    }
    return Math.floor(lo * 1000) / 1000;
  }

  function refit(): void {
    const el = fitEl;
    if (!el) return;
    if (!overflows(el, 1)) {
      // 大きな画面では余白が空きすぎないよう、収まる範囲で MAX_SCALE まで拡大する
      overflows(el, largestFitting(el, 1, MAX_SCALE));
      fits = true;
      return;
    }
    if (overflows(el, MIN_SCALE)) {
      overflows(el, 1);
      fits = false;
      return;
    }
    overflows(el, largestFitting(el, MIN_SCALE, 1));
    fits = true;
  }

  $effect(() => {
    const el = screenEl;
    if (!el) return;
    const ro = new ResizeObserver(refit);
    ro.observe(el);
    // 書体が届くと字の幅が変わるので、読み込みが終わるたびに測り直す
    const fonts = document.fonts;
    fonts?.addEventListener('loadingdone', refit);
    void fonts?.ready.then(refit);
    return () => {
      ro.disconnect();
      fonts?.removeEventListener('loadingdone', refit);
    };
  });
  // 人数（AI の行数）・続きの有無・ルールの表示で中身の高さが変わる
  $effect(() => {
    void players;
    void canResume;
    void rules;
    void tick().then(refit);
  });
</script>

{#snippet arrow()}
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
{/snippet}

<div class="screen" class:scroll={!fits} bind:this={screenEl}>
  <TitleStage onHand={(name, tappable) => (hand = { name, tappable })} />

  <div class="fit" bind:this={fitEl}>
    <main class="panels">
      <section class="hero">
        <div class="heading"><TitleHeading /></div>
        <p class="lead">A.I.は役満の<wbr />夢を見るのか？</p>
        <!-- 牌の手前の床: 並んでいる役満の名前（牌と同じく、押すと次の役満へ。ボタンは TitleStage）と、戦績の数字 -->
        <div class="band">
          <label class="hand-name" class:tappable={hand.tappable} for="next-hand" aria-hidden="true">
            {#key hand.name}<span transition:fade={{ duration: 500 }}>{hand.name}</span>{/key}
          </label>
          <dl class="figures">
            {#each figures as f (f.label)}
              <div>
                <dt>{f.label}</dt>
                <dd>{f.value}</dd>
              </div>
            {/each}
          </dl>
        </div>
      </section>

      <!-- 右: 対局の準備。枠を置かず、大きな語を押して選ぶ（「四人」「東風戦」） -->
      <section class="setup" aria-labelledby="setup-title">
        <div class="setup-head">
          <h2 id="setup-title" class="tag">NEW GAME</h2>
          <button type="button" class="rule-link" onclick={onEditRules}>
            rule {rules.startingPoints.toLocaleString('ja-JP')}・赤{rules.redFives.m +
              rules.redFives.p +
              rules.redFives.s}・{rules.kuitan ? '喰いタン' : '喰いタンなし'}{rules.timeLimit
              ? '・持ち時間'
              : ''}
            <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
        </div>
        <form
          class="sentence"
          onsubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <div class="line" role="radiogroup" aria-label="人数">
            <label class="word">
              <input type="radio" name="players" checked={players === 4} onchange={() => onPlayers(4)} />
              四人
            </label>
            <label class="word">
              <input type="radio" name="players" checked={players === 3} onchange={() => onPlayers(3)} />
              三人
            </label>
          </div>
          <div class="line" role="radiogroup" aria-label="長さ">
            <label class="word">
              <input
                type="radio"
                name="length"
                checked={rules.length === 'tonpuu'}
                onchange={() => onRules({ ...rules, length: 'tonpuu' })}
              />
              東風戦
            </label>
            <label class="word">
              <input
                type="radio"
                name="length"
                checked={rules.length === 'hanchan'}
                onchange={() => onRules({ ...rules, length: 'hanchan' })}
              />
              半荘戦
            </label>
          </div>
          <div class="ai" role="group" aria-label="AI の強さ">
            {#each opponents as o (o.name)}
              {#if o.vacant}
                <span class="pick vacant">{o.name}<b>空席</b></span>
              {:else}
                <label class="pick">
                  {o.name}<b>{AI_LEVEL_NAMES[levels[o.idx] ?? 'advanced']}</b>
                  <select
                    value={levels[o.idx]}
                    onchange={(e) => setLevel(o.idx, e.currentTarget.value as AiLevel)}
                  >
                    {#each AI_LEVELS as l (l)}<option value={l}>{AI_LEVEL_NAMES[l]}</option>{/each}
                  </select>
                </label>
              {/if}
            {/each}
          </div>
          <div class="go-row">
            {#if canResume}
              <button type="button" class="go" onclick={onResume}>
                <span class="disc">{@render arrow()}</span>Continue
              </button>
              <HoldButton label="New game" hint="長押しで開始。途中の対局は消えます" onConfirm={start} />
            {:else}
              <button type="submit" class="go">
                <span class="disc">{@render arrow()}</span>対局を始める
              </button>
            {/if}
          </div>
        </form>
      </section>
    </main>

    <footer class="foot">
      <button class="link" onclick={() => onOpen('help')}>クレジット</button>
    </footer>
  </div>
</div>

<style>
  /*
   * 左に大見出しと、その下に手前から奥へ並べた役満の 14 枚。右に無地の「対局の準備」。左の下は役の名前と戦績の数字。
   *
   * 牌（TitleStage）は画面に直に置いた層で、中身（.fit）は --s 倍に縮む。見出しと牌の位置を揃えるため、
   * 構図は画面の大きさから決まる --u で組み、中身の側では --s で割る。
   * --u は、幅 881・高さ 900 の構図（stage.ts。1440×900 の画面での左の列）を左の列に収めたときの 1 px の長さ
   */
  .screen {
    --side: 33vw;
    --rail-x: calc(var(--rail-w) + env(safe-area-inset-left));
    --hero-w: calc(100vw - var(--rail-x) - var(--side));
    --u: min(var(--hero-w) / 881, 100dvh / 900);
    /* 構図より横に長い分は左右の余白に、縦に長い分は見出しの上と、見出しと牌の間に分ける */
    --indent: calc(0.4 * (var(--hero-w) - 881 * var(--u)));
    --spare: calc(100dvh - 900 * var(--u));
    --pad-x: max(20px, 44 * var(--u));
    /* 見出しの字の大きさと上端、副題の字の大きさと見出しからの間 */
    --h: calc(156 * var(--u));
    --head-y: calc(46 * var(--u) + 0.3 * var(--spare));
    --lead: max(15px, 19 * var(--u));
    --lead-gap: calc(20 * var(--u));
    /* 牌を描く範囲の左上（画面の座標） */
    --stage-x: calc(var(--rail-x) - 84 * var(--u) + var(--indent));
    --stage-y: calc(420 * var(--u) + 0.8 * var(--spare));
    position: relative;
    height: 100dvh;
    overflow: hidden;
  }
  .screen.scroll {
    overflow-y: auto;
  }
  .fit {
    --s: 1;
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    width: calc(100% / var(--s));
    height: calc(100% / var(--s));
    transform: scale(var(--s));
    transform-origin: 0 0;
    overflow: hidden;
  }
  .scroll .fit {
    height: auto;
    min-height: calc(100% / var(--s));
    overflow: visible;
  }
  .panels {
    display: grid;
    grid-template-columns: minmax(0, 1fr) calc(var(--side) / var(--s));
  }

  /* 左: 見出しと副題は牌の上、役の名前と数字は牌の手前 */
  .hero {
    display: grid;
    grid-template-rows: auto auto 1fr;
    padding: calc(var(--head-y) / var(--s)) calc((var(--pad-x) + 1.5 * var(--indent)) / var(--s)) 0
      calc((var(--pad-x) + var(--indent)) / var(--s));
  }
  .heading {
    font-size: calc(var(--h) / var(--s));
  }
  /* 極太の見出しと対比させ、細い明朝を字間広めに置く */
  .lead {
    justify-self: start;
    margin: 0;
    padding-top: calc(var(--lead-gap) / var(--s));
    font-family: var(--font-poster-ja);
    font-size: calc(var(--lead) / var(--s));
    line-height: 1.5;
    letter-spacing: 0.32em;
    white-space: nowrap;
  }
  .band {
    --fig: calc(max(24px, 32 * var(--u)) / var(--s));
    display: flex;
    align-items: baseline;
    align-self: end;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: calc(24 * var(--u) / var(--s));
  }
  .hand-name {
    position: relative;
    display: grid;
    font-family: var(--font-poster-ja);
    font-size: calc(0.66 * var(--fig));
    letter-spacing: 0.2em;
    white-space: nowrap;
    user-select: none;
    -webkit-user-select: none;
  }
  .hand-name.tappable {
    cursor: pointer;
  }
  /* 指で押しやすいよう、字の周りまで押せる範囲を広げる。下は .band の余白の中に収める（はみ出すと画面が縮む） */
  .hand-name.tappable::before {
    position: absolute;
    inset: calc(-22px / var(--s)) calc(-12px / var(--s)) calc(-10px / var(--s));
    content: '';
  }
  @media (hover: hover) {
    .hand-name.tappable:hover {
      text-decoration: underline;
      text-underline-offset: 5px;
    }
  }
  .hand-name span {
    grid-area: 1 / 1;
  }
  .figures {
    display: flex;
    gap: calc(0.8 * var(--fig));
    margin: 0;
  }
  .figures div {
    display: flex;
    flex-direction: row-reverse;
    align-items: baseline;
    gap: 8px;
  }
  .figures dd {
    margin: 0;
    font-family: var(--font-figure);
    font-weight: var(--figure-weight);
    font-size: calc(var(--fig) * var(--figure-scale));
    line-height: 1;
    letter-spacing: var(--figure-tracking);
  }
  .figures dt {
    font-size: calc(0.41 * var(--fig));
    white-space: nowrap;
    color: var(--muted);
  }

  /* 右: 対局の準備。大きな語を押して選ぶ。選んでいない語は斜線の後ろに小さく出す */
  .setup {
    container-type: inline-size;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-content: space-between;
    gap: 26px;
    padding: 48px 40px 60px;
  }
  .setup-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
  }
  .tag {
    margin: 0;
    font-family: var(--font-body);
    font-size: 28px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: -0.02em;
  }
  .rule-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: var(--hit);
    padding: 0;
    border: 0;
    background: none;
    font-size: 13px;
    color: var(--ink);
    cursor: pointer;
  }
  @media (hover: hover) {
    .rule-link:hover {
      text-decoration: underline;
      text-underline-offset: 5px;
    }
  }
  .chev {
    width: 16px;
    height: 16px;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
  }
  .sentence {
    display: grid;
    gap: 14px;
  }
  .line {
    display: flex;
    align-items: baseline;
    gap: 0 14px;
    font-family: var(--font-display);
    font-size: min(18cqi, 84px);
    font-weight: 900;
    line-height: 1.1;
    letter-spacing: -0.03em;
    white-space: nowrap;
  }
  .word {
    position: relative;
    cursor: pointer;
  }
  .word input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .word:has(input:checked) {
    animation: word-in 0.45s var(--spring);
  }
  .word:not(:has(input:checked)) {
    order: 1;
    display: inline-flex;
    align-items: baseline;
    min-height: var(--hit);
    padding: 0 4px;
    font-size: 0.36em;
    letter-spacing: 0;
    color: var(--muted);
    transition: color var(--dur-short) var(--ease-out);
  }
  .word:not(:has(input:checked))::before {
    margin-right: 0.45em;
    content: '/';
  }
  @media (hover: hover) {
    .word:not(:has(input:checked)):hover {
      color: var(--ink);
    }
  }
  .word:has(input:focus-visible) {
    outline: var(--rule-heavy) solid var(--focus);
    outline-offset: 4px;
  }
  /* AI の強さ: 相手ごとに「席 強さ」の文字だけ（箱なし、2026-12-21）。行全体が選択欄 */
  .ai {
    display: grid;
    margin-top: 18px;
    font-size: 16px;
  }
  .pick {
    position: relative;
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 6px;
    min-height: 50px;
    line-height: 50px;
    border-top: var(--rule-hair) solid var(--rule-2);
    color: var(--muted);
    white-space: nowrap;
    cursor: pointer;
  }
  .pick b {
    font-size: 1.3em;
    font-weight: 600;
    color: var(--ink);
    text-decoration: underline 2px transparent;
    text-underline-offset: 0.3em;
    transition: text-decoration-color var(--dur-short) var(--ease-out);
  }
  .pick select {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    font: inherit;
    cursor: pointer;
    appearance: none;
  }
  .pick option {
    background: var(--paper-2);
    color: var(--ink);
    text-align: center;
  }
  /*
   * 開いた一覧: 枠なし・中央揃え（2026-12-16）。
   * 一覧の見た目を変えられるブラウザ（Chrome・Edge 135 以降）だけ。他は OS の一覧のまま
   */
  @supports (appearance: base-select) {
    .pick select,
    .pick select::picker(select) {
      appearance: base-select;
    }
    .pick select::picker(select) {
      padding: 4px 0;
      border: 0;
      background: var(--ink);
      color: var(--paper);
      font-size: 16px;
      opacity: 1;
    }
    .pick option {
      justify-content: center;
      min-height: 44px;
      padding: 0 12px;
      background: transparent;
      color: inherit;
      font-weight: 600;
      cursor: pointer;
    }
    .pick option::checkmark {
      display: none;
    }
    .pick option:hover,
    .pick option:focus-visible {
      outline: none;
      background: color-mix(in srgb, var(--paper) 18%, transparent);
    }
    .pick option:checked {
      box-shadow: inset 4px 0 0 currentColor;
    }
  }
  @media (hover: hover) {
    .pick:not(.vacant):hover b {
      text-decoration-color: currentColor;
    }
  }
  .pick:has(select:focus-visible) {
    outline: var(--rule-heavy) solid var(--focus);
    outline-offset: 2px;
  }
  /* 三麻の対面: 形は残して薄くする */
  .pick.vacant {
    opacity: 0.45;
    cursor: default;
  }
  /* 始める: 列の幅いっぱいの塗りに、文字と矢印 */
  .go-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 10px;
    margin-top: 22px;
  }
  .go {
    --disc: 88px;
    white-space: nowrap;
    display: flex;
    flex-direction: row-reverse;
    align-items: center;
    justify-content: space-between;
    width: 100%;
    padding: 0 0 0 26px;
    border: 0;
    background: var(--pop);
    color: var(--pop-ink);
    font-family: var(--font-display);
    font-size: 25px;
    font-weight: 900;
    cursor: pointer;
  }
  .disc {
    display: grid;
    place-items: center;
    width: var(--disc);
    height: var(--disc);
  }
  .disc svg {
    width: 56%;
    height: 56%;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    transition: translate 0.3s var(--spring);
  }
  @media (hover: hover) {
    .go:hover .disc svg {
      translate: 6px 0;
    }
  }
  /* 白: 塗らずに、強調色の四角い枠で囲む。ポインタを乗せたときと押したときだけ塗る */
  :global([data-theme='haku']) .go {
    border: 5px solid var(--pop);
    background: transparent;
    color: var(--ink);
    transition: background-color 0.2s var(--ease-out);
  }
  :global([data-theme='haku']) .disc {
    /* 枠の太さを引いて、ほかのデザインとボタンの高さを揃える */
    height: calc(var(--disc) - 10px);
  }
  @media (hover: hover) {
    :global([data-theme='haku']) .go:hover {
      background: var(--pop);
      color: var(--pop-ink);
    }
  }
  :global([data-theme='haku']) .go:active {
    background: var(--pop);
    color: var(--pop-ink);
  }
  .go:active .disc svg {
    translate: 12px 0;
  }
  .go:focus-visible {
    outline: var(--rule-heavy) solid var(--focus);
    outline-offset: 4px;
  }
  .go-row :global(.hold) {
    width: 100%;
    min-height: 52px;
  }

  .foot {
    position: absolute;
    right: 40px;
    bottom: 6px;
    font-size: 13px;
  }
  .link {
    min-height: var(--hit);
    padding: 0 4px;
    border: 0;
    background: none;
    color: var(--ink);
    text-decoration: underline var(--rule-hair) var(--rule-2);
    text-underline-offset: 4px;
    cursor: pointer;
  }

  @keyframes word-in {
    from {
      opacity: 0.3;
      translate: 0 0.12em;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .word:has(input:checked) {
      animation: none;
    }
  }

  /* 縦長と背の低い横長: 準備の欄を詰め、相手は 1 行に 3 つ並べる（強さを替えても折り返さない） */
  @media (orientation: portrait), (max-height: 620px) {
    .setup {
      gap: 8px;
      padding: 14px 20px;
    }
    .tag {
      font-size: 20px;
    }
    .sentence {
      gap: 4px;
    }
    .line {
      font-size: min(14cqi, 64px);
    }
    /* 押せる範囲の高さが行の高さを広げないよう、字より下にはみ出す分を次の行に重ねる */
    .word:not(:has(input:checked)) {
      margin-bottom: calc(1.1em - var(--hit));
    }
    .ai {
      grid-template-columns: repeat(3, minmax(0, 1fr));
      margin-top: 6px;
      font-size: 13px;
    }
    .pick {
      justify-content: flex-start;
      min-height: var(--hit);
      line-height: var(--hit);
    }
    .go-row {
      position: relative;
      margin-top: 6px;
    }
    /* 中断した対局があるとき: Continue と New game を横に並べる */
    .go-row:has(:global(.hold)) {
      grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
    }
    /* 長押しの案内: ボタンの下に余白がないので、上の空きに右揃えで出す */
    .go-row :global(.wrap) {
      position: static;
    }
    .go-row :global(.hint) {
      inset: auto 0 calc(100% - 2px) auto;
      translate: none;
    }
    .go {
      --disc: 60px;
      padding-left: 20px;
      font-size: 20px;
    }
    .go-row :global(.hold) {
      min-height: var(--hit);
    }
    .foot {
      display: none;
    }
    /* 数字は見出し語の上に積み、奥へ遠ざかる牌の手前の空きに収める */
    /* いちばん長い「純正九蓮宝燈」でも数字が右の列に重ならないよう、左の列が狭いときは名前も数字も小さくする */
    .band {
      --fig: calc(max(clamp(20px, 0.065 * var(--hero-w), 24px), 32 * var(--u)) / var(--s));
      align-items: end;
      padding-bottom: calc(10px / var(--s));
    }
    .hand-name {
      font-size: calc(clamp(13px, 0.0435 * var(--hero-w), 17px) / var(--s));
      line-height: 1;
    }
    .figures {
      gap: calc(min(16px, 0.04 * var(--hero-w)) / var(--s));
    }
    .figures div {
      flex-direction: column-reverse;
      gap: calc(4px / var(--s));
    }
    .figures dt {
      font-size: calc(11px / var(--s));
      line-height: 1;
    }
  }
  /* 縦長: 上に見出しと牌、下に対局の準備。上の段は、見出しと牌を画面の幅いっぱいにした高さか、画面の 57% まで */
  @media (orientation: portrait) {
    .screen {
      --side: 0px;
      --view-h: 100dvh;
      --u: min(var(--hero-w) / 881, (0.57 * var(--view-h) - 88px) / 669, (0.57 * var(--view-h) - 48px) / 759);
      --indent: 0px;
      --h: min((var(--hero-w) - 2 * var(--pad-x)) / 4.66, 169 * var(--u));
      --lead: 15px;
      --lead-gap: 10px;
      /* 見出しの下端から牌を描く範囲の上端まで。右上がりの列が、副題の右の端にも見出しの右下にもかからない所まで上げる */
      --rise: max(40px - 151 * var(--u), -65 * var(--u));
      /* 上の段が画面の 54% に足りない分は、見出しの上・見出しと牌の間・牌の下に分ける */
      --spare: max(0px, 0.54 * var(--view-h) - (48px + 2.59 * var(--h) + var(--rise) + 386 * var(--u)));
      --head-y: calc(12px + 0.1 * var(--h) + 0.25 * var(--spare));
      --stage-y: calc(var(--head-y) + 2.49 * var(--h) + var(--rise) + 0.4 * var(--spare));
      --hero-h: calc(var(--stage-y) + 386 * var(--u) + 36px + 0.35 * var(--spare));
    }
    .panels {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto 1fr;
    }
    .hero {
      height: calc(var(--hero-h) / var(--s));
    }
    .setup {
      align-content: space-evenly;
      border-top: var(--rule-hair) solid var(--rule-2);
    }
  }
  /* 下端のアイコンの列の分を除いた高さに収める */
  @media (orientation: portrait) and (max-width: 760px) {
    .screen {
      --rail-x: 0px;
      --view-h: calc(100dvh - var(--rail-h) - env(safe-area-inset-bottom));
      height: var(--view-h);
    }
  }
  /*
   * 背の低い縦長（アドレス欄が出ているスマホなど）: 役の名前と戦績の数字を省き、上の段を画面の 52% にする。
   * 牌が小さくなりすぎないよう、列を先に画面の幅いっぱいにとり、見出しは残りの高さに合わせる
   */
  @media (orientation: portrait) and (max-height: 760px) {
    .screen {
      --room: calc(0.52 * var(--view-h) - 54px);
      --u: min(var(--hero-w) / 881, var(--room) / 584);
      --h: min((var(--hero-w) - 2 * var(--pad-x)) / 4.66, (var(--room) - 221 * var(--u)) / 2.59);
      --lead: 12px;
      --lead-gap: 4px;
      --spare: 0px;
      --rise: calc(30px - 165 * var(--u));
      --hero-h: calc(var(--stage-y) + 386 * var(--u) + 12px);
    }
    .band {
      display: none;
    }
    .line {
      font-size: min(14cqi, 52px);
    }
  }
  /* 背の低い横長（スマホ横など） */
  @media (orientation: landscape) and (max-height: 620px) {
    .screen {
      --side: 46vw;
      --lead: max(12px, 19 * var(--u));
      --lead-gap: calc(8 * var(--u));
    }
  }
</style>
