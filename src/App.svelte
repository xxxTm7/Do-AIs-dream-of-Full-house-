<script lang="ts">
  import GameScreen from './ui/game/GameScreen.svelte';
  import { GameController, type GameSetup } from './ui/game/controller.svelte';
  import Title from './ui/Title.svelte';
  import { clearSave, hasSave, loadGame } from './storage/save';

  let ctrl = $state<GameController | null>(null);
  let canResume = $state(hasSave());
  let message = $state('');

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

{#if ctrl}
  {#key ctrl}
    <GameScreen {ctrl} onExit={exit} />
  {/key}
{:else}
  {#if message}<p class="message" role="status">{message}</p>{/if}
  <Title {canResume} onStart={start} onResume={resume} />
{/if}

<style>
  .message {
    max-width: 520px;
    margin: 16px auto 0;
    padding: 10px 14px;
    border-radius: 10px;
    background: var(--panel);
    color: var(--danger);
  }
</style>
