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
  // 背景の元画像（作成者が提供した雀卓の写真。縮小し、メタデータは消してある）
  import YakumanReel from './title/YakumanReel.svelte';
  import { titleStill } from './title/title-motion.svelte';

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

{#snippet arrow()}
  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg>
{/snippet}

<div class="screen" class:scroll={!fits} bind:this={screenEl}>
  <TitleBackdrop />

  <div class="fit" bind:this={fitEl}>
    <main class="panels">
      <section class="hero" class:still>
        <h1>Do AIs <span class="dim">dream</span> of<br />Full house?</h1>
        <p class="lead">A.I.は役満の夢を見るのか？</p>
        <dl class="figures">
          {#each figures as f (f.label)}
            <div>
              <dt>{f.label}</dt>
              <dd>{f.value}</dd>
            </div>
          {/each}
        </dl>
        <div class="card" onpointermove={moveLight} role="presentation">
          <YakumanReel />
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
            <span class="vs" aria-hidden="true">vs</span>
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
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: 1fr auto;
    width: calc(100% / var(--s));
    height: calc(100% / var(--s));
    padding: max(16px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right))
      max(16px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
    /* ページのアイコンの列は App 側（NavRail）。中身は幅 1240px までで中央に寄せる */
    transform: scale(var(--s));
    transform-origin: 0 0;
    overflow: hidden;
  }
  .scroll .fit {
    height: auto;
    min-height: 100%;
    overflow: visible;
  }

  .panels,
  .foot {
    width: 100%;
    max-width: 1240px;
    justify-self: center;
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
  /* 見出しは縦長の太字を大文字で大きく置き、dream だけ輪郭にする */
  h1 {
    margin: 0;
    font-family: var(--font-poster);
    font-weight: 900;
    text-transform: uppercase;
    font-size: clamp(50px, 6.4vw, 100px);
    line-height: 0.84;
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
    color: transparent;
    -webkit-text-stroke: 1.5px var(--ink);
  }
  .still h1 {
    animation: none;
  }
  .lead {
    max-width: 30em;
    margin: 0;
    /* 極太の見出しと対比させ、細い明朝を字間広めに置く */
    font-family: var(--font-poster-ja);
    font-size: clamp(16px, 1.5vw, 21px);
    letter-spacing: 0.32em;
    color: var(--ink);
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
  /* 光が指を追うガラスの札。枠は付けず、四辺を背景へぼかして溶け込ませる */
  .card {
    --lx: 30%;
    --ly: 20%;
    --fade: 28px;
    display: grid;
    gap: 8px;
    padding: 22px 30px 20px;
    background:
      radial-gradient(260px 180px at var(--lx) var(--ly), oklch(100% 0 0 / 0.1), transparent 70%),
      color-mix(in oklch, var(--paper-2) 45%, transparent);
    -webkit-backdrop-filter: blur(14px);
    backdrop-filter: blur(14px);
    -webkit-mask-image:
      linear-gradient(90deg, transparent, #000 var(--fade), #000 calc(100% - var(--fade)), transparent),
      linear-gradient(transparent, #000 var(--fade), #000 calc(100% - var(--fade)), transparent);
    -webkit-mask-composite: source-in;
    mask-image:
      linear-gradient(90deg, transparent, #000 var(--fade), #000 calc(100% - var(--fade)), transparent),
      linear-gradient(transparent, #000 var(--fade), #000 calc(100% - var(--fade)), transparent);
    mask-composite: intersect;
  }

  /*
   * 右: 対局の準備。枠を置かず、大きな文の単語を押して選ぶ。
   * 選んでいる語を大きく下線付きで、もう一方の語を小さな札で横に出し、札を押すと入れ替わる
   */
  .setup {
    --veil: oklch(16% 0.06 262 / 0.75);
    --disc: 74px;
    /* この部分は角丸を使わない（作成者の指定、2026-12-14） */
    --radius-pill: 0;
    --radius-card: 0;
    --radius-field: 0;
    container-type: inline-size;
    display: grid;
    align-content: center;
    gap: 18px;
    padding: 20px 4px 8px 28px;
    border-left: 1px solid var(--rule-2);
  }
  .setup-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
  }
  /* 見出しと同じ等幅の書体で大きく */
  .tag {
    margin: 0;
    font-family: var(--font-display);
    font-size: clamp(24px, 7.5cqi, 40px);
    font-weight: var(--display-weight);
    line-height: 1;
    letter-spacing: 0.04em;
    color: var(--ink);
  }
  .rule-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: var(--hit);
    padding: 0 6px 0 12px;
    border: 0;
    border-radius: var(--radius-pill);
    background: var(--veil);
    box-shadow: inset 0 0 0 1px var(--rule-2);
    font-family: var(--font-figure);
    font-size: 12px;
    color: var(--ink-2);
    cursor: pointer;
    transition: background-color var(--dur-short) var(--ease-out);
  }
  @media (hover: hover) {
    .rule-link:hover {
      background: oklch(28% 0.07 262 / 0.85);
    }
  }
  .chev {
    width: 16px;
    height: 16px;
    flex: none;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .sentence {
    display: grid;
    gap: 16px;
    /* 背景の明るい文字の粒の上でも文字を読みやすくする */
    text-shadow: 0 1px 14px oklch(14% 0.06 262 / 0.9);
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 14px;
    font-size: clamp(34px, 11.5cqi, 64px);
    font-weight: 600;
    line-height: 1.14;
    letter-spacing: -0.02em;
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
    text-decoration: underline 3px oklch(100% 0 0 / 0.55);
    text-underline-offset: 0.2em;
    animation: word-in 0.45s var(--spring);
  }
  /* 選んでいない語: 斜線の後ろに薄く小さく置く（枠で囲まない） */
  .word:not(:has(input:checked)) {
    order: 1;
    display: inline-flex;
    align-items: baseline;
    min-height: var(--hit);
    padding: 0 4px;
    font-size: 0.42em;
    font-weight: 400;
    letter-spacing: 0;
    color: var(--muted);
    transition: color var(--dur-short) var(--ease-out);
  }
  .word:not(:has(input:checked))::before {
    margin-right: 0.45em;
    color: oklch(100% 0 0 / 0.35);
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
  /* AI の強さ: 相手ごとの札。札全体が選択欄 */
  .ai {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 4px;
    font-size: 15px;
  }
  .vs {
    padding: 4px 7px;
    background: var(--veil);
    font-family: var(--font-figure);
    color: var(--muted);
  }
  .pick {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: var(--hit);
    padding: 0 32px 0 16px;
    border-radius: var(--radius-pill);
    background: var(--veil);
    box-shadow: inset 0 0 0 1px var(--rule-2);
    color: var(--ink-2);
    -webkit-backdrop-filter: blur(8px);
    backdrop-filter: blur(8px);
    cursor: pointer;
    transition: background-color var(--dur-short) var(--ease-out);
  }
  .pick b {
    font-weight: 600;
    color: var(--ink);
  }
  .pick::after {
    position: absolute;
    right: 15px;
    top: 50%;
    width: 6px;
    height: 6px;
    border-right: 1.5px solid var(--muted);
    border-bottom: 1.5px solid var(--muted);
    translate: 0 -70%;
    rotate: 45deg;
    content: '';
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
      margin-top: 6px;
      padding: 4px 0;
      border: 0;
      background: oklch(18% 0.06 262 / 0.92);
      -webkit-backdrop-filter: blur(14px);
      backdrop-filter: blur(14px);
      color: var(--ink);
      font-size: 15px;
      opacity: 1;
    }
    .pick option {
      justify-content: center;
      min-height: 40px;
      padding: 0 12px;
      background: transparent;
      color: var(--ink-2);
      font-weight: 600;
      cursor: pointer;
    }
    .pick option::checkmark {
      display: none;
    }
    .pick option:hover,
    .pick option:focus-visible {
      outline: none;
      background: oklch(100% 0 0 / 0.1);
      color: var(--ink);
    }
    .pick option:checked {
      color: var(--ink);
      box-shadow: inset 0 -2px 0 var(--ink);
    }
  }
  @media (hover: hover) {
    .pick:not(.vacant):hover {
      background: oklch(28% 0.07 262 / 0.85);
    }
  }
  .pick:has(select:focus-visible) {
    outline: var(--rule-heavy) solid var(--focus);
    outline-offset: 2px;
  }
  /* 三麻の対面: 形は残して薄くする */
  .pick.vacant {
    opacity: 0.4;
    cursor: default;
  }
  /* 矢印は消すが、幅は四麻の札と同じにする（人数で全体の縮み方が変わらないように） */
  .pick.vacant::after {
    visibility: hidden;
  }
  /* 始める: 丸い矢印のボタンと文字 */
  .go-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px 28px;
    margin-top: 12px;
  }
  .go {
    display: inline-flex;
    align-items: center;
    gap: 18px;
    padding: 0;
    border: 0;
    background: none;
    font-size: 20px;
    font-weight: 600;
    color: var(--ink);
    cursor: pointer;
  }
  .disc {
    display: grid;
    place-items: center;
    width: var(--disc);
    height: var(--disc);
    background: var(--ink);
    color: var(--accent-ink);
    box-shadow: 0 0 0 8px oklch(100% 0 0 / 0.08);
    transition:
      box-shadow 0.3s var(--ease-out),
      scale 0.3s var(--spring);
  }
  /* 四角は小さめ、矢印は四角に対して大きめ（2026-12-16） */
  .disc svg {
    width: 56%;
    height: 56%;
    fill: none;
    stroke: currentColor;
    stroke-width: 2;
    stroke-linecap: round;
    stroke-linejoin: round;
    transition: translate 0.3s var(--spring);
  }
  @media (hover: hover) {
    .go:hover .disc {
      box-shadow: 0 0 0 13px oklch(100% 0 0 / 0.12);
    }
    .go:hover .disc svg {
      translate: 3px 0;
    }
  }
  .go:active .disc {
    scale: 0.94;
  }
  .go:focus-visible {
    outline: none;
  }
  .go:focus-visible .disc {
    outline: var(--rule-heavy) solid var(--focus);
    outline-offset: 12px;
  }
  .go-row :global(.hold) {
    min-height: 48px;
    padding: 0 22px;
  }

  .foot {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: flex-end;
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
      translate: 0 -10px;
      scale: 1.02;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .word:has(input:checked) {
      animation: none;
    }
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
    .setup {
      --disc: 58px;
      gap: 12px;
    }
    .sentence {
      gap: 12px;
    }
    .line {
      font-size: clamp(30px, 10cqi, 44px);
    }
    /* 相手の札は 1 行に 3 つ並べ、幅を等分する（強さを替えても折り返さない） */
    .ai {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 6px;
      font-size: 14px;
    }
    .vs {
      display: none;
    }
    .pick {
      justify-content: center;
      gap: 6px;
      padding: 0 24px 0 10px;
      white-space: nowrap;
    }
    .pick::after {
      right: 11px;
    }
    .go-row {
      margin-top: 6px;
    }
    .go {
      font-size: 18px;
    }
  }
  /* 縦長: 見出しの下に横線で区切って続ける */
  @media (orientation: portrait) {
    .setup {
      padding: 16px 2px 0;
      border-top: 1px solid var(--rule-2);
      border-left: 0;
    }
  }
  /* 縦長のスマホ: 見出しまわりを詰める（副題は見出しの一部として残す） */
  @media (orientation: portrait) and (max-width: 600px) {
    .hero {
      gap: 12px;
      padding: 4px 2px 0;
    }
    /* 副題が 1 行に収まるよう字間を詰める */
    .lead {
      font-size: 15px;
      letter-spacing: 0.2em;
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
      font-size: clamp(34px, 4.8vw, 58px);
    }
  }
  /* 背の低い横長で幅に余裕があるとき: 文が折り返しすぎないよう、対局の準備の側を少し広くする */
  @media (orientation: landscape) and (max-height: 620px) and (min-width: 760px) {
    .panels {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
    }
  }
  /* 背の低い縦長のスマホ（SE など）: 札と戦績の数字も省く */
  @media (orientation: portrait) and (max-height: 760px) {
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
    .setup {
      --disc: 48px;
      gap: 8px;
      padding-top: 4px;
    }
    .sentence {
      gap: 8px;
    }
    .line {
      font-size: 30px;
    }
  }
  @media (orientation: portrait) and (max-width: 760px) {
    /* 下端のアイコンの列の分を除いた高さに収める */
    .screen {
      height: calc(100dvh - var(--rail-h) - max(12px, env(safe-area-inset-bottom)));
    }
    .foot {
      flex-wrap: wrap;
    }
  }
</style>
