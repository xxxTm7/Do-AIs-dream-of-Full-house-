<!-- 役満の牌姿を 1 手ずつフェードで入れ替える。開くたびにランダムな順・形で 10 手を作り、順に繰り返す -->
<script lang="ts">
  import Tile from '../table/Tile.svelte';
  import { yakumanSequence, type YakumanHand } from './yakuman-hands';
  import { scoreWin } from '../../engine/hand/score';
  import { STANDARD_4P } from '../../rules/presets';
  import { titleStill } from './title-motion.svelte';

  import { fade } from 'svelte/transition';

  /** 1 手を見せる時間と、入れ替えのフェードの長さ */
  const SHOW_MS = 4200;
  const FADE_MS = 900;

  const hands = yakumanSequence(10).map((h) => ({ ...h, name: nameOf(h) }));
  const still = $derived(titleStill());
  let index = $state(0);
  const current = $derived(hands[index % hands.length]!);

  $effect(() => {
    if (still) return;
    const id = setInterval(() => (index += 1), SHOW_MS);
    return () => clearInterval(id);
  });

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

<div class="reel" aria-hidden="true">
  {#key index}
    <figure
      class="hand"
      in:fade={{ duration: still ? 0 : FADE_MS }}
      out:fade={{ duration: still ? 0 : FADE_MS }}
    >
      <div class="tiles">
        {#each current.hand as t (t)}<Tile tile={t} />{/each}
        <span class="win"><Tile tile={current.winning} /></span>
      </div>
      <figcaption>{current.name}</figcaption>
    </figure>
  {/key}
</div>

<style>
  /* 入れ替わる 2 手を同じ場所に重ねて、前の手が消えるのと次の手が浮かぶのを同時に見せる */
  .reel {
    position: relative;
    display: grid;
  }
  .hand {
    grid-area: 1 / 1;
    margin: 0;
    display: grid;
    gap: 4px;
    /* 14 枚とアガリ牌の間隔が、置く場所（Title の帯）の幅と残りの高さに収まる大きさ */
    --tile-w: min(calc((100cqi - 14px) / 14.4), calc((100cqb - var(--reel-rest, 0px)) * 0.72));
  }
  .tiles {
    display: flex;
    align-items: flex-end;
    gap: 1px;
  }
  .win {
    display: flex;
    margin-left: calc(var(--tile-w) * 0.3);
  }
  figcaption {
    font-size: 13px;
    line-height: 16px;
    white-space: nowrap;
    color: var(--muted);
  }
</style>
