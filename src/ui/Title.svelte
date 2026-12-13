<script lang="ts">
  import { AI_LEVEL_NAMES, AI_LEVELS, type AiLevel } from '../ai/types';
  import { randomSeed } from '../engine/rng';
  import type { Seat } from '../engine/state';
  import type { RuleConfig } from '../rules/types';
  import type { GameSetup } from './game/controller.svelte';
  import { tileId, type TileKind } from '../engine/tile';
  import Tile from './table/Tile.svelte';

  // フルハウス（同じ牌3枚と2枚）。七筒の刻子と中の対子
  const HERO = [
    tileId(15 as TileKind, 1),
    tileId(15 as TileKind, 2),
    tileId(15 as TileKind, 3),
    tileId(33 as TileKind, 1),
    tileId(33 as TileKind, 2),
  ];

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

<main class="title">
  <div class="hero" aria-hidden="true">
    {#each HERO as t, i (t)}<span class="h{i}"><Tile tile={t} /></span>{/each}
  </div>
  <h1>Do AIs dream of<br />Full house?</h1>
  <p class="lead">AI と打つ麻雀。ブラウザの中だけで動きます。</p>

  {#if canResume}
    <button class="primary" onclick={onResume}>続きから打つ</button>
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
      <label>
        <input type="radio" name="players" checked={players === 4} onchange={() => onPlayers(4)} /> 四人麻雀
      </label>
      <label>
        <input type="radio" name="players" checked={players === 3} onchange={() => onPlayers(3)} /> 三人麻雀
      </label>
    </fieldset>
    <fieldset>
      <legend>長さ</legend>
      <label>
        <input
          type="radio"
          name="length"
          checked={rules.length === 'tonpuu'}
          onchange={() => onRules({ ...rules, length: 'tonpuu' })}
        /> 東風戦
      </label>
      <label>
        <input
          type="radio"
          name="length"
          checked={rules.length === 'hanchan'}
          onchange={() => onRules({ ...rules, length: 'hanchan' })}
        /> 半荘戦
      </label>
    </fieldset>
    <fieldset>
      <legend>AI の強さ</legend>
      {#each opponents as o (o.name)}
        <label class="level">
          <span>{o.name}</span>
          <select value={levels[o.idx]} onchange={(e) => setLevel(o.idx, e.currentTarget.value as AiLevel)}>
            {#each AI_LEVELS as l (l)}<option value={l}>{AI_LEVEL_NAMES[l]}</option>{/each}
          </select>
        </label>
      {/each}
    </fieldset>
    <button type="button" class="secondary" onclick={onEditRules}>
      ルールを見る・変える
      <small>
        配給 {rules.startingPoints.toLocaleString('ja-JP')}点・赤{rules.redFives.m +
          rules.redFives.p +
          rules.redFives.s}枚・{rules.kuitan ? '喰いタンあり' : '喰いタンなし'}{rules.timeLimit
          ? '・持ち時間あり'
          : ''}
      </small>
    </button>
    <button class={canResume ? 'secondary strong' : 'primary'} type="submit">
      {canResume ? '新しく始める（途中の対局は消えます）' : '対局を始める'}
    </button>
  </form>

  <nav class="more" aria-label="その他">
    <button onclick={() => onOpen('help')}>役と遊び方</button>
    <button onclick={() => onOpen('stats')}>戦績</button>
    <button onclick={() => onOpen('settings')}>設定</button>
  </nav>
</main>

<style>
  .title {
    max-width: 520px;
    margin: 0 auto;
    padding: max(32px, env(safe-area-inset-top)) 20px 40px;
  }
  .hero {
    --tile-w: clamp(40px, 11vw, 54px);
    display: flex;
    align-items: flex-end;
    gap: 2px;
    margin-bottom: 22px;
  }
  .hero .h3 {
    margin-left: calc(var(--tile-w) * 0.28);
  }
  .hero .h3,
  .hero .h4 {
    transform: translateY(-6px);
  }
  h1 {
    margin: 0 0 8px;
    font-family: var(--font-tile);
    font-size: clamp(30px, 8vw, 44px);
    line-height: 1.15;
    letter-spacing: 0.01em;
  }
  .lead {
    margin: 0 0 28px;
    color: var(--text-dim);
  }
  .setup {
    display: grid;
    gap: 16px;
    margin-top: 24px;
  }
  fieldset {
    display: flex;
    flex-wrap: wrap;
    gap: 8px 20px;
    margin: 0;
    padding: 12px 14px 14px;
    border: 1px solid var(--table-line);
    border-radius: 12px;
    background: var(--table);
  }
  legend {
    padding: 0 6px;
    font-size: 14px;
    color: var(--text-dim);
  }
  label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    cursor: pointer;
  }
  .level {
    width: 100%;
    justify-content: space-between;
  }
  select {
    min-height: 40px;
    min-width: 8em;
    padding: 0 8px;
    border-radius: 8px;
    border: 1px solid rgb(255 255 255 / 0.2);
    background: var(--table-deep);
    color: var(--text);
    font: inherit;
  }
  input[type='radio'] {
    width: 20px;
    height: 20px;
    accent-color: var(--accent);
  }
  .primary,
  .secondary {
    min-height: 52px;
    border-radius: 12px;
    font-size: 17px;
    font-weight: 700;
    cursor: pointer;
    width: 100%;
  }
  .primary {
    border: 0;
    background: var(--accent);
    color: var(--table-deep);
  }
  .secondary {
    display: grid;
    gap: 2px;
    padding: 8px 12px;
    border: 1px solid rgb(255 255 255 / 0.2);
    background: none;
    font-weight: 400;
    font-size: 15px;
  }
  .more {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-top: 20px;
  }
  .more button {
    min-height: 44px;
    border-radius: 10px;
    border: 1px solid var(--table-line);
    background: none;
    color: var(--text-dim);
    font-size: 14px;
    cursor: pointer;
  }
  .secondary small {
    color: var(--text-dim);
    font-size: 12px;
  }
</style>
