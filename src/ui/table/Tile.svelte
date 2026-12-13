<script lang="ts">
  import { isRed, kindOf, type RedFiveCounts, type TileId } from '../../engine/tile';
  import { faceOf, HONOR_CHARS, KANJI_NUMERALS, PIP_LAYOUTS, tileLabel } from './tile-face';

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
  const face = $derived(kind === null ? null : faceOf(kind));
  const aka = $derived(tile !== null && red !== null && isRed(tile, red));
  const label = $derived(kind === null ? '伏せた牌' : tileLabel(kind, aka));
  const honorColor = (i: number): string =>
    i === 5 ? 'var(--ink-green)' : i === 6 ? 'var(--ink-red)' : 'var(--ink)';
  const pipColor = (n: number, i: number, isAka: boolean): string => {
    if (isAka) return 'var(--ink-red)';
    if (n === 1) return 'var(--ink-red)';
    if (n === 5 && i === 2) return 'var(--ink-red)';
    if (n === 7 && i < 3) return 'var(--ink-red)';
    if (n === 9 && i % 3 === 1) return 'var(--ink-red)';
    return 'var(--ink-blue)';
  };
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
  <svg viewBox="0 0 60 80" aria-hidden="true">
    {#if face === null}
      <rect x="1.5" y="1.5" width="57" height="77" rx="7" class="back-face" />
      <rect x="9" y="9" width="42" height="62" rx="4" class="back-inlay" />
    {:else}
      <rect x="1.5" y="1.5" width="57" height="77" rx="7" class="face" />
      {#if face.kind === 'man'}
        <text x="30" y="35" class="numeral" fill={aka ? 'var(--ink-red)' : 'var(--ink)'}>
          {KANJI_NUMERALS[face.n - 1]}
        </text>
        <text x="30" y="68" class="suit" fill="var(--ink-red)">萬</text>
      {:else if face.kind === 'pin'}
        {#each PIP_LAYOUTS[face.n] ?? [] as [x, y], i (i)}
          {@const r = face.n === 1 ? 17 : face.n >= 7 ? 7.2 : 8.5}
          <circle cx={x} cy={y} {r} class="pin" stroke={pipColor(face.n, i, aka)} />
          <circle cx={x} cy={y} r={r * 0.42} fill={pipColor(face.n, i, aka)} />
        {/each}
      {:else if face.kind === 'sou'}
        {#each PIP_LAYOUTS[face.n] ?? [] as [x, y], i (i)}
          {@const h = face.n === 1 ? 46 : face.n >= 7 ? 15 : 18}
          <rect
            x={x - (face.n === 1 ? 5 : 3.2)}
            y={y - h / 2}
            width={face.n === 1 ? 10 : 6.4}
            height={h}
            rx="3"
            fill={aka ||
            face.n === 1 ||
            (face.n === 9 && i % 3 === 1) ||
            (face.n === 5 && i === 2) ||
            (face.n === 7 && i === 0)
              ? 'var(--ink-red)'
              : 'var(--ink-green)'}
          />
          <line x1={x - 3} x2={x + 3} y1={y} y2={y} class="node" />
        {/each}
      {:else if face.index === 4}
        <rect x="13" y="15" width="34" height="50" rx="3" class="haku" />
      {:else}
        <text x="30" y="52" class="honor" fill={honorColor(face.index)}>{HONOR_CHARS[face.index]}</text>
      {/if}
      {#if aka}
        <!-- 赤ドラは色だけでなく右上の菱形でも区別する -->
        <path d="M50 4 L56 10 L50 16 L44 10 Z" class="aka-mark" />
      {/if}
    {/if}
  </svg>
</span>

<style>
  .tile {
    display: inline-block;
    width: var(--tile-w, 30px);
    aspect-ratio: 3 / 4;
    position: relative;
    flex: none;
    border-radius: calc(var(--tile-w, 30px) * 0.12);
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
  .sideways svg {
    position: absolute;
    width: 75%;
    height: 133.33%;
    left: 12.5%;
    top: -16.67%;
    transform: rotate(90deg);
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .face {
    fill: var(--tile-face);
    stroke: var(--tile-edge);
    stroke-width: 1.5;
  }
  .back-face {
    fill: var(--tile-back);
    stroke: var(--tile-back-side);
    stroke-width: 1.5;
  }
  .back-inlay {
    fill: none;
    stroke: rgb(255 255 255 / 0.14);
    stroke-width: 1.5;
  }
  .numeral,
  .suit,
  .honor {
    font-family: var(--font-tile);
    text-anchor: middle;
    font-weight: 700;
  }
  .numeral {
    font-size: 27px;
  }
  .suit {
    font-size: 26px;
  }
  .honor {
    font-size: 38px;
  }
  .pin {
    fill: none;
    stroke-width: 2.4;
  }
  .node {
    stroke: var(--tile-face);
    stroke-width: 1.3;
  }
  .haku {
    fill: none;
    stroke: var(--ink-blue);
    stroke-width: 3;
  }
  .aka-mark {
    fill: var(--ink-red);
    stroke: var(--tile-face);
    stroke-width: 1;
  }
  .dim {
    filter: brightness(0.72) saturate(0.6);
  }
  .highlight {
    outline: 2px solid var(--accent);
    outline-offset: 1px;
  }
</style>
