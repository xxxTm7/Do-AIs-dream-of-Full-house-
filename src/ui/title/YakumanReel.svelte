<!-- 役満の牌姿が横に流れ続ける帯。開くたびにランダムな順・形で 10 手を作り、2 周分並べて切れ目なく流す -->
<script lang="ts">
  import Tile from '../table/Tile.svelte';
  import { yakumanSequence, type YakumanHand } from './yakuman-hands';
  import { scoreWin } from '../../engine/hand/score';
  import { STANDARD_4P } from '../../rules/presets';
  import { titleStill } from './title-motion.svelte';

  const hands = yakumanSequence(10).map((h) => ({ ...h, name: nameOf(h) }));
  const loop = [...hands, ...hands];
  const still = $derived(titleStill());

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
</script>

<div class="reel" class:still aria-hidden="true">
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

<style>
  .reel {
    position: relative;
    overflow: hidden;
    padding: 4px 0;
    /* 両端を薄くして、帯が窓の外へ流れていくように見せる */
    mask-image: linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent);
  }
  .track {
    --tile-w: clamp(18px, 2vw, 24px);
    display: flex;
    width: max-content;
    animation: flow calc(var(--n) * 7s) linear infinite;
  }
  .still .track {
    animation-play-state: paused;
  }
  /* 間隔は右の余白で取る（2 周分の幅のちょうど半分ずらすと切れ目なくつながる） */
  .hand {
    margin: 0 36px 0 0;
    display: grid;
    gap: 6px;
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
    font-family: var(--font-figure);
    font-size: 12px;
    color: var(--muted);
  }
  @keyframes flow {
    to {
      transform: translateX(-50%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .track {
      animation: none;
    }
  }
</style>
