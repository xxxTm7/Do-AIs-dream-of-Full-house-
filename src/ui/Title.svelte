<script lang="ts">
  import { tick } from 'svelte';
  import { AI_LEVEL_NAMES, AI_LEVELS, type AiLevel } from '../ai/types';
  import { randomSeed } from '../engine/rng';
  import type { Seat } from '../engine/state';
  import type { RuleConfig } from '../rules/types';
  import type { GameSetup } from './game/controller.svelte';
  import { loadStats } from '../storage/stats';
  import HoldButton from './controls/HoldButton.svelte';
  import TitleBackdrop from './title/TitleBackdrop.svelte';
  import YakumanReel from './title/YakumanReel.svelte';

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

  // 右上の数字の列: 選んでいる人数の戦績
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

  function overflows(el: HTMLElement, s: number): boolean {
    el.style.setProperty('--s', String(s));
    return el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1;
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
    const ro = new ResizeObserver(() => refit());
    ro.observe(el);
    void document.fonts?.ready.then(() => refit());
    return () => ro.disconnect();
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
  <TitleBackdrop />

  <div class="fit" bind:this={fitEl}>
    <main class="panels">
      <section class="hero">
        <h1>Do AIs <span class="dim">dream</span> of<br />Full house?</h1>
        <p class="lead">A.I.は役満の夢を見るのか？</p>
        <!-- 動画の下の無地の帯: 戦績の数字と役満の牌姿 -->
        <div class="band">
          <div class="band-in">
            <dl class="figures">
              {#each figures as f (f.label)}
                <div>
                  <dt>{f.label}</dt>
                  <dd>{f.value}</dd>
                </div>
              {/each}
            </dl>
            <div class="reel"><YakumanReel /></div>
          </div>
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
   * 左に牌の波の動画と大見出し、右に無地の「対局の準備」。左の下は無地の帯（戦績と役満の牌姿）。
   * 動画は画面に固定した層（TitleBackdrop）で、中身は --s 倍に縮む。両方の境目を揃えるため、
   * 右の列の幅（--side）と帯の高さ（--band）は画面の大きさで決め、中身の側では --s で割る
   */
  .screen {
    --side: 38vw;
    --band: 168px;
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
    min-height: 100%;
    overflow: visible;
  }
  .panels {
    display: grid;
    grid-template-columns: minmax(0, 1fr) calc(var(--side) / var(--s));
  }

  /* 左: 見出しと副題は動画の上、数字と役満は下の帯 */
  .hero {
    --pad: 44px;
    display: grid;
    grid-template-rows: auto auto 1fr;
    gap: 22px;
    padding: 52px var(--pad) 0;
  }
  /* 縦長の太字を大文字で大きく置き、dream だけ輪郭にする。中を地の色で塗り、牌の上でも読めるようにする */
  h1 {
    margin: 0;
    font-family: var(--font-poster);
    font-weight: 900;
    text-transform: uppercase;
    font-size: min(9.4vw, 17vh);
    line-height: 0.82;
    letter-spacing: -0.005em;
    color: var(--ink);
    /*
     * 開いたときに下から 1.8 秒かけて浮かび上がり、その後は見出し全体が 9 秒周期でゆっくり上下に漂う。
     * 浮かび上がりは transform、漂いは translate と scale で書き、2 つの動きが打ち消し合わないようにする
     */
    transform-origin: 0 50%;
    animation:
      emerge 1.8s cubic-bezier(0.25, 0.6, 0.35, 1) 450ms both,
      drift 9s ease-in-out 2.2s infinite;
  }
  .dim {
    color: var(--title-dream);
    -webkit-text-stroke: 2px var(--ink);
    paint-order: stroke fill;
  }
  .lead {
    justify-self: start;
    margin: 0;
    padding: 9px 12px 11px 18px;
    background: var(--title-band);
    color: var(--title-band-ink);
    /* 極太の見出しと対比させ、細い明朝を字間広めに置く */
    font-family: var(--font-poster-ja);
    font-size: clamp(16px, 1.5vw, 21px);
    letter-spacing: 0.32em;
  }
  /*
   * 帯: 上に戦績の数字、下に役満の牌姿を帯の幅いっぱいに置く。牌の大きさは、帯の幅と、
   * 数字などを除いた残りの高さ（--reel-rest を引いた分）の小さいほうで決まるので、ほかの物に重ならない
   */
  .band {
    container: band / size;
    align-self: end;
    height: calc(var(--band) / var(--s));
    min-width: 0;
  }
  .band-in {
    --fig: calc(clamp(22px, 6.4cqi, 36px) * var(--figure-scale));
    --reel-rest: calc(var(--fig) + 10px + 20px + 14px);
    display: grid;
    align-content: center;
    gap: 10px;
    height: 100%;
  }
  .figures {
    display: flex;
    gap: clamp(14px, 5cqi, 34px);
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
    font-size: var(--fig);
    line-height: 1;
    letter-spacing: var(--figure-tracking);
  }
  .figures dt {
    font-size: clamp(12px, 2.4cqi, 13px);
    white-space: nowrap;
    color: var(--muted);
  }
  .reel {
    min-width: 0;
  }
  /* 幅があるとき: 役満の名前を数字の行の右端に置き、空いた高さを牌に使う */
  @container band (min-width: 760px) {
    .band-in {
      --reel-rest: calc(var(--fig) + 10px + 16px);
    }
    .reel :global(figcaption) {
      position: absolute;
      right: 0;
      bottom: calc(100% + 12px);
      font-size: 15px;
    }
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

  @keyframes emerge {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
  }
  @keyframes word-in {
    from {
      opacity: 0.3;
      translate: 0 0.12em;
    }
  }
  @keyframes drift {
    0%,
    100% {
      translate: 0 0;
      scale: 1;
    }
    50% {
      translate: 0 -8px;
      scale: 1.015;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .word:has(input:checked),
    h1 {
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
      margin-top: 6px;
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
  }
  /* 縦長: 上に動画と見出し、帯に戦績の数字、下に対局の準備 */
  @media (orientation: portrait) {
    .screen {
      --band: 180px;
      /* 動画の高さ。見出し 3 行と副題が入る */
      --film: calc(min(18.6vw, 116px) * 2.46 + 104px);
    }
    .panels {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto 1fr;
    }
    .hero {
      --pad: 20px;
      gap: 14px;
      height: calc((var(--film) + var(--band)) / var(--s));
      padding-top: 24px;
    }
    h1 {
      font-size: calc(min(18.6vw, 116px) / var(--s));
    }
    .dim {
      -webkit-text-stroke-width: 1.4px;
    }
    .lead {
      font-size: 15px;
      letter-spacing: 0.2em;
    }
    .setup {
      align-content: space-evenly;
      border-top: var(--rule-hair) solid var(--rule-2);
    }
  }
  /* 背の高い大きな画面: 帯を高くして、牌を大きくする */
  @media (orientation: landscape) and (min-height: 1200px) {
    .screen {
      --band: 230px;
    }
  }
  /* 縦長のスマホ: 役満の牌姿を省く */
  @media (orientation: portrait) and (max-width: 600px) {
    .screen {
      --band: 86px;
    }
    .reel {
      display: none;
    }
    .band-in {
      --fig: calc(30px * var(--figure-scale));
    }
    .figures {
      justify-content: space-between;
    }
    .figures div {
      flex-direction: column-reverse;
      gap: 6px;
    }
  }
  /* 下端のアイコンの列の分を除いた高さに収める */
  @media (orientation: portrait) and (max-width: 760px) {
    .screen {
      height: calc(100dvh - var(--rail-h) - env(safe-area-inset-bottom));
    }
  }
  /* 背の低い縦長のスマホ（SE など）: 戦績の数字も省く */
  @media (orientation: portrait) and (max-height: 760px) {
    .screen {
      --band: 0px;
    }
    .band {
      display: none;
    }
    /* 中断した対局があるとき: Continue と New game を横に並べて高さに収める */
    .go-row:has(:global(.hold)) {
      grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
    }
  }
  /* 背の低い横長（スマホ横など）: 見出しと準備だけにする */
  @media (orientation: landscape) and (max-height: 620px) {
    .screen {
      --side: 46vw;
      --band: 0px;
    }
    .hero {
      --pad: 20px;
      align-content: center;
      grid-template-rows: auto;
      padding-top: 0;
    }
    h1 {
      font-size: calc(min(9.4vw, 22vh) / var(--s));
    }
    .lead,
    .band {
      display: none;
    }
    /* 中断した対局があるとき: Continue と New game を横に並べて高さに収める */
    .go-row:has(:global(.hold)) {
      grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
    }
  }
</style>
