<script lang="ts">
  import type { Seat } from '../../engine/state';
  import type { PlayerView } from '../../engine/view';
  import type { Callout } from '../game/controller.svelte';
  import Callouts from './Callouts.svelte';
  import CenterInfo from './CenterInfo.svelte';
  import MeldRow from './MeldRow.svelte';
  import River from './River.svelte';
  import Tile from './Tile.svelte';
  import WallSide from './WallSide.svelte';
  import { wallLayout } from './wall-layout';
  import { PERSPECTIVE_RATIO, TILT_DEG, tiltShape } from './tilt';

  interface Props {
    view: PlayerView;
    /** 表示する一辺の大きさ（px） */
    size: number;
    callouts?: Callout[];
    /** 卓を奥へ傾けて立体に見せる（size は傾ける前の一辺） */
    tilt?: boolean;
  }
  let { view, size, callouts = [], tilt = false }: Props = $props();
  const shape = tiltShape();

  const LOGICAL = 720;
  const n = $derived(view.rules.players);
  const red = $derived(view.rules.redFives);
  /** 画面上の位置: 0=下（自分） 1=右（下家） 2=上（対面） 3=左（上家）。三麻は上を空ける */
  const posOf = (seat: Seat): number => {
    const rel = (seat - view.seat + n) % n;
    return n === 3 && rel === 2 ? 3 : rel;
  };
  const seats = $derived(Array.from({ length: n }, (_, i) => i as Seat));
  const walls = $derived(wallLayout(view));
  const turnSeat = $derived(
    view.pending.kind === 'turn'
      ? view.pending.seat
      : view.pending.kind === 'claim'
        ? view.pending.from
        : null,
  );
  const lastTile = $derived(
    view.pending.kind === 'claim' && view.pending.source === 'discard' ? view.pending.tile : null,
  );
  const ROT = [0, -90, 180, 90];
  /** 立体の卓で、牌の厚みを画面の手前側に出すための向き（各席の回転を打ち消す） */
  const SIDE = [
    { x: 0, y: 0.06 },
    { x: -0.06, y: 0 },
    { x: 0, y: -0.06 },
    { x: 0.06, y: 0 },
  ];
</script>

<div
  class="box"
  class:tilt
  style:width="{tilt ? size * shape.nearWidth : size}px"
  style:height="{tilt ? size * shape.height : size}px"
