<script lang="ts">
  import { tick } from 'svelte';
  import { AI_LEVEL_NAMES, AI_LEVELS, type AiLevel } from '../ai/types';
  import { randomSeed } from '../engine/rng';
  import type { Seat } from '../engine/state';
  import type { RuleConfig } from '../rules/types';
  import type { GameSetup } from './game/controller.svelte';
  import { loadStats } from '../storage/stats';
  import HoldButton from './controls/HoldButton.svelte';
  import GlyphBackdrop from './title/GlyphBackdrop.svelte';
  // 背景の元画像（作成者が提供した雀卓の写真。縮小し、メタデータは消してある）
  import tablePhoto from '../assets/title/table.jpg';
  import YakumanReel from './title/YakumanReel.svelte';
  import { titleMotion, titleMotionAllowed, titleStill } from './title/title-motion.svelte';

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
  const opponents = $derived(
    players === 4
      ? [
          { name: '下家', idx: 0 },
          { name: '対面', idx: 1 },
          { name: '上家', idx: 2 },
        ]
      : [
          { name: '下家', idx: 0 },
          { name: '上家', idx: 2 },
        ],
  );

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
  const still = $derived(titleStill());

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

  /** ガラスの札の光を指・ポインタの位置へ寄せる（quiet-desk の時計の札を参考） */
  function moveLight(e: PointerEvent) {
    if (still) return;
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--lx', `${(((e.clientX - r.left) / r.width) * 100).toFixed(1)}%`);
    el.style.setProperty('--ly', `${(((e.clientY - r.top) / r.height) * 100).toFixed(1)}%`);
  }
</script>

