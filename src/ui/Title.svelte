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

  // 対局のガラスの面の光の点もポインタを追う
  let panelEl: HTMLElement | undefined = $state();
  $effect(() => {
    const el = panelEl;
    if (!el) return;
    el.addEventListener('pointermove', moveLight);
    return () => el.removeEventListener('pointermove', moveLight);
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

<div class="screen" class:scroll={!fits} bind:this={screenEl}>
  <GlyphBackdrop image={tablePhoto} />

  <div class="fit" bind:this={fitEl}>
    <main class="panels">
      <section class="hero" class:still>
        <h1>Do AIs <span class="dim">dream</span> of<br />Full house?</h1>
        <p class="lead">A.I.は役満の夢を見るのか</p>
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

      <section class="panel setup" aria-labelledby="setup-title" bind:this={panelEl}>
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
          <div class="group" role="radiogroup" aria-labelledby="g-players">
            <span class="legend" id="g-players">人数</span>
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
          </div>
          <div class="group" role="radiogroup" aria-labelledby="g-length">
            <span class="legend" id="g-length">長さ</span>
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
          </div>
          <div class="group ai" role="group" aria-labelledby="g-ai">
            <span class="legend" id="g-ai">AI の強さ</span>
            <div class="rows">
              {#each opponents as o (o.name)}
                <label class="row" class:vacant={o.vacant}>
                  <span>{o.name}</span>
                  {#if o.vacant}
                    <select class="field-input" disabled><option>空席</option></select>
                  {:else}
                    <select
                      class="field-input"
                      value={levels[o.idx]}
                      onchange={(e) => setLevel(o.idx, e.currentTarget.value as AiLevel)}
                    >
                      {#each AI_LEVELS as l (l)}<option value={l}>{AI_LEVEL_NAMES[l]}</option>{/each}
                    </select>
                  {/if}
                </label>
              {/each}
            </div>
          </div>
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
            <HoldButton label="新しく始める" hint="長押しで開始。途中の対局は消えます" onConfirm={start} />
          {:else}
            <button class="btn btn-primary wide" type="submit">対局を始める</button>
          {/if}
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
  h1 {
    margin: 0;
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: clamp(34px, 4.3vw, 62px);
    line-height: 1.02;
    letter-spacing: var(--tracking-display);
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
   * 右: 対局の準備。iOS 26 の Liquid Glass を参考にした透明なガラスの面
   * - 地はごく薄い紺。後ろの写真をぼかし、彩度を上げて透かす（文字の読みやすさのため暗さは少し残す）
   * - 縁の反射: 左上と右下が明るい細い線（::after）。上辺の内側に明るい線
   * - 屈折の代わりに、縁の内側を少し明るくして厚みのあるガラスに見せる。光の点はポインタを追う
   * 本当の屈折（背景のゆがみ）は Safari・Firefox で作れないので入れていない
   */
  .panel {
    --lx: 78%;
    --ly: 0%;
    position: relative;
    isolation: isolate;
    display: grid;
    gap: 14px;
    padding: 22px;
    border-radius: 30px;
    background:
      radial-gradient(440px 280px at var(--lx) var(--ly), oklch(100% 0 0 / 0.1), transparent 70%),
      linear-gradient(
        160deg,
        oklch(100% 0 0 / 0.13),
        oklch(100% 0 0 / 0.03) 34%,
        oklch(100% 0 0 / 0.01) 66%,
        oklch(100% 0 0 / 0.07)
      ),
      oklch(17% 0.06 262 / 0.3);
    box-shadow:
      inset 0 1px 0 oklch(100% 0 0 / 0.42),
      inset 0 -1px 0 oklch(100% 0 0 / 0.1),
      inset 14px 14px 28px -20px oklch(100% 0 0 / 0.3),
      inset -14px -14px 28px -20px oklch(100% 0 0 / 0.16),
      0 30px 60px -28px oklch(4% 0.04 262 / 0.7),
      0 2px 12px -4px oklch(4% 0.04 262 / 0.35);
    -webkit-backdrop-filter: blur(22px) saturate(1.8) brightness(1.06);
    backdrop-filter: blur(22px) saturate(1.8) brightness(1.06);
  }
  /* 縁の反射。線だけを残すため、内側をマスクで抜く */
  .panel::after {
    position: absolute;
    inset: 0;
    z-index: -1;
    padding: 1px;
    border-radius: inherit;
    background: linear-gradient(
      135deg,
      oklch(100% 0 0 / 0.75),
      oklch(100% 0 0 / 0.16) 24%,
      oklch(100% 0 0 / 0.05) 50%,
      oklch(100% 0 0 / 0.16) 76%,
      oklch(100% 0 0 / 0.5)
    );
    -webkit-mask-image: linear-gradient(#000 0 0), linear-gradient(#000 0 0);
    -webkit-mask-clip: content-box, border-box;
    -webkit-mask-composite: xor;
    mask-image: linear-gradient(#000 0 0), linear-gradient(#000 0 0);
    mask-clip: content-box, border-box;
    mask-composite: exclude;
    pointer-events: none;
    content: '';
  }
  /* ぼかしに対応していないブラウザと、透明度を下げる設定では、ほぼ不透明にして文字を読めるようにする */
  @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
    .panel {
      background-color: color-mix(in oklch, var(--paper-2) 94%, transparent);
    }
  }
  @media (prefers-reduced-transparency: reduce) {
    .panel {
      background-color: var(--paper-2);
    }
  }
  /* ガラスの中の部品: 線ではなく淡い塗りと上辺の光で区切る */
  /* 明るいガラスの上でも項目名が読めるよう、灰色を少し明るくする */
  .panel .legend,
  .panel .rules small {
    color: color-mix(in oklch, var(--muted), var(--ink-2) 50%);
  }
  .panel .chip {
    background: oklch(100% 0 0 / 0.1);
    box-shadow:
      inset 0 1px 0 oklch(100% 0 0 / 0.3),
      inset 0 0 0 1px oklch(100% 0 0 / 0.08);
  }
  .panel .seg {
    background: oklch(8% 0.05 262 / 0.28);
    box-shadow:
      inset 0 1px 2px oklch(0% 0 0 / 0.3),
      inset 0 0 0 1px oklch(100% 0 0 / 0.1);
  }
  .panel .seg::before {
    background: linear-gradient(180deg, oklch(100% 0 0), oklch(92% 0.02 245));
    box-shadow:
      inset 0 1px 0 oklch(100% 0 0),
      inset 0 -1px 0 oklch(78% 0.04 245 / 0.6),
      0 6px 16px -6px oklch(4% 0.04 262 / 0.7);
  }
  .panel .row {
    background: oklch(100% 0 0 / 0.06);
    box-shadow:
      inset 0 1px 0 oklch(100% 0 0 / 0.16),
      inset 0 0 0 1px oklch(100% 0 0 / 0.07);
  }
  .panel .field-input {
    border-color: transparent;
    background: oklch(100% 0 0 / 0.1);
    box-shadow:
      inset 0 1px 0 oklch(100% 0 0 / 0.26),
      inset 0 0 0 1px oklch(100% 0 0 / 0.08);
  }
  /* 開いた一覧は不透明な地にする（透明だと OS の一覧の地と文字が重なる） */
  .panel .field-input option {
    background: var(--paper-2);
  }
  .panel .btn-primary {
    background: linear-gradient(180deg, oklch(100% 0 0), oklch(91% 0.025 245));
    box-shadow:
      inset 0 1px 0 oklch(100% 0 0),
      inset 0 -1px 0 oklch(78% 0.04 245 / 0.6),
      0 12px 28px -12px oklch(4% 0.04 262 / 0.8);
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
  /*
   * 項目のまとまり。fieldset と legend は Safari で grid の並べ方が他のブラウザと違い、
   * 縦長のスマホで選択肢が狭い列に入って文字が縦に折り返されたので、div と role で組む
   */
  .group {
    display: grid;
    gap: 8px;
    min-width: 0;
  }
  .legend {
    font-size: 13px;
    color: var(--muted);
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
  /* 三麻の対面: 形は残して薄くする */
  .row.vacant {
    opacity: 0.4;
    cursor: default;
  }
  .rules {
    padding-right: 14px;
    transition:
      background-color var(--dur-short) var(--ease-out),
      scale 0.25s var(--spring);
  }
  @media (hover: hover) {
    .panel .rules:hover {
      background: oklch(100% 0 0 / 0.11);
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
    /* 項目名を左、選択肢を右に並べる */
    .group:not(.ai) {
      grid-template-columns: 4.2em minmax(0, 1fr);
      align-items: center;
      gap: 0;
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
