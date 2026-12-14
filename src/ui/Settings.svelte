<script lang="ts">
  import { display, saveDisplay, type AiSpeed, type EffectLevel, type MotionLevel } from './display.svelte';
  import { playWin, unlockAudio } from './sound';

  interface Props {
    onClose: () => void;
  }
  let { onClose }: Props = $props();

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
  $effect(() => {
    // 変更のたびに保存する
    JSON.stringify(display);
    saveDisplay();
  });
</script>

<main class="page settings">
  <header class="page-head">
    <h1>設定</h1>
    <button class="btn btn-primary" onclick={onClose}>完了</button>
  </header>
  <section>
    <fieldset class="page-section">
      <legend>演出のエフェクト<small>立直・和了・役満のときに出る線と粒子</small></legend>
      <div class="seg">
        {#each EFFECTS as o (o.value)}
          <label><input type="radio" bind:group={display.effects} value={o.value} />{o.label}</label>
        {/each}
      </div>
    </fieldset>
    <fieldset class="page-section">
      <legend>牌の動き</legend>
      <div class="seg">
        {#each MOTION as o (o.value)}
          <label><input type="radio" bind:group={display.motion} value={o.value} />{o.label}</label>
        {/each}
      </div>
      <p class="hint">端末の「視差効果を減らす」が有効なときは、動きを短くしエフェクトを出しません。</p>
    </fieldset>
    <fieldset class="page-section">
      <legend>AI の打つ速さ</legend>
      <div class="seg">
        {#each SPEED as o (o.value)}
          <label><input type="radio" bind:group={display.aiSpeed} value={o.value} />{o.label}</label>
        {/each}
      </div>
    </fieldset>
    <fieldset class="page-section">
      <legend>音</legend>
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
          class="btn"
          disabled={!display.sound}
          onclick={() => {
            unlockAudio();
            playWin();
          }}
        >
          試しに鳴らす
        </button>
      </div>
    </fieldset>
    <fieldset class="page-section">
      <legend>補助表示</legend>
      <label class="check">
        <input type="checkbox" bind:checked={display.showWaits} /> 待ち・残り枚数・フリテンを表示
      </label>
    </fieldset>
  </section>
</main>

<style>
  .settings {
    max-width: 560px;
  }
  fieldset {
    min-width: 0;
  }
  legend {
    float: left;
    width: 100%;
    display: grid;
    gap: 2px;
    padding: 0 0 10px;
    font-size: 14px;
    font-weight: 500;
    color: var(--muted);
  }
  legend small {
    font-size: 12px;
    font-weight: 400;
  }
  .seg {
    clear: both;
  }
  .row {
    clear: both;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 20px;
  }
  .check,
  .volume {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: var(--hit);
    cursor: pointer;
  }
  .check {
    clear: both;
  }
  .volume input {
    width: 140px;
  }
  .hint {
    margin: 10px 0 0;
    font-size: 12px;
    color: var(--muted);
  }
</style>
