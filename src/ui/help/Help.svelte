<script lang="ts">
  import type { RuleConfig } from '../../rules/types';
  import { YAKU_ROWS, YAKUMAN_ROWS } from './yaku-list';

  interface Props {
    rules: RuleConfig;
    onClose: () => void;
  }
  let { rules, onClose }: Props = $props();
</script>

<main class="ch-page help">
  <header class="ch-head">
    <h1>rule</h1>
    <button class="ch-close" onclick={onClose}>閉じる</button>
  </header>

  <section class="ch-section">
    <h2>操作</h2>
    <ul class="howto">
      <li>
        マウスでは牌をクリックすると切ります。スマホでは1回目のタップで牌を選び、もう一度タップすると切ります。
      </li>
      <li>
        ポン・ロンなどができるときは、手牌の上にボタンが出ます。立直は「立直」を押してから切る牌を選びます。
      </li>
      <li>手牌の上に待ちと残り枚数が出ます。切る牌を選ぶと、切った後の待ちが出ます（設定で消せます）。</li>
      <li>対局は1手ごとにこの端末に保存されます。途中で閉じても、タイトルの「Continue」で再開できます。</li>
    </ul>
  </section>

  <section class="ch-section">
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

  <section class="ch-section">
    <h2>役</h2>
    <table>
      <thead><tr><th>役</th><th>門前</th><th>副露</th><th>条件</th></tr></thead>
      <tbody>
        {#each YAKU_ROWS as r (r.name)}
          <tr>
            <th scope="row">{r.name}</th>
            <td><span class="label" aria-hidden="true">門前</span>{r.closed}</td>
            <td><span class="label" aria-hidden="true">鳴き</span>{r.open === 0 ? '—' : r.open}</td>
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

  <section class="ch-section yakuman">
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

  <section class="ch-section">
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
      AI の Miai: Miai Mahjong by nanomena（<a
        href="https://riichi.miai.moe/"
        target="_blank"
        rel="noopener noreferrer"
      >
        https://riichi.miai.moe/
      </a>）。推論エンジン<a
        href="https://github.com/nanomena/mikiri"
        target="_blank"
        rel="noopener noreferrer"
      >
        Mikiri
      </a>（MIT License）を WebAssembly にして使っています。モデルの重みは改変せずに、<a
        href="/miai/MODEL-LICENSE.txt"
        target="_blank"
        rel="noopener noreferrer"
      >
        Miai Model License 1.0
      </a>のもとで配布しています。
    </p>
    <p class="credit">
      フォント: Geist・Geist Mono（The Geist Project Authors）、IBM Plex Sans JP（IBM Corp.）、Big Shoulders
      Display（The Big Shoulders Project Authors）、Zen Old Mincho（The Zen Old Mincho Project
      Authors）。いずれも<a href="https://openfontlicense.org/" target="_blank" rel="noopener noreferrer">
        SIL Open Font License 1.1
      </a>。
    </p>
    <p class="credit">
      ライセンスの全文: <a href="/licenses.txt" target="_blank" rel="noopener noreferrer">licenses.txt</a>
    </p>
  </section>
</main>

<style>
  /* 章の組み方は theme.css の .ch-* */
  .help {
    max-width: 1160px;
  }
  .howto {
    margin: 0;
    padding: 0;
    list-style: none;
    counter-reset: item;
  }
  .howto li {
    counter-increment: item;
    display: grid;
    grid-template-columns: 40px 1fr;
    padding: 14px 0;
    border-top: var(--rule-hair) solid var(--rule-2);
    font-size: 16px;
    line-height: 1.75;
  }
  .howto li:first-child {
    padding-top: 0;
    border-top: 0;
  }
  .howto li::before {
    padding-top: 5px;
    font-family: var(--font-figure);
    font-size: 12px;
    color: var(--muted);
    content: counter(item, decimal-leading-zero);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 15px;
  }
  th,
  td {
    padding: 11px 6px;
    border-top: var(--rule-hair) solid var(--rule-2);
    text-align: left;
    vertical-align: baseline;
  }
  thead th {
    border-top: 0;
    border-bottom: var(--rule-hair) solid var(--rule);
    font-family: var(--font-figure);
    font-size: 11px;
    font-weight: 500;
    letter-spacing: 0.12em;
    color: var(--muted);
  }
  tbody th {
    font-weight: 500;
    white-space: nowrap;
  }
  td:not(.note) {
    width: 56px;
    text-align: center;
    white-space: nowrap;
    font-family: var(--font-figure);
    font-size: 22px;
    font-weight: 200;
  }
  .yakuman td:not(.note) {
    width: 64px;
    font-size: 13px;
    font-weight: 500;
    color: var(--dora-gold);
  }
  .note {
    color: var(--muted);
  }
  .foot {
    margin: 14px 0 0;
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

  /* 狭い画面: 表は 1 行ずつ積む */
  @media (max-width: 760px) {
    .howto li {
      grid-template-columns: 32px 1fr;
      font-size: 15px;
    }
    table,
    tbody {
      display: block;
    }
    thead {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip-path: inset(50%);
    }
    tbody tr {
      display: grid;
      grid-template-columns: 1fr auto auto;
      align-items: baseline;
      column-gap: 14px;
      padding: 10px 0;
      border-top: var(--rule-hair) solid var(--rule-2);
    }
    tbody tr:first-child {
      border-top: 0;
    }
    tbody th,
    tbody td {
      width: auto;
      padding: 0;
      border: 0;
    }
    td:not(.note) {
      width: auto;
    }
    .note {
      grid-column: 1 / -1;
      padding-top: 4px;
      font-size: 13px;
    }
    .label {
      margin-right: 4px;
      font-family: var(--font-body);
      font-size: 11px;
      font-weight: 400;
      color: var(--muted);
    }
  }
  @media (min-width: 761px) {
    .label {
      display: none;
    }
  }
</style>
