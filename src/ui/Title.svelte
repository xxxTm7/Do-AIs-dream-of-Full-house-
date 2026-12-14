<script lang="ts">
  import { AI_LEVEL_NAMES, AI_LEVELS, type AiLevel } from '../ai/types';
  import { randomSeed } from '../engine/rng';
  import type { Seat } from '../engine/state';
  import type { RuleConfig } from '../rules/types';
  import type { GameSetup } from './game/controller.svelte';
  import DotWave from './title/DotWave.svelte';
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
</script>

<main class="title liquid">
  <DotWave />
  <div class="intro">
    <TitleStage />
    <p class="lead">AI と打つ麻雀。ブラウザの中だけで動きます。</p>
  </div>

  <div class="side glass">
    {#if canResume}
      <button class="btn btn-primary wide" onclick={onResume}>続きから打つ</button>
    {/if}

    <form
      class="setup"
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
      <fieldset>
        <legend>AI の強さ</legend>
        {#each opponents as o (o.name)}
          <label class="level">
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
      </fieldset>
      <button type="button" class="btn wide rules" onclick={onEditRules}>
        ルールを見る・変える
        <small>
          配給 {rules.startingPoints.toLocaleString('ja-JP')}点・赤{rules.redFives.m +
            rules.redFives.p +
            rules.redFives.s}枚・{rules.kuitan ? '喰いタンあり' : '喰いタンなし'}{rules.timeLimit
            ? '・持ち時間あり'
            : ''}
        </small>
      </button>
      <button class="btn wide" class:btn-primary={!canResume} type="submit">
        {canResume ? '新しく始める（途中の対局は消えます）' : '対局を始める'}
      </button>
    </form>

    <nav class="more" aria-label="その他">
      <button onclick={() => onOpen('help')}>役と遊び方</button>
      <button onclick={() => onOpen('stats')}>戦績</button>
      <button onclick={() => onOpen('settings')}>設定</button>
    </nav>
  </div>
</main>

<style>
  .title {
    max-width: 520px;
    margin: 0 auto;
    padding: max(32px, env(safe-area-inset-top)) 20px 40px;
  }
  /* 背景の点の波より手前に出す */
  .intro,
  .side {
    position: relative;
  }
  .lead {
    margin: 14px 0 0;
    color: var(--ink-2);
    /* 和文を文節で折り返す（対応していないブラウザでは通常の折り返し） */
    word-break: auto-phrase;
  }
  .side {
    display: grid;
    gap: 12px;
    margin-top: 28px;
    padding: var(--lg-pad);
    animation: materialize 700ms var(--ease-out) 120ms backwards;
  }
  .setup {
    display: grid;
    gap: 12px;
  }
  fieldset {
    margin: 0;
    padding: 10px 14px 14px;
    border: 0;
    /* 窓の角と中心をそろえた丸み */
    border-radius: var(--lg-inner);
    background: var(--lg-well);
    box-shadow: inset 0 0 0 1px var(--lg-line);
    min-width: 0;
  }
  legend {
    /* 枠線の上に載せず、区画の左上に置く */
    float: left;
    width: 100%;
    padding: 0 0 8px;
    font-size: 13px;
    font-weight: 500;
    color: var(--muted);
  }
  .seg {
    clear: both;
  }
  .level {
    clear: both;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 48px;
    cursor: pointer;
  }
  .level + .level {
    border-top: var(--rule-hair) solid var(--lg-line);
  }
  .level select {
    min-width: 8.5em;
  }
  .wide {
    width: 100%;
    min-height: 52px;
    font-size: 16px;
  }
  .rules {
    display: grid;
    gap: 2px;
    padding: 8px 12px;
    font-size: 15px;
  }
  .rules small {
    color: var(--muted);
    font-size: 12px;
    font-weight: 400;
  }
  .more {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 20px;
  }
  .more button {
    min-height: var(--hit);
    padding: 0 4px;
    border: 0;
    background: none;
    color: var(--ink-2);
    font-size: 14px;
    text-decoration: underline var(--rule-hair) var(--rule-2);
    text-underline-offset: 4px;
    cursor: pointer;
    transition: text-decoration-color var(--dur-short) var(--ease-out);
  }
  @media (hover: hover) {
    .more button:hover {
      text-decoration-color: transparent;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .side {
      animation: none;
    }
  }

  /* 広い画面: 左に牌と題名、右に設定 */
  @media (min-width: 761px) {
    .title {
      max-width: 1040px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 440px);
      column-gap: clamp(40px, 5vw, 64px);
      align-items: start;
      padding-top: max(min(64px, 8vh), env(safe-area-inset-top));
    }
    .lead {
      font-size: 17px;
    }
    .side {
      margin-top: 0;
    }
  }
</style>