{#snippet icon(name: 'home' | 'help' | 'stats' | 'settings')}
  <svg viewBox="0 0 24 24" aria-hidden="true">
    {#if name === 'home'}
      <rect x="4" y="4" width="6.5" height="6.5" rx="2" /><rect
        x="13.5"
        y="4"
        width="6.5"
        height="6.5"
        rx="2"
      />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="2" /><rect
        x="13.5"
        y="13.5"
        width="6.5"
        height="6.5"
        rx="2"
      />
    {:else if name === 'help'}
      <path d="M5 5.5A1.5 1.5 0 0 1 6.5 4H18v14H6.5A1.5 1.5 0 0 0 5 19.5z" /><path
        d="M5 19.5A1.5 1.5 0 0 0 6.5 21H18"
      />
      <path d="M9 8.5h5" />
    {:else if name === 'stats'}
      <path d="M5 20V11" /><path d="M10 20V5" /><path d="M15 20v-6" /><path d="M20 20V8" />
    {:else}
      <path d="M4 7h9" /><path d="M17 7h3" /><circle cx="15" cy="7" r="2" /><path d="M4 17h3" />
      <path d="M11 17h9" /><circle cx="9" cy="17" r="2" />
    {/if}
  </svg>
{/snippet}

<div class="screen" class:scroll={!fits} bind:this={screenEl}>
  <GlyphBackdrop image={tablePhoto} />

  <div class="fit" bind:this={fitEl}>
    <nav class="rail" aria-label="画面">
      <button class="rail-btn" aria-current="page" aria-label="タイトル" title="タイトル">
        {@render icon('home')}
      </button>
      <button class="rail-btn" aria-label="役と遊び方" title="役と遊び方" onclick={() => onOpen('help')}>
        {@render icon('help')}
      </button>
      <button class="rail-btn" aria-label="戦績" title="戦績" onclick={() => onOpen('stats')}>
        {@render icon('stats')}
      </button>
      <button class="rail-btn" aria-label="設定" title="設定" onclick={() => onOpen('settings')}>
        {@render icon('settings')}
      </button>
    </nav>

    <header class="top">
      <p class="crumb">AI 対局 <strong>{players === 4 ? '四人麻雀' : '三人麻雀'}</strong></p>
      {#if titleMotionAllowed()}
        <button
          class="btn btn-quiet motion"
          aria-pressed={titleMotion.paused}
          title="背景と牌の帯の動きを止める"
          onclick={() => (titleMotion.paused = !titleMotion.paused)}
        >
          {titleMotion.paused ? '動きを再開' : '動きを止める'}
        </button>
      {/if}
    </header>

    <main class="panels">
      <section class="hero" class:still>
        <p class="badge"><span>AI</span>ブラウザの中だけで動く麻雀</p>
        <h1>Do AIs <span class="dim">dream</span> of<br />Full house?</h1>
        <p class="lead">コンピュータの 3 人（三人麻雀は 2 人）と打てます。インストールも登録もいりません。</p>
        <dl class="figures">
          {#each figures as f (f.label)}
            <div>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          {/each}
        </dl>
        <div class="card" onpointermove={moveLight} role="presentation">
          <p class="card-head">役満の牌姿</p>
          <YakumanReel />
        </div>
      </section>

      <section class="panel setup" aria-labelledby="setup-title">
        <div class="panel-head">
          <h2 id="setup-title">対局</h2>
          <span class="chip">{rules.length === 'tonpuu' ? '東風戦' : '半荘戦'}</span>
        </div>
        {#if canResume}
          <button class="btn btn-primary wide" onclick={onResume}>続きから打つ</button>
        {/if}
        <form
          class="setup-form"
          onsubmit={(e) => {
            e.preventDefault();
            start();
          }}
        >
          <fieldset>
            <legend>人数</legend>
            <div class="seg">
              <label>
                <input type="radio" name="players" checked={players === 4} onchange={() => onPlayers(4)} />
                四人麻雀
              </label>
              <label>
                <input type="radio" name="players" checked={players === 3} onchange={() => onPlayers(3)} />
                三人麻雀
              </label>
            </div>
          </fieldset>
          <fieldset>
            <legend>長さ</legend>
            <div class="seg">
              <label>
                <input
                  type="radio"
                  name="length"
                  checked={rules.length === 'tonpuu'}
                  onchange={() => onRules({ ...rules, length: 'tonpuu' })}
                />
                東風戦
              </label>
              <label>
                <input
                  type="radio"
                  name="length"
                  checked={rules.length === 'hanchan'}
                  onchange={() => onRules({ ...rules, length: 'hanchan' })}
                />
                半荘戦
              </label>
            </div>
          </fieldset>
          <fieldset class="ai">
            <legend>AI の強さ</legend>
            <div class="rows">
              {#each opponents as o (o.name)}
                <label class="row">
                  <span>{o.name}</span>
                  <select
                    class="field-input"
                    value={levels[o.idx]}
                    onchange={(e) => setLevel(o.idx, e.currentTarget.value as AiLevel)}
                  >
                    {#each AI_LEVELS as l (l)}<option value={l}>{AI_LEVEL_NAMES[l]}</option>{/each}
                  </select>
                </label>
              {/each}
            </div>
          </fieldset>
          <button type="button" class="row rules" onclick={onEditRules}>
            <span class="rules-text">
              ルールを見る・変える
              <small>
                配給 {rules.startingPoints.toLocaleString('ja-JP')}点・赤{rules.redFives.m +
                  rules.redFives.p +
                  rules.redFives.s}枚・{rules.kuitan ? '喰いタンあり' : '喰いタンなし'}{rules.timeLimit
                  ? '・持ち時間あり'
                  : ''}
              </small>
            </span>
            <svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" /></svg>
          </button>
          {#if canResume}
            <HoldButton
              label="新しく始める"
              hint="途中の対局は消えます。長押しで始めます"
              onConfirm={start}
            />
          {:else}
            <button class="btn btn-primary wide" type="submit">対局を始める</button>
          {/if}
        </form>
      </section>
    </main>

    <footer class="foot">
      <span>通信なし・ブラウザの中だけで動きます</span>
      <button class="link" onclick={() => onOpen('help')}>クレジット</button>
    </footer>
  </div>
</div>

<style>
  /* 画面いっぱいの枠。中身（.fit）を --s 倍に縮めて収める */
  .screen {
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
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: auto 1fr auto;
    column-gap: 20px;
    width: calc(100% / var(--s));
    height: calc(100% / var(--s));
    padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
      max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
    /* アイコンの列は常に左端に置く。中身は幅 1240px までで、残りの幅の中央に寄せる */
    padding-left: max(10px, env(safe-area-inset-left));
    transform: scale(var(--s));
    transform-origin: 0 0;
    overflow: hidden;
  }
  .scroll .fit {
    height: auto;
    min-height: 100%;
    overflow: visible;
  }

  .top,
  .panels,
  .foot {
    width: 100%;
    max-width: 1240px;
    justify-self: center;
  }

  /* 左のアイコンの列（quiet-desk の枠組みを参考） */
  .rail {
    position: relative;
    z-index: 3;
    grid-row: 1 / -1;
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 10px;
    border-radius: 30px;
    background: color-mix(in oklch, var(--paper-3) 55%, transparent);
    box-shadow: inset 0 0 0 1px var(--rule-2);
    -webkit-backdrop-filter: blur(16px);
    backdrop-filter: blur(16px);
  }
  .rail-btn {
    display: grid;
    place-items: center;
    width: 62px;
    height: 62px;
    padding: 0;
    border: 0;
    border-radius: 21px;
    background: transparent;
    color: var(--ink-2);
    cursor: pointer;
    transition:
      background-color var(--dur-short) var(--ease-out),
      scale 0.25s var(--spring);
  }
  .rail-btn svg {
    width: 28px;
    height: 28px;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.6;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .rail-btn[aria-current='page'] {
    background: var(--accent);
    box-shadow: var(--shadow);
    color: var(--accent-ink);
    cursor: default;
  }
  @media (hover: hover) {
    .rail-btn:not([aria-current]):hover {
      background: var(--surface-2);
    }
  }
  .rail-btn:not([aria-current]):active {
    scale: 0.94;
  }

  .top {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 48px;
  }
  .crumb {
    margin: 0;
    color: var(--muted);
    font-size: 15px;
  }
  .crumb strong {
    margin-left: 6px;
    color: var(--ink);
    font-weight: 600;
  }
  .motion {
    min-height: 40px;
    padding: 0 14px;
    font-size: 13px;
    box-shadow: none;
  }

  .panels {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    gap: 16px;
    align-items: start;
    align-content: start;
    padding: 8px 0 16px;
  }

  /* 左: 文字は背景の上に直に置く（動画の見出しを参考）。札だけガラス */
  .hero {
    display: grid;
    align-content: start;
    gap: 18px;
    padding: clamp(8px, 3vw, 40px) clamp(4px, 1.5vw, 24px) 0;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    justify-self: start;
    margin: 0;
    padding: 4px 12px 4px 4px;
    border-radius: var(--radius-pill);
    background: var(--surface-2);
    box-shadow: inset 0 0 0 1px var(--rule-2);
    font-size: 12px;
    color: var(--ink-2);
  }
  .badge span {
    padding: 2px 9px;
    border-radius: var(--radius-pill);
    background: var(--accent);
    color: var(--accent-ink);
    font-weight: 600;
  }
  h1 {
    margin: 0;
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: clamp(34px, 4.3vw, 62px);
    line-height: 1.02;
    letter-spacing: var(--tracking-display);
    /* 下から 1.8 秒かけて浮かび上がる。15 秒ごとに一度消えて、また浮かび上がる */
    animation: emerge 15s var(--ease-out) 450ms infinite both;
  }
  .dim {
    color: var(--muted);
  }
  .still h1 {
    animation: none;
  }
  .lead {
    max-width: 30em;
    margin: 0;
    color: var(--ink-2);
    word-break: auto-phrase;
  }
  .figures {
    display: flex;
    flex-wrap: wrap;
    gap: 12px 36px;
    margin: 6px 0 0;
  }
  .figures div {
    display: flex;
    flex-direction: column-reverse;
  }
  .figures dd {
    margin: 0;
    font-family: var(--font-figure);
    font-weight: 300;
    font-size: clamp(26px, 2.6vw, 36px);
    letter-spacing: -0.02em;
  }
  .figures dt {
    font-size: 13px;
    color: var(--muted);
  }
  /* 光が指を追うガラスの札 */
  .card {
    --lx: 30%;
    --ly: 20%;
    display: grid;
    gap: 8px;
    padding: 14px 0 12px;
    border-radius: var(--radius-card);
    background:
      radial-gradient(260px 180px at var(--lx) var(--ly), oklch(100% 0 0 / 0.1), transparent 70%),
      color-mix(in oklch, var(--paper-2) 45%, transparent);
    box-shadow:
      inset 0 0 0 1px var(--rule-2),
      inset 0 1px 0 oklch(100% 0 0 / 0.14);
    -webkit-backdrop-filter: blur(14px);
    backdrop-filter: blur(14px);
  }
  .card-head {
    margin: 0;
    padding: 0 18px;
    font-size: 12px;
    color: var(--muted);
  }

  /* 右: 対局の準備（ガラスの面） */
  .panel {
    display: grid;
    gap: 14px;
    padding: 22px;
    border-radius: 30px;
    background: color-mix(in oklch, var(--paper-2) 62%, transparent);
    box-shadow:
      inset 0 0 0 1px var(--rule-2),
      0 30px 60px -30px oklch(0% 0 0 / 0.6);
    -webkit-backdrop-filter: blur(20px) saturate(1.2);
    backdrop-filter: blur(20px) saturate(1.2);
  }
  .panel-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  h2 {
    margin: 0;
    font-size: 26px;
    font-weight: 600;
  }
  .chip {
    padding: 4px 12px;
    border-radius: var(--radius-pill);
    background: var(--surface-2);
    font-size: 13px;
    color: var(--ink-2);
  }
  .setup-form {
    display: grid;
    gap: 14px;
  }
  fieldset {
    display: grid;
    gap: 8px;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    float: left;
    width: 100%;
    padding: 0 0 8px;
    font-size: 13px;
    color: var(--muted);
  }
  .seg,
  .rows {
    clear: both;
  }
  .rows {
    display: grid;
    gap: 6px;
  }
  /* 一覧の行（quiet-desk のタスクの行を参考） */
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 52px;
    padding: 4px 6px 4px 16px;
    border: 0;
    border-radius: 16px;
    background: var(--surface);
    box-shadow: inset 0 0 0 1px var(--rule-2);
    color: var(--ink);
    text-align: left;
    cursor: pointer;
  }
  .row select {
    min-width: 8.5em;
  }
  .rules {
    padding-right: 14px;
    transition:
      background-color var(--dur-short) var(--ease-out),
      scale 0.25s var(--spring);
  }
  @media (hover: hover) {
    .rules:hover {
      background: var(--surface-2);
    }
  }
  .rules:active {
    scale: 0.98;
  }
  .rules-text {
    display: grid;
    gap: 2px;
    font-weight: 500;
  }
  .rules small {
    color: var(--muted);
    font-size: 12px;
    font-weight: 400;
  }
  .chev {
    width: 18px;
    height: 18px;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .wide {
    width: 100%;
    min-height: 54px;
    font-size: 16px;
  }
  .setup-form :global(.hold) {
    width: 100%;
    min-height: 54px;
    font-size: 16px;
  }

  .foot {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    font-size: 13px;
    color: var(--muted);
  }
  .link {
    min-height: var(--hit);
    padding: 0 4px;
    border: 0;
    background: none;
    color: var(--ink-2);
    text-decoration: underline var(--rule-hair) var(--rule-2);
    text-underline-offset: 4px;
    cursor: pointer;
  }

  /* 15 秒のうち、0〜1.8 秒で現れ、14.3 秒まで表示、最後の 0.7 秒で消える */
  @keyframes emerge {
    0% {
      opacity: 0;
      transform: translateY(12px);
      animation-timing-function: cubic-bezier(0.25, 0.6, 0.35, 1);
    }
    12%,
    95.3% {
      opacity: 1;
      transform: none;
    }
    95.3% {
      animation-timing-function: var(--ease-in);
    }
    100% {
      opacity: 0;
      transform: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    h1 {
      animation: none;
    }
  }

  /*
   * 縦横比ごとの並べ方。
   * 横長: 左に見出し、右に対局の準備。縦長: 一列に並べる。
   * 縦長と背の低い横長では、対局の準備を詰めて（見出しの横に項目名、AI は横に 3 つ）高さを抑える
   */
  @media (orientation: portrait) {
    .panels {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  @media (orientation: portrait), (max-height: 620px) {
    .panel {
      gap: 10px;
      padding: 16px;
      border-radius: 24px;
    }
    h2 {
      font-size: 20px;
    }
    .setup-form {
      gap: 10px;
    }
    /* 項目名を左、選択肢を右に並べる（legend は float なので描画上の凡例にならず、grid の項目になる） */
    fieldset:not(.ai) {
      grid-template-columns: 4.2em minmax(0, 1fr);
      align-items: center;
      gap: 0;
    }
    fieldset:not(.ai) legend {
      width: auto;
      padding: 0;
    }
    .ai legend {
      padding-bottom: 0;
    }
    .rows {
      grid-auto-flow: column;
      grid-auto-columns: minmax(0, 1fr);
    }
    .rows .row {
      flex-direction: column;
      align-items: stretch;
      gap: 2px;
      min-height: 0;
      padding: 6px;
      border-radius: 14px;
    }
    .rows .row span {
      padding-left: 6px;
      font-size: 12px;
      color: var(--muted);
    }
    .row select {
      min-width: 0;
      width: 100%;
    }
    .rules {
      min-height: 48px;
    }
    .rules-text {
      min-width: 0;
    }
    .rules small {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .wide,
    .setup-form :global(.hold) {
      min-height: 48px;
    }
  }
  /* 縦長のスマホ: 説明文を省き、見出しまわりを詰める */
  @media (orientation: portrait) and (max-width: 600px) {
    .hero {
      gap: 12px;
      padding: 4px 2px 0;
    }
    .lead {
      display: none;
    }
    .figures {
      gap: 8px 28px;
      margin: 0;
    }
    .figures dd {
      font-size: 24px;
    }
  }
  /* 背の低い横長（スマホ横など）: 見出しと役満の札、対局の準備だけにする */
  @media (orientation: landscape) and (max-height: 620px) {
    .top {
      min-height: 36px;
    }
    .badge,
    .lead,
    .figures,
    .foot {
      display: none;
    }
    .hero {
      gap: 12px;
      padding: 4px 0 0;
    }
    h1 {
      font-size: clamp(24px, 3.4vw, 40px);
    }
    .rail {
      gap: 6px;
      padding: 6px;
      border-radius: 22px;
    }
    .rail-btn {
      width: 50px;
      height: 50px;
      border-radius: 17px;
    }
  }
  /* 背の低い縦長のスマホ（SE など）: 札と戦績の数字も省く */
  @media (orientation: portrait) and (max-height: 760px) {
    .badge,
    .figures {
      display: none;
    }
  }
  /* さらに背の低い横長: 余白と規則の補足を省く */
  @media (orientation: landscape) and (max-height: 420px) {
    .fit {
      padding-top: max(8px, env(safe-area-inset-top));
      padding-bottom: max(8px, env(safe-area-inset-bottom));
    }
    .panels {
      padding: 4px 0 0;
    }
    .panel {
      padding: 12px 14px;
    }
    .rules small {
      display: none;
    }
    .rules {
      min-height: var(--hit);
    }
  }
  /* 縦長で幅の狭い画面: アイコンの列は下に置く */
  @media (orientation: portrait) and (max-width: 760px) {
    .fit {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: auto 1fr auto auto;
    }
    .rail {
      grid-row: 4;
      flex-direction: row;
      justify-content: space-around;
      margin-top: 8px;
      padding: 8px;
    }
    .foot {
      flex-wrap: wrap;
    }
  }
</style>
