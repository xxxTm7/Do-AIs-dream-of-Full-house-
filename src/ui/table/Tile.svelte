<script lang="ts">
  import { isRed, kindOf, type RedFiveCounts, type TileId } from '../../engine/tile';
  import { tileImageName, tileLabel } from './tile-face';
  import { tileImageUrl } from './tile-images';
  import { themeAssets } from '../theme/theme.svelte';
  import { getDoraContext } from './dora-context';

  interface Props {
    /** null は裏向き */
    tile: TileId | null;
    red?: RedFiveCounts | null;
    /** 横向き（鳴いた牌・立直宣言牌） */
    sideways?: boolean;
    dim?: boolean;
    highlight?: boolean;
    /** ドラでも金の縁を付けない（ドラ表示牌など） */
    plain?: boolean;
  }
  let { tile, red = null, sideways = false, dim = false, highlight = false, plain = false }: Props = $props();

  const kind = $derived(tile === null ? null : kindOf(tile));
  const aka = $derived(tile !== null && red !== null && isRed(tile, red));
  // ドラ（表示牌の次の牌と赤五）は金の縁で示す。対局画面の外（タイトルなど）では付けない
  const doraCtx = getDoraContext();
  const dora = $derived(
    !plain && kind !== null && doraCtx !== undefined && (aka || doraCtx.isDoraKind(kind)),
  );
  const label = $derived(kind === null ? '伏せた牌' : tileLabel(kind, aka) + (dora ? ' ドラ' : ''));
  // 牌の画像は FluffyStuff の素材（CC BY 4.0、src/assets/tiles/README.md）。赤五は絵柄の赤に加えて点の印がある
  const face = $derived(kind === null ? 'back' : tileImageName(kind, aka));
  const src = $derived(kind === null ? themeAssets().back : tileImageUrl(face));
</script>

<span
  class="tile"
  class:sideways
  class:dim
  class:highlight
  class:dora
  class:back={tile === null}
  role="img"
  aria-label={label}
  data-face={face}
  data-tile={tile ?? undefined}
>
  <img {src} alt="" draggable="false" />
  <span class="light"></span>
</span>

<style>
  .tile {
    display: inline-block;
    width: var(--tile-w, 30px);
    aspect-ratio: 3 / 4;
    position: relative;
    flex: none;
    /* 画像の角丸（幅 300 に対して半径 40）に合わせる */
    border-radius: calc(var(--tile-w, 30px) * 0.133);
    /*
     * 厚み（表の層と裏の層の 2 段。--edge-1 が面に近いほう）と、地に落ちる影（--tile-cast、置く側が色を渡したときだけ）を描く。
     * 立体の卓では、どの席の牌も画面の手前側に厚みを出す（--side-x/-y が 1 段の厚み）
     */
    --edge-1: var(--tile-side);
    --edge-2: var(--tile-back-side);
    --ex: calc(var(--tile-w, 30px) * var(--side-x, 0));
    --ey: calc(var(--tile-w, 30px) * var(--side-y, 0.05));
    --drop:
      calc(var(--ex) * 2) calc(var(--ey) * 2 + var(--tile-w, 30px) * 0.03) calc(var(--tile-w, 30px) * 0.06)
        var(--tile-cast, transparent),
      calc(var(--ex) * 3.4) calc(var(--ey) * 3.4 + var(--tile-w, 30px) * 0.06)
        calc(var(--tile-w, 30px) * 0.34) var(--tile-cast, transparent);
    box-shadow:
      var(--ex) var(--ey) 0 var(--edge-1),
      calc(var(--ex) * 2) calc(var(--ey) * 2) 0 var(--edge-2),
      var(--drop);
    transition: transform var(--dur-micro) var(--ease-out);
  }
  .tile.back {
    --edge-1: var(--tile-back-side);
    --edge-2: var(--tile-side);
  }
  /* 面に当たる明かり: 左上が明るく、右下の縁が陰になる */
  .light {
    position: absolute;
    inset: 0;
    border-radius: inherit;
    background: linear-gradient(
      160deg,
      rgb(255 255 255 / 0.12),
      transparent 38%,
      rgb(96 74 44 / 0) 60%,
      rgb(96 74 44 / 0.13)
    );
    box-shadow:
      inset calc(var(--tile-w, 30px) * 0.018) calc(var(--tile-w, 30px) * 0.022)
        calc(var(--tile-w, 30px) * 0.02) rgb(255 255 255 / 0.9),
      inset calc(var(--tile-w, 30px) * -0.02) calc(var(--tile-w, 30px) * -0.032)
        calc(var(--tile-w, 30px) * 0.05) rgb(110 86 52 / 0.34);
    pointer-events: none;
  }
  .back .light {
    background: linear-gradient(160deg, rgb(255 255 255 / 0.2), transparent 42%, rgb(0 0 0 / 0.12));
    box-shadow:
      inset calc(var(--tile-w, 30px) * 0.016) calc(var(--tile-w, 30px) * 0.02)
        calc(var(--tile-w, 30px) * 0.02) rgb(255 255 255 / 0.42),
      inset calc(var(--tile-w, 30px) * -0.02) calc(var(--tile-w, 30px) * -0.032)
        calc(var(--tile-w, 30px) * 0.05) rgb(0 0 0 / 0.24);
  }
  .sideways {
    width: calc(var(--tile-w, 30px) * 4 / 3);
    aspect-ratio: 4 / 3;
  }
  .sideways img {
    position: absolute;
    width: 75%;
    height: 133.33%;
    left: 12.5%;
    top: -16.67%;
    transform: rotate(90deg);
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    user-select: none;
    -webkit-user-select: none;
    -webkit-user-drag: none;
    pointer-events: none;
  }
  /* 暗くするのは画像だけ（filter は立体の卓で牌の箱を平らにしてしまうため、牌の枠には掛けない） */
  .dim img {
    filter: brightness(0.72) saturate(0.6);
  }
  /* ドラ: 金の縁と、ごく弱い金の光。厚みの影はそのまま残す */
  .dora {
    box-shadow:
      0 0 0 calc(var(--tile-w, 30px) * 0.06 + 1px) var(--dora-gold),
      0 0 calc(var(--tile-w, 30px) * 0.35) oklch(82% 0.15 85 / 0.45),
      var(--ex) var(--ey) 0 var(--edge-1),
      calc(var(--ex) * 2) calc(var(--ey) * 2) 0 var(--edge-2),
      var(--drop);
  }
  .highlight {
    outline: var(--rule-heavy) solid var(--ink);
    outline-offset: 2px;
  }
</style>
