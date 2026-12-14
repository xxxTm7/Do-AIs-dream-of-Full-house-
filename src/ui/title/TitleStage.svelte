<script lang="ts">
  import { onMount } from 'svelte';
  import Tile from '../table/Tile.svelte';
  import { startSynapse, type SynapseHandle } from './synapse';
  import { yakumanSequence, type YakumanHand } from './yakuman-hands';
  import { scoreWin } from '../../engine/hand/score';
  import { STANDARD_4P } from '../../rules/presets';
  import { titleMotion, titleMotionAllowed, titleStill } from './title-motion.svelte';

  // 開くたびにランダムな順で 10 手を作り、2 周分並べて切れ目なく流す
  const hands = yakumanSequence(10).map((h) => ({ ...h, name: nameOf(h) }));
  const loop = [...hands, ...hands];

  /** 役満の名前は点数計算の結果から取る（四暗刻と字一色など、重なる場合は並べる） */
  function nameOf(h: YakumanHand): string {
    const s = scoreWin(
      {
        concealed: [...h.hand, h.winning],
        melds: [],
        winningTile: h.winning,
        tsumo: h.tsumo,
        seatWind: 1,
        roundWind: 0,
        isDealer: false,
        riichi: 'none',
        ippatsu: false,
        haitei: false,
        houtei: false,
        rinshan: false,
        chankan: false,
        tenhou: false,
        chiihou: false,
        doraIndicators: [],
        uraIndicators: [],
        kita: [],
      },
      STANDARD_4P,
    );
    return s?.yakuman.map((y) => y.name).join('・') ?? '';
  }

  let canvas = $state<HTMLCanvasElement>();
  const still = $derived(titleStill());
  let net: SynapseHandle | null = null;

  onMount(() => {
    if (!canvas) return;
    net = startSynapse(canvas, { still: () => still });
    return () => net?.stop();
  });
  $effect(() => {
    if (!still) net?.wake();
  });
</script>

<div class="stage glass" class:still>
  <canvas bind:this={canvas} class="net" aria-hidden="true"></canvas>
  <div class="shade" aria-hidden="true"></div>
  <h1>Do AIs dream of<br />Full house?</h1>
  <div class="reel" aria-hidden="true">
    <div class="track" style:--n={hands.length}>
      {#each loop as h, i (i)}
        <figure class="hand">
          <div class="tiles">
            {#each h.hand as t (t)}<Tile tile={t} />{/each}
            <span class="win"><Tile tile={h.winning} /></span>
          </div>
          <figcaption>{h.name}</figcaption>
        </figure>
      {/each}
    </div>
  </div>
  {#if titleMotionAllowed()}
    <button
      class="btn btn-quiet pause"
      aria-pressed={titleMotion.paused}
      title="背景の波も含めて、動き続ける表示を止める"
      onclick={() => (titleMotion.paused = !titleMotion.paused)}
    >
      {titleMotion.paused ? '動かす' : '止める'}
    </button>
  {/if}
</div>

<style>
  .stage {
    position: relative;
    display: grid;
    grid-template-rows: minmax(0, 1fr) auto;
    height: clamp(260px, 46vw, 420px);
    overflow: hidden;
    animation: materialize 700ms var(--ease-out) backwards;
  }
  .net {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    color: var(--ink);
  }
  /* 見出しの下だけ網を薄くして文字を読みやすくする（発光は使わない） */
  .shade {
    position: absolute;
    inset: 0;
    background: linear-gradient(
      90deg,
      color-mix(in oklch, var(--paper-3) 55%, transparent) 0%,
      color-mix(in oklch, var(--paper-3) 20%, transparent) 60%,
      transparent 100%
    );
    pointer-events: none;
  }
  h1 {
    position: relative;
    align-self: center;
    margin: 0;
    padding: 0 24px;
    font-family: var(--font-display);
    font-weight: var(--display-weight);
    font-size: clamp(32px, 4.4vw, 56px);
    line-height: 1.04;
    letter-spacing: var(--tracking-display);
    /* 網が伸びきったころに、下から 1.8 秒かけて浮かび上がる。15 秒ごとに一度消えて、また浮かび上がる */
    animation: emerge 15s var(--ease-out) 450ms infinite both;
  }
  .reel {
    position: relative;
    overflow: hidden;
    border-top: var(--rule-hair) solid var(--lg-line);
    background: oklch(14% 0.08 258 / 0.18);
    padding: 10px 0 8px;
  }
  .track {
    --tile-w: clamp(18px, 2.2vw, 26px);
    display: flex;
    width: max-content;
    animation: flow calc(var(--n) * 7s) linear infinite;
  }
  .still .track,
  .still h1 {
    animation-play-state: paused;
  }
  .still h1 {
    animation: none;
  }
  /* 間隔は右の余白で取る（2 周分の幅のちょうど半分ずらすと切れ目なくつながる） */
  .hand {
    margin: 0 40px 0 0;
    display: grid;
    gap: 4px;
  }
  .tiles {
    display: flex;
    align-items: flex-end;
    gap: 1px;
  }
  .win {
    margin-left: calc(var(--tile-w) * 0.3);
  }
  figcaption {
    font-size: 12px;
    font-weight: 500;
    color: var(--ink-2);
  }
  .pause {
    position: absolute;
    top: 14px;
    right: 14px;
    min-height: var(--hit);
    padding: 0 14px;
    font-size: 12px;
    /* 網の線が文字に重ならないよう、ボタンの下もぼかす */
    -webkit-backdrop-filter: blur(8px);
    backdrop-filter: blur(8px);
  }
  @keyframes flow {
    to {
      transform: translateX(-50%);
    }
  }
  /* 15 秒のうち、0〜1.8 秒で現れ、14.3 秒まで表示、最後の 0.7 秒で消える */
  @keyframes emerge {
    0% {
      opacity: 0;
      transform: translateY(12px);
      /* 出だしが速すぎると短く見えるので、現れる区間はゆるい ease-out にする */
      animation-timing-function: cubic-bezier(0.25, 0.6, 0.35, 1);
    }
    12%,
    95.3% {
      opacity: 1;
      transform: none;
    }
    95.3% {
      animation-timing-function: var(--ease-in);
    }
    100% {
      opacity: 0;
      transform: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .stage,
    .track,
    h1 {
      animation: none;
    }
  }
</style>
