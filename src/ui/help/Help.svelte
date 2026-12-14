<script lang="ts">
  import type { RuleConfig } from '../../rules/types';
  import { YAKU_ROWS, YAKUMAN_ROWS } from './yaku-list';

  interface Props {
    rules: RuleConfig;
    onClose: () => void;
  }
  let { rules, onClose }: Props = $props();
</script>

<main class="help">
  <header>
    <h1>役と遊び方</h1>
    <button class="close" onclick={onClose}>閉じる</button>
  </header>

  <section>
    <h2>操作</h2>
    <ul class="howto">
      <li>
        マウスでは牌をクリックすると切ります。スマホでは1回目のタップで牌を選び、もう一度タップすると切ります。
      </li>
      <li>
        ポン・ロンなどができるときは、手牌の上にボタンが出ます。立直は「立直」を押してから切る牌を選びます。
      </li>
      <li>手牌の上に待ちと残り枚数が出ます。切る牌を選ぶと、切った後の待ちが出ます（設定で消せます）。</li>
      <li>
        対局は1手ごとにこの端末に保存されます。途中で閉じても、タイトルの「続きから打つ」で再開できます。
      </li>
    </ul>
  </section>

  <section>
    <h2>いまのルールの要点</h2>
    <ul class="howto">
      <li>
        {rules.players}人・{rules.length === 'tonpuu' ? '東風戦' : '半荘戦'}、配給原点 {rules.startingPoints.toLocaleString(
          'ja-JP',
        )}点
      </li>
      <li>
        赤ドラ {rules.redFives.m + rules.redFives.p + rules.redFives.s}枚、喰いタン{rules.kuitan
          ? 'あり'
          : 'なし'}、 後付け{rules.atozuke ? 'あり' : 'なし'}、{rules.minHan}翻縛り
      </li>
      {#if rules.sanma}
        <li>
          三人麻雀: 萬子は1と9だけ。{rules.sanma.kita
            ? '北は抜いてドラにできます（抜くと補充牌をツモ）。'
            : ''}チーはできません。
        </li>
      {/if}
    </ul>
  </section>

  <section>
    <h2>役</h2>
    <table>
      <thead><tr><th>役</th><th>門前</th><th>副露</th><th>条件</th></tr></thead>
      <tbody>
        {#each YAKU_ROWS as r (r.name)}
          <tr>
            <th scope="row">{r.name}</th>
            <td>{r.closed}</td>
            <td>{r.open === 0 ? '—' : r.open}</td>
            <td class="note">{r.note}</td>
          </tr>
        {/each}
      </tbody>
    </table>
    <p class="foot">
      ドラ・赤ドラ・裏ドラ{rules.sanma?.kita
        ? '・抜きドラ'
        : ''}は役ではなく、1枚につき1翻を加えます（役がないと和了できません）。
    </p>
  </section>

  <section>
    <h2>役満</h2>
    <table>
      <tbody>
        {#each YAKUMAN_ROWS as r (r.name)}
          <tr>
            <th scope="row">{r.name}</th>
            <td>{r.double && rules.doubleYakumanHands ? 'ダブル' : '役満'}</td>
            <td class="note">{r.note}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>

  <section>
    <h2>クレジット</h2>
    <p class="credit">
      牌の画像: FluffyStuff「<a
        href="https://github.com/FluffyStuff/riichi-mahjong-tiles"
        target="_blank"
        rel="noopener noreferrer"
      >
        riichi-mahjong-tiles
      </a>」（<a
        href="https://creativecommons.org/licenses/by/4.0/deed.ja"
        target="_blank"
        rel="noopener noreferrer"
      >
        CC BY 4.0
      </a>）。牌の表と絵柄を1枚に合成し、ファイルを軽量化して使っています。
    </p>
  </section>
</main>

<style>
  .help {
    max-width: 720px;
    margin: 0 auto;
    padding: max(16px, env(safe-area-inset-top)) 16px 48px;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 0;
    background: var(--table-deep);
  }
  h1 {
    margin: 0;
    font-size: 20px;
  }
  h2 {
    margin: 0 0 8px;
    font-size: 15px;
    font-weight: 400;
    color: var(--text-dim);
  }
  section {
    margin-top: 18px;
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--table);
    box-shadow: inset 0 0 0 1px var(--table-line);
  }
  .howto {
    margin: 0;
    padding-left: 18px;
    line-height: 1.7;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
  }
  th,
  td {
    padding: 7px 4px;
    border-top: 1px solid var(--table-line);
    text-align: left;
    vertical-align: top;
  }
  thead th {
    border-top: 0;
    font-size: 12px;
    font-weight: 400;
    color: var(--text-dim);
  }
  tbody th {
    font-weight: 700;
    white-space: nowrap;
  }
  td:not(.note) {
    text-align: center;
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }
  .note {
    color: var(--text-dim);
  }
  .foot {
    margin: 10px 0 0;
    font-size: 13px;
    color: var(--text-dim);
  }
  .credit {
    margin: 0;
    font-size: 14px;
    line-height: 1.7;
  }
  .credit a {
    color: var(--accent);
  }
  .close {
    min-height: 44px;
    padding: 0 14px;
    border-radius: 10px;
    border: 0;
    background: var(--accent);
    color: var(--table-deep);
    font-weight: 700;
    cursor: pointer;
  }
</style>
