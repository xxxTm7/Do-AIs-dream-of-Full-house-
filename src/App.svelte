<script lang="ts">
  import type { AiLevel } from './ai/types';
  import type { RuleConfig } from './rules/types';
  import { clearSave, hasSave, loadGame } from './storage/save';
  import { loadPrefs, loadRules, storePrefs, storeRules } from './storage/settings';
  import GameScreen from './ui/game/GameScreen.svelte';
  import { GameController, type GameSetup } from './ui/game/controller.svelte';
  import RuleEditor from './ui/RuleEditor.svelte';
  import Title from './ui/Title.svelte';
  import Settings from './ui/Settings.svelte';
  import Stats from './ui/Stats.svelte';
  import Help from './ui/help/Help.svelte';
  import { unlockAudio } from './ui/sound';

  const prefs = loadPrefs();
  let ctrl = $state<GameController | null>(null);
  let screen = $state<'title' | 'rules' | 'settings' | 'stats' | 'help'>('title');
  let canResume = $state(hasSave());
  let message = $state('');
  // 丸ごと差し替えるだけなので raw（Proxy にしない。structuredClone できるように）
  let rules = $state.raw<RuleConfig>(loadRules(prefs.players));
  let levels = $state.raw<AiLevel[]>(prefs.levels);

  function setRules(r: RuleConfig) {
    rules = r;
    storeRules(r);
  }
  function setPlayers(p: 3 | 4) {
    rules = loadRules(p);
    storePrefs({ players: p, levels });
  }
  function setLevels(l: AiLevel[]) {
    levels = l;
    storePrefs({ players: rules.players, levels: l });
  }

  function start(setup: GameSetup) {
    clearSave();
    message = '';
    ctrl = new GameController(setup);
  }

  function resume() {
    const loaded = loadGame();
    if (!loaded) {
      clearSave();
      canResume = false;
      message = '保存されていた対局を読み込めなかったため、削除しました。';
      return;
    }
    const { saved, state, notes } = loaded;
    ctrl = new GameController(
      { rules: saved.paifu.rules, seed: saved.paifu.seed, humanSeat: saved.humanSeat, levels: saved.levels },
      { state, actions: saved.paifu.actions, notes },
    );
  }

  function exit() {
    ctrl = null;
    canResume = hasSave();
  }
</script>

<!-- 効果音は最初の操作の後でないと鳴らせない -->
<svelte:window onpointerdown={unlockAudio} onkeydown={unlockAudio} />

{#if ctrl}
  {#key ctrl}
    <GameScreen {ctrl} onExit={exit} />
  {/key}
{:else if screen === 'rules'}
  <RuleEditor {rules} onChange={setRules} onClose={() => (screen = 'title')} />
{:else if screen === 'settings'}
  <Settings onClose={() => (screen = 'title')} />
{:else if screen === 'stats'}
  <Stats onClose={() => (screen = 'title')} />
{:else if screen === 'help'}
  <Help {rules} onClose={() => (screen = 'title')} />
{:else}
  {#if message}<p class="message" role="status">{message}</p>{/if}
  <Title
    {canResume}
    {rules}
    {levels}
    onPlayers={setPlayers}
    onRules={setRules}
    onLevels={setLevels}
    onEditRules={() => (screen = 'rules')}
    onOpen={(s) => (screen = s)}
    onStart={start}
    onResume={resume}
  />
{/if}

<style>
  /* お知らせ: 左に太い線 */
  .message {
    max-width: 520px;
    margin: 16px auto 0;
    padding: 10px 14px;
    border-left: var(--rule-heavy) solid var(--ink);
    background: var(--paper-2);
    color: var(--ink);
  }
</style>
