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

<main class="settings">
  <header>
    <h1>設定</h1>
    <button class="close" onclick={onClose}>完了</button>
  </header>
  <section>
    <fieldset>
      <legend>光・粒子のエフェクト<small>立直・和了・役満のときだけ出ます</small></legend>
      {#each EFFECTS as o (o.value)}
        <label><input type="radio" bind:group={display.effects} value={o.value} /> {o.label}</label>
      {/each}
    </fieldset>
    <fieldset>
      <legend>牌の動き</legend>
      {#each MOTION as o (o.value)}
        <label><input type="radio" bind:group={display.motion} value={o.value} /> {o.label}</label>
      {/each}
    </fieldset>
    <p class="hint">端末の「視差効果を減らす」が有効なときは、動きを短くしエフェクトを出しません。</p>
    <fieldset>
      <legend>AI の打つ速さ</legend>
      {#each SPEED as o (o.value)}
        <label><input type="radio" bind:group={display.aiSpeed} value={o.value} /> {o.label}</label>
      {/each}
    </fieldset>
    <fieldset>
      <legend>音</legend>
      <label><input type="checkbox" bind:checked={display.sound} /> 効果音</label>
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
        class="test"
        disabled={!display.sound}
        onclick={() => {
          unlockAudio();
          playWin();
        }}
      >
        試しに鳴らす
      </button>
    </fieldset>
    <fieldset>
      <legend>補助表示</legend>
      <label><input type="checkbox" bind:checked={display.showWaits} /> 待ち・残り枚数・フリテンを表示</label>
    </fieldset>
  </section>
</main>

<style>
  .settings {
    max-width: 560px;
    margin: 0 auto;
    padding: max(16px, env(safe-area-inset-top)) 16px 48px;
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 0;
  }
  h1 {
    margin: 0;
    font-size: 20px;
  }
  section {
    display: grid;
    gap: 14px;
  }
  fieldset {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 18px;
    margin: 0;
    padding: 12px 14px;
    border: 1px solid var(--table-line);
    border-radius: 12px;
    background: var(--table);
  }
  legend {
    display: grid;
    padding: 0 6px;
    font-size: 14px;
    color: var(--text-dim);
  }
  legend small {
    font-size: 12px;
  }
  label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    cursor: pointer;
  }
  input[type='radio'],
  input[type='checkbox'] {
    width: 20px;
    height: 20px;
    accent-color: var(--accent);
  }
  .volume input {
    width: 140px;
    accent-color: var(--accent);
  }
  .hint {
    margin: -6px 4px 0;
    font-size: 12px;
    color: var(--text-dim);
  }
  .test,
  .close {
    min-height: 44px;
    padding: 0 14px;
    border-radius: 10px;
    cursor: pointer;
  }
  .test {
    border: 1px solid rgb(255 255 255 / 0.2);
    background: var(--table-deep);
  }
  .close {
    border: 0;
    background: var(--accent);
    color: var(--table-deep);
    font-weight: 700;
  }
</style>