>
  <div
    class="stage"
    style:width="{size}px"
    style:height="{size}px"
    style:perspective={tilt ? `${size * PERSPECTIVE_RATIO}px` : null}
    style:--shift="{tilt ? -size * shape.centerShift : 0}px"
    style:--tilt="{TILT_DEG}deg"
  >
    <div class="board-frame">
      <div
        class="board"
        style:transform={tilt
          ? `scale3d(${size / LOGICAL}, ${size / LOGICAL}, ${size / LOGICAL})`
          : `scale(${size / LOGICAL})`}
      >
        {#each seats as seat (seat)}
          {@const pos = posOf(seat)}
          {@const p = view.round?.players[seat]}
          <div
            class="layer"
            style:transform="rotate({ROT[pos]}deg)"
            style:--side-x={tilt ? SIDE[pos]!.x : null}
            style:--side-y={tilt ? SIDE[pos]!.y : null}
          >
            {#if p}
              <div class="river"><River discards={p.discards} {red} {lastTile} /></div>
              <div class="wall"><WallSide stacks={walls[seat] ?? []} {red} /></div>
              {#if pos !== 0}
                <div class="hand" aria-label="手牌 {p.handCount + (p.hasDrawn ? 1 : 0)}枚">
                  {#each { length: p.handCount }, i (i)}
                    <Tile tile={null} />
                  {/each}
                  {#if p.hasDrawn}<span class="drawn"><Tile tile={null} /></span>{/if}
                </div>
              {/if}
              <div class="melds" class:mine={pos === 0}>
                <MeldRow melds={p.melds} kita={p.kita} owner={seat} players={n} {red} />
              </div>
            {/if}
          </div>
        {/each}
        <CenterInfo {view} {posOf} {turnSeat} />
        <Callouts {callouts} {posOf} />
      </div>
    </div>
  </div>
</div>

<style>
  .box {
    position: relative;
    flex: none;
  }
  .stage {
    position: absolute;
    left: 50%;
    top: 50%;
    translate: -50% calc(-50% + var(--shift));
  }
  /* 卓: 枠も方眼も置かず、上下に細い線だけを引く（誌面の罫線のように） */
  .board-frame {
    position: relative;
    width: 100%;
    height: 100%;
    border-top: 1px solid oklch(100% 0 0 / 0.5);
    border-bottom: 1px solid oklch(100% 0 0 / 0.5);
  }
  .board {
    position: absolute;
    left: 0;
    top: 0;
    width: 720px;
    height: 720px;
    transform-origin: 0 0;
  }
  .layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .river {
    position: absolute;
    left: 256px;
    top: 484px;
  }
  .wall {
    position: absolute;
    left: 0;
    right: 0;
    top: 632px;
    display: flex;
    justify-content: center;
  }
  .hand {
    --tile-w: 21px;
    position: absolute;
    left: 150px;
    top: 676px;
    display: flex;
    gap: 1px;
  }
  .drawn {
    margin-left: 6px;
  }
  .melds {
    position: absolute;
    right: 24px;
    top: 668px;
  }
  .melds.mine {
    top: 668px;
  }

  /*
   * 立体の卓: 卓を奥へ倒し、相手の手牌だけを卓から立てる。
   * 卓の面は四辺に細い線、手前の辺の下に卓の厚み（面を 90° 折り返す）を描く。角は丸めない
   */
  .tilt .board-frame {
    transform: rotateX(var(--tilt));
    transform-style: preserve-3d;
    border: 1px solid oklch(100% 0 0 / 0.42);
    background:
      radial-gradient(70% 60% at 50% 40%, oklch(100% 0 0 / 0.05), transparent 72%), oklch(17% 0.06 262 / 0.82);
  }
  .tilt .board-frame::after {
    content: '';
    position: absolute;
    left: -1px;
    right: -1px;
    top: 100%;
    height: 2.4%;
    transform-origin: top;
    transform: rotateX(-90deg);
    background: linear-gradient(oklch(100% 0 0 / 0.42) 0 1px, oklch(32% 0.08 258) 1px, oklch(19% 0.06 262));
  }
  .tilt .board,
  .tilt .layer {
    transform-style: preserve-3d;
  }
  /* 相手の手牌は、外側の辺を軸に立てる（裏が卓の中央を向く） */
  .tilt .hand {
    transform-origin: 50% 100%;
    transform: rotateX(-90deg);
  }
  .tilt .hand,
  .tilt .hand .drawn {
    transform-style: preserve-3d;
  }
  .tilt .hand :global(.tile) {
    box-shadow: none;
    transform-style: preserve-3d;
  }
  /* 立てた牌の上の面（厚み）。裏の色から表の象牙色へ。横の席の手牌はほぼ真横から見えるので、この面で見せる */
  .tilt .hand :global(.tile)::before {
    content: '';
    position: absolute;
    left: 0;
    right: 0;
    top: 0;
    height: calc(var(--tile-w) * 0.72);
    transform-origin: top;
    transform: rotateX(90deg);
    background: linear-gradient(var(--tile-back-side) 0 38%, var(--tile-side) 38%);
    box-shadow: inset 0 0 0 0.5px oklch(0% 0 0 / 0.35);
  }
  /* 発声は卓から浮かせて、こちらに正対させる */
  .tilt :global(.callout) {
    transform: translate(-50%, -50%) translateZ(70px) rotateX(calc(-1 * var(--tilt)));
  }
</style>
