<!--
  大見出し「Do AIs dream of Full house?」。縦長の太字を 3 行に積み、DREAM だけを箔の輪郭線にする。
  紙に押した字に見えるよう、同じ字を右上（明かりの側）に暗く・左下に明るくわずかにずらして下に敷く。
  箔の線に色の移り変わりを付けるため、文字は SVG で描く（読み上げには h1 の名前を使う）。
-->
<script lang="ts">
  const LINES = ['DO AIS', 'DREAM', 'FULL HOUSE?'];
  const uid = $props.id();
  const foil = `foil-${uid}`;
</script>

{#snippet lines(kind: 'shade' | 'light' | 'ink')}
  <g class={kind}>
    {#each LINES as line, i (line)}
      <!-- 1 行目の大文字の上端を y = 0、字の左の縁を x = 0 に合わせる -->
      <text
        x="-3.5"
        y={81.1 + i * 83.5}
        class:outline={i === 1}
        stroke={i === 1 && kind === 'ink' ? `url(#${foil})` : undefined}
      >
        {line}
      </text>
    {/each}
    <!-- 2 行目の DREAM の後ろ。1 語分の空きを置く -->
    <text x="264" y={81.1 + 83.5}>OF</text>
  </g>
{/snippet}

<h1 aria-label="Do AIs dream of Full house?">
  <svg viewBox="0 0 464 249" aria-hidden="true">
    <defs>
      <linearGradient id={foil} gradientUnits="userSpaceOnUse" x1="0" y1="70" x2="262" y2="182">
        <stop class="mid" offset="0" />
        <stop class="hi" offset="0.16" />
        <stop class="lo" offset="0.33" />
        <stop class="mid" offset="0.47" />
        <stop class="hi" offset="0.62" />
        <stop class="mid" offset="0.76" />
        <stop class="lo" offset="0.9" />
        <stop class="mid" offset="1" />
      </linearGradient>
    </defs>
    {@render lines('shade')}
    {@render lines('light')}
    {@render lines('ink')}
  </svg>
</h1>

<style>
  h1 {
    /* 字の大きさ 100 が、幅 464 の図になる */
    width: 4.64em;
    margin: 0;
    font-size: inherit;
    font-family: var(--font-poster);
    font-weight: 900;
    /*
     * 開いたときに下から 1.8 秒かけて浮かび上がり、その後は見出し全体が 9 秒周期でゆっくり上下に漂う。
     * 浮かび上がりは transform、漂いは translate と scale で書き、2 つの動きが打ち消し合わないようにする
     */
    transform-origin: 0 50%;
    animation:
      emerge 1.8s cubic-bezier(0.25, 0.6, 0.35, 1) 450ms both,
      drift 9s ease-in-out 2.2s infinite;
  }
  svg {
    display: block;
    width: 100%;
    overflow: visible;
    user-select: none;
    -webkit-user-select: none;
  }
  text {
    font-size: 100px;
    letter-spacing: -0.5px;
  }
  .ink {
    fill: var(--ink);
  }
  .shade {
    fill: var(--press-shade);
    stroke: var(--press-shade);
    stroke-width: 0;
    transform: translate(0.4px, -0.6px);
  }
  .light {
    fill: var(--press-light);
    stroke: var(--press-light);
    stroke-width: 0;
    transform: translate(-0.4px, 0.6px);
  }
  .outline {
    fill: none;
    stroke-width: 1.9px;
    stroke-linejoin: miter;
    stroke-miterlimit: 3;
  }
  /* 見出しが小さい画面では、箔の線が細くなりすぎないようにする */
  @media (orientation: portrait) and (max-width: 600px), (orientation: landscape) and (max-height: 620px) {
    .outline {
      stroke-width: 2.5px;
    }
  }
  .hi {
    stop-color: var(--foil-hi);
  }
  .mid {
    stop-color: var(--foil);
  }
  .lo {
    stop-color: var(--foil-lo);
  }
  @keyframes emerge {
    from {
      opacity: 0;
      transform: translateY(12px);
    }
  }
  @keyframes drift {
    0%,
    100% {
      translate: 0 0;
      scale: 1;
    }
    50% {
      translate: 0 -8px;
      scale: 1.015;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    h1 {
      animation: none;
    }
  }
</style>
