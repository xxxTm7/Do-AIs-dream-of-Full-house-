<script lang="ts">
  import {
    display,
    saveDisplay,
    type AiSpeed,
    type EffectLevel,
    type MotionLevel,
    type TableView,
  } from './display.svelte';
  import { chooseTheme } from './theme/theme.svelte';
  import type { ThemeChoice } from './theme/themes';
  import { playWin, unlockAudio } from './sound';

  interface Props {
    onClose: () => void;
  }
  let { onClose }: Props = $props();

  const THEME: { value: ThemeChoice; label: string }[] = [
    { value: 'random', label: 'ランダム' },
    { value: 'haku', label: '白' },
    { value: 'hatsu', label: '發' },
    { value: 'chun', label: '中' },
  ];
  const EFFECTS: { value: EffectLevel; label: string }[] = [
    { value: 'off', label: 'オフ' },
    { value: 'subtle', label: '控えめ' },
    { value: 'standard', label: '標準' },
  ];
  const MOTION: { value: MotionLevel; label: string }[] = [
    { value: 'normal', label: '標準' },
    { value: 'short', label: '短く' },
    { value: 'off', label: 'なし' },
  ];
  const SPEED: { value: AiSpeed; label: string }[] = [
    { value: 'slow', label: 'ゆっくり' },
    { value: 'normal', label: '普通' },
    { value: 'fast', label: '速い' },
  ];
  const TABLE: { value: TableView; label: string }[] = [
    { value: 'tilt', label: '立体' },
    { value: 'flat', label: '平面' },
  ];
  $effect(() => {
    // 変更のたびに保存する
    JSON.stringify(display);
    saveDisplay();
  });
</script>

<main class="ch-page settings">
  <header class="ch-head">
    <h1>setting</h1>
    <button class="ch-close" onclick={onClose}>完了</button>
  </header>
  <section class="ch-section" aria-labelledby="set-theme">
    <h2 id="set-theme">デザイン</h2>
    <div class="seg" role="radiogroup" aria-labelledby="set-theme">
      {#each THEME as o (o.value)}
        <label>
          <input
            type="radio"
            name="theme"
            checked={display.theme === o.value}
            onchange={() => chooseTheme(o.value)}
          />{o.label}
        </label>
      {/each}
    </div>
    <p class="hint">ランダムは開くたびに変わります</p>
  </section>
  <section class="ch-section" aria-labelledby="set-effects">
    <h2 id="set-effects">演出のエフェクト<small>立直・和了・役満</small></h2>
    <div class="seg" role="radiogroup" aria-labelledby="set-effects">
      {#each EFFECTS as o (o.value)}
        <label><input type="radio" bind:group={display.effects} value={o.value} />{o.label}</label>
      {/each}
    </div>
  </section>
  <section class="ch-section" aria-labelledby="set-motion">
    <h2 id="set-motion">牌の動き</h2>
    <div class="seg" role="radiogroup" aria-labelledby="set-motion">
      {#each MOTION as o (o.value)}
        <label><input type="radio" bind:group={display.motion} value={o.value} />{o.label}</label>
      {/each}
    </div>
    <p class="hint">端末の「動きを減らす」設定に従います</p>
  </section>
  <section class="ch-section" aria-labelledby="set-table">
    <h2 id="set-table">卓</h2>
    <div class="seg" role="radiogroup" aria-labelledby="set-table">
      {#each TABLE as o (o.value)}
        <label><input type="radio" bind:group={display.table} value={o.value} />{o.label}</label>
      {/each}
    </div>
  </section>
  <section class="ch-section" aria-labelledby="set-speed">
    <h2 id="set-speed">AI の打つ速さ</h2>
    <div class="seg" role="radiogroup" aria-labelledby="set-speed">
      {#each SPEED as o (o.value)}
        <label><input type="radio" bind:group={display.aiSpeed} value={o.value} />{o.label}</label>
      {/each}
    </div>
  </section>
  <section class="ch-section" aria-labelledby="set-sound">
    <h2 id="set-sound">音</h2>
    <div class="row">
      <label class="check"><input type="checkbox" bind:checked={display.sound} /> 効果音</label>
      <label class="volume">
        音量
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          bind:value={display.volume}
          disabled={!display.sound}
        />
      </label>
      <button
        type="button"
        class="try"
        disabled={!display.sound}
        onclick={() => {
          unlockAudio();
          playWin();
        }}
      >
        試しに鳴らす
      </button>
    </div>
  </section>
  <section class="ch-section" aria-labelledby="set-aid">
    <h2 id="set-aid">補助表示</h2>
    <label class="check">
      <input type="checkbox" bind:checked={display.showWaits} /> 待ち・残り枚数・フリテンを表示
    </label>
  </section>
</main>

<style>
  /* 章の組み方は theme.css の .ch-* */
  .settings {
    max-width: 1040px;
  }
  .seg,
  .row,
  .check {
    align-self: start;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 28px;
  }
  .check,
  .volume {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    min-height: var(--hit);
    font-size: 16px;
    cursor: pointer;
  }
  .volume input {
    width: 160px;
  }
  .try {
    min-height: var(--hit);
    padding: 0 2px;
    border: 0;
    border-bottom: var(--rule-hair) solid currentColor;
    background: none;
    color: var(--ink);
    font-size: 14px;
    cursor: pointer;
  }
  .try:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .try:focus-visible {
    outline: var(--rule-heavy) solid var(--focus);
    outline-offset: 4px;
  }
  .hint {
    margin: 10px 0 0;
    font-size: 12px;
    color: var(--muted);
  }
</style>
