<script lang="ts">
  import { AI_LEVEL_NAMES, AI_LEVELS, type AiLevel } from '../ai/types';
  import { randomSeed } from '../engine/rng';
  import type { Seat } from '../engine/state';
  import { STANDARD_3P, STANDARD_4P } from '../rules/presets';
  import type { RuleConfig } from '../rules/types';
  import type { GameSetup } from './game/controller.svelte';

  interface Props {
    canResume: boolean;
    onStart: (setup: GameSetup) => void;
    onResume: () => void;
  }
  let { canResume, onStart, onResume }: Props = $props();

  let players = $state<3 | 4>(4);
  let length = $state<'tonpuu' | 'hanchan'>('tonpuu');
  /** 自分から見た下家・対面・上家の難易度 */
  let levels = $state<AiLevel[]>(['beginner', 'beginner', 'beginner']);
  const opponents = $derived(players === 4 ? ['下家', '対面', '上家'] : ['下家', '上家']);

  function start() {
    const seed = randomSeed();
    const rules: RuleConfig = { ...structuredClone(players === 4 ? STANDARD_4P : STANDARD_3P), length };
    // 座順（起家）はランダム
    const pick = new Uint32Array(1);
    crypto.getRandomValues(pick);
    const humanSeat = (pick[0]! % players) as Seat;
    const seatLevels: (AiLevel | null)[] = Array.from({ length: players }, () => null);
    const opp = players === 4 ? levels : [levels[0]!, levels[2]!];
    for (let i = 1; i < players; i++) seatLevels[(humanSeat + i) % players] = opp[i - 1]!;
    onStart({ rules, seed, humanSeat, levels: seatLevels });
  }
</script>

<main class="title">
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
      <label><input type="radio" bind:group={players} value={4} /> 四人麻雀</label>
      <label><input type="radio" bind:group={players} value={3} /> 三人麻雀</label>
    </fieldset>
    <fieldset>
      <legend>長さ</legend>
      <label><input type="radio" bind:group={length} value="tonpuu" /> 東風戦</label>
      <label><input type="radio" bind:group={length} value="hanchan" /> 半荘戦</label>
    </fieldset>
    <fieldset>
      <legend>AI の強さ</legend>
      {#each opponents as name, i (name)}
        {@const idx = players === 4 ? i : i === 0 ? 0 : 2}
        <label class="level">
          <span>{name}</span>
          <select bind:value={levels[idx]}>
            {#each AI_LEVELS as l (l)}<option value={l}>{AI_LEVEL_NAMES[l]}</option>{/each}
          </select>
        </label>
      {/each}
    </fieldset>
    <button class={canResume ? 'secondary' : 'primary'} type="submit">
      {canResume ? '新しく始める（途中の対局は消えます）' : '対局を始める'}
    </button>
  </form>
</main>

<style>
  .title {
    max-width: 520px;
    margin: 0 auto;
    padding: max(32px, env(safe-area-inset-top)) 20px 40px;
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
    border: 1px solid rgb(255 255 255 / 0.2);
    background: none;
    font-weight: 400;
    font-size: 15px;
  }
</style>
