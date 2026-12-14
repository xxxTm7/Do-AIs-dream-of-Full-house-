<script lang="ts">
  import { isRed, kindOf, type RedFiveCounts, type TileId } from '../../engine/tile';
  import { tileImageName, tileLabel } from './tile-face';
  import { tileImageUrl } from './tile-images';

  interface Props {
    /** null は裏向き */
    tile: TileId | null;
    red?: RedFiveCounts | null;
    /** 横向き（鳴いた牌・立直宣言牌） */
    sideways?: boolean;
    dim?: boolean;
    highlight?: boolean;
  }
  let { tile, red = null, sideways = false, dim = false, highlight = false }: Props = $props();

  const kind = $derived(tile === null ? null : kindOf(tile));
  const aka = $derived(tile !== null && red !== null && isRed(tile, red));
  const label = $derived(kind === null ? '伏せた牌' : tileLabel(kind, aka));
  // 牌の画像は FluffyStuff の素材（CC BY 4.0、src/assets/tiles/README.md）。赤五は絵柄の赤に加えて点の印がある
  const src = $derived(tileImageUrl(kind === null ? 'back' : tileImageName(kind, aka)));
</script>

<span
  class="tile"
  class:sideways
  class:dim
  class:highlight
  class:back={tile === null}
  role="img"
  aria-label={label}
>
  <img {src} alt="" draggable="false" />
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
    box-shadow:
      0 calc(var(--tile-w, 30px) * 0.06) 0 var(--tile-side),
      0 calc(var(--tile-w, 30px) * 0.1) calc(var(--tile-w, 30px) * 0.12) rgb(0 0 0 / 0.28);
    transition:
      transform 180ms ease-out,
      filter 180ms ease-out;
  }
  .tile.back {
    box-shadow:
      0 calc(var(--tile-w, 30px) * 0.06) 0 var(--tile-back-side),
      0 calc(var(--tile-w, 30px) * 0.1) calc(var(--tile-w, 30px) * 0.12) rgb(0 0 0 / 0.28);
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
  .dim {
    filter: brightness(0.72) saturate(0.6);
  }
  .highlight {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
</style>
