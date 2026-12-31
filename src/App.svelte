<script lang="ts">
  import type { AiLevel } from './ai/types';
  import type { RuleConfig } from './rules/types';
  import { clearSave, hasSave, loadGame } from './storage/save';
  import { pinDisplay } from './storage/display';
  import { loadPrefs, loadRules, pinPrefs, pinRules, storePrefs, storeRules } from './storage/settings';
  import GameLoading from './ui/game/GameLoading.svelte';
  import GameScreen from './ui/game/GameScreen.svelte';
  import { GameController, type GameSetup, type ResumeData } from './ui/game/controller.svelte';
  import RuleEditor from './ui/RuleEditor.svelte';
  import Title from './ui/Title.svelte';
  import Settings from './ui/Settings.svelte';
  import Stats from './ui/Stats.svelte';
  import Help from './ui/help/Help.svelte';
  import NavRail from './ui/NavRail.svelte';
  import { display } from './ui/display.svelte';
  import { unlockAudio } from './ui/sound';
  import ReviewPage from './ui/review/ReviewPage.svelte';
  import { findGame, type FinishedGame } from './storage/games';

  const prefs = loadPrefs();
  let ctrl = $state<GameController | null>(null);
  /** 対局画面に移ったか。Miai の席があるときは、読み込みが終わるまでロード画面を出す */
  let playing = $state(false);
  let screen = $state<'title' | 'rules' | 'settings' | 'stats' | 'help' | 'review'>('title');
  /** 検討している対局（screen が review のとき） */
  let reviewing = $state.raw<FinishedGame | null>(null);
  /** 検討を閉じたときに戻る画面 */
  let reviewFrom = $state<'title' | 'stats'>('title');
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

  function openGame(setup: GameSetup, resume?: ResumeData) {
    ctrl?.dispose();
    ctrl = new GameController(setup, resume);
    playing = ctrl.ready;
  }

  function start(setup: GameSetup) {
    // 一度も変えていない設定もここで残す。後の更新で初期値を変えても、遊んでいる人の設定は変わらない
    pinRules(rules);
    pinPrefs({ players: rules.players, levels });
    pinDisplay(display);
    message = '';
    openGame(setup);
  }

  function resume() {
    const loaded = loadGame();
    if (!loaded) {
      clearSave();
      canResume = false;
      message = '途中の対局を読み込めず、削除しました';
      return;
    }
    const { saved, state, notes } = loaded;
    openGame(
      { rules: saved.paifu.rules, seed: saved.paifu.seed, humanSeat: saved.humanSeat, levels: saved.levels },
      { state, actions: saved.paifu.actions, notes },
    );
  }

  function exit() {
    ctrl?.dispose();
    ctrl = null;
    canResume = hasSave();
  }

  function openReview(id: string, from: 'title' | 'stats') {
    const g = findGame(id);
    exit();
    if (!g) {
      message = '牌譜が見つかりません';
      screen = 'title';
      return;
    }
    reviewing = g;
    reviewFrom = from;
    screen = 'review';
  }

  function closeReview() {
    reviewing = null;
    screen = reviewFrom;
  }
</script>

<!-- 効果音は最初の操作の後でないと鳴らせない -->
<svelte:window onpointerdown={unlockAudio} onkeydown={unlockAudio} />

{#if ctrl}
  {#key ctrl}
    <!-- 立体の卓は描く準備に時間がかかるので、ロード画面の下で描き終えてから見せる -->
    {#if playing || ctrl.ready}
      <GameScreen {ctrl} covered={!playing} onExit={exit} onReview={(id) => openReview(id, 'title')} />
    {/if}
    {#if !playing}
      <GameLoading
        {ctrl}
        onDone={() => (playing = true)}
        onRetry={() => ctrl && openGame(ctrl.setup, ctrl.resume)}
        onExit={exit}
      />
    {/if}
  {/key}
{:else}
  <!-- 対局画面以外: 左（縦長の狭い画面では下）のアイコンの列でページを行き来する -->
  <NavRail
    current={screen === 'rules' ? null : screen === 'review' ? 'stats' : screen}
    onNavigate={(p) => {
      reviewing = null;
      screen = p;
    }}
  />
  <div class="shell">
    {#if screen === 'rules'}
      <RuleEditor {rules} onChange={setRules} onClose={() => (screen = 'title')} />
    {:else if screen === 'settings'}
      <Settings onClose={() => (screen = 'title')} />
    {:else if screen === 'stats'}
      <Stats onClose={() => (screen = 'title')} onReview={(id) => openReview(id, 'stats')} />
    {:else if screen === 'review' && reviewing}
      {#key reviewing.id}
        <ReviewPage game={reviewing} onClose={closeReview} />
      {/key}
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
  </div>
{/if}

<style>
  /* アイコンの列の分だけ中身をずらす（縦長の狭い画面では下に余白を取る） */
  .shell {
    min-height: 100%;
    padding-left: calc(var(--rail-w) + env(safe-area-inset-left));
  }
  @media (orientation: portrait) and (max-width: 760px) {
    .shell {
      padding-left: 0;
      padding-bottom: calc(var(--rail-h) + env(safe-area-inset-bottom));
    }
  }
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
