<script lang="ts">
  import type { RuleConfig } from '../../rules/types';
  import { YAKU_ROWS, YAKUMAN_ROWS } from './yaku-list';

  interface Props {
    rules: RuleConfig;
    onClose: () => void;
  }
  let { rules, onClose }: Props = $props();
</script>

<main class="page help">
  <header class="page-head">
    <h1>役と遊び方</h1>
    <button class="btn btn-primary" onclick={onClose}>閉じる</button>
  </header>

  <section class="page-section">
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

  <section class="page-section">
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

  <section class="page-section">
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

  <section class="page-section">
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

  <section class="page-section">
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
      </a>）。牌の表と絵柄を1枚に合成し、裏面の色を赤から青に変え、ファイルを軽量化して使っています。
    </p>
    <p class="credit">
      フォント: Chakra Petch（The Chakra Petch Project Authors）、IBM Plex Sans・IBM Plex Sans JP・IBM Plex
      Mono（IBM Corp.）。いずれも<a
        href="https://openfontlicense.org/"
        target="_blank"
        rel="noopener noreferrer"
      >
        SIL Open Font License 1.1
      </a>。
    </p>
  </section>
</main>

<style>
  .help {
    max-width: 720px;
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
    border-top: var(--rule-hair) solid var(--rule-2);
    text-align: left;
    vertical-align: top;
  }
  thead th {
    border-top: 0;
    border-bottom: var(--rule-heavy) solid var(--rule);
    font-size: 12px;
    font-weight: 500;
    color: var(--muted);
  }
  tbody th {
    font-weight: 500;
    white-space: nowrap;
  }
  td:not(.note) {
    text-align: center;
    white-space: nowrap;
    font-family: var(--font-figure);
    font-weight: 500;
  }
  .note {
    color: var(--muted);
  }
  .foot {
    margin: 10px 0 0;
    font-size: 13px;
    color: var(--muted);
  }
  .credit {
    margin: 0;
    font-size: 14px;
    line-height: 1.7;
  }
  .credit + .credit {
    margin-top: 8px;
  }
</style>
