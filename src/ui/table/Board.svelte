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
  import { tick } from 'svelte';
  import type { TileId } from '../../engine/tile';
  import { collectTiles, type TileSpec } from './gl/collect';
  import { computeMotions, roundKey, sameRound } from './board-motion';
  import { animateDom } from './dom-motion';
  import { handOrigins, stageGeometry } from './hand-origins';
  import { boardTiming } from '../motion';

  interface Props {
    view: PlayerView;
    /** 表示する一辺の大きさ（px） */
    size: number;
    callouts?: Callout[];
    /** 卓を奥へ傾けて立体に見せる（size は傾ける前の一辺） */
    tilt?: boolean;
    /** 牌と卓は WebGL（TableGL）が描く。ここは牌の配置と、点数・発声だけを受け持つ */
    gl?: boolean;
    /** 牌の配置を読むための盤面と、傾ける土台（TableGL に渡す） */
    boardEl?: HTMLElement | undefined;
    stageEl?: HTMLElement | undefined;
  }
  let {
    view,
    size,
    callouts = [],
    tilt = false,
    gl = false,
    boardEl = $bindable(),
    stageEl = $bindable(),
  }: Props = $props();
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

  // 局の終わり: 和了した人・聴牌の人の手牌を倒して見せる。
  // 自分の手牌は、平面では HandBar がその場で倒し、立体（WebGL）の卓では卓の手前に置いて倒す
  const sortTiles = (ts: readonly TileId[]): TileId[] => [...ts].sort((a, b) => a - b);
  const revealed = $derived.by(() => {
    // 盤面ごとに作り直す値なので、Svelte の反応する Map にはしない
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const m = new Map<Seat, { hand: TileId[]; win: TileId | null }>();
    if (view.pending.kind !== 'roundEnd') return m;
    const r = view.pending.result;
    if (r.type === 'win') {
      for (const w of r.wins) {
        if (!m.has(w.winner))
          m.set(w.winner, { hand: sortTiles(w.hand.filter((t) => t !== w.winningTile)), win: w.winningTile });
      }
    } else {
      for (const x of r.revealed) m.set(x.seat, { hand: sortTiles(x.hand), win: null });
    }
    return m;
  });
  /** ロンの和了牌は河から和了した人の手元へ動かす */
  const taken = $derived.by(() => {
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const out = new Set<TileId>();
    if (view.pending.kind === 'roundEnd' && view.pending.result.type === 'win') {
      for (const w of view.pending.result.wins) if (w.loser !== null) out.add(w.winningTile);
    }
    return out;
  });

  // 平面の卓（と WebGL が使えないときの CSS の立体）: 盤面が変わったら、前の盤面との差で牌を動かす。
  // WebGL の卓は TableGL が同じ計算で動かす
  let prevSpecs: TileSpec[] = [];
  let prevMode = '';
  let prevRound = '';
  $effect(() => {
    void view;
    const mode = gl ? 'gl' : tilt ? 'tilt' : 'flat';
    const round = roundKey(view);
    void tick().then(() => {
      if (mode === 'gl' || !boardEl) {
        prevSpecs = [];
        prevMode = mode;
        prevRound = round;
        return;
      }
      const els: HTMLElement[] = [];
      const next = collectTiles(boardEl, els);
      const g = stageEl ? stageGeometry(stageEl, size, tilt) : null;
      if (mode === prevMode && g) {
        const motions = computeMotions(
          prevSpecs,
          next,
          view.seat,
          handOrigins(g, view.seat),
          boardTiming(),
          Math.random,
          sameRound(prevRound, round),
        );
        animateDom(motions, next, els, { filters: mode === 'flat' });
      }
      prevSpecs = next;
      prevMode = mode;
      prevRound = round;
    });
  });
  /** モーションブラーの強さ（要素の座標での標準偏差） */
  const BLUR = [0, 1.4, 3.2, 5.6];
</script>

<div
  class="box"
  class:tilt
  class:gl
  style:width="{tilt ? size * shape.nearWidth : size}px"
  style:height="{tilt ? size * shape.height : size}px"
>
  <div
    class="stage"
    bind:this={stageEl}
    style:width="{size}px"
    style:height="{size}px"
    style:perspective={tilt ? `${size * PERSPECTIVE_RATIO}px` : null}
    style:--shift="{tilt ? -size * shape.centerShift : 0}px"
    style:--tilt="{TILT_DEG}deg"
  >
    <div class="board-frame">
      <div
        class="board"
        bind:this={boardEl}
        style:transform={tilt
          ? `scale3d(${size / LOGICAL}, ${size / LOGICAL}, ${size / LOGICAL})`
          : `scale(${size / LOGICAL})`}
      >
        {#each seats as seat (seat)}
          {@const pos = posOf(seat)}
          {@const p = view.round?.players[seat]}
          {@const open = revealed.get(seat)}
          <div class="layer pos{pos}" data-seat={seat} style:transform="rotate({ROT[pos]}deg)">
            {#if p}
              <div class="river"><River discards={p.discards} {red} {lastTile} hidden={taken} /></div>
              <div class="wall"><WallSide stacks={walls[seat] ?? []} {red} /></div>
              <!-- 自分の倒牌は、立体の卓では手牌（HandBar）から卓の手前へ動かして倒す。平面では HandBar がその場で倒す -->
              {#if open && (pos !== 0 || gl)}
                <div class="hand open" aria-label="倒牌">
                  {#each open.hand as t (t)}
                    <Tile tile={t} {red} />
                  {/each}
                  {#if open.win !== null}<span class="drawn"><Tile tile={open.win} {red} /></span>{/if}
                </div>
              {:else if pos !== 0}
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
  <!-- 打牌などのモーションブラー（向き x・y・斜め × 強さ 3 段）。dom-motion.ts が動きの向きで選ぶ -->
  <svg class="fx" aria-hidden="true" width="0" height="0">
    {#each [1, 2, 3] as level (level)}
      {@const b = BLUR[level]!}
      <filter id="mb-x{level}" x="-60%" y="-30%" width="220%" height="160%">
        <feGaussianBlur stdDeviation="{b} 0" />
      </filter>
      <filter id="mb-y{level}" x="-30%" y="-60%" width="160%" height="220%">
        <feGaussianBlur stdDeviation="0 {b}" />
      </filter>
      <filter id="mb-d{level}" x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="{b * 0.7} {b * 0.7}" />
      </filter>
    {/each}
  </svg>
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
  /* 平面の卓: 羅紗に明かりを当て、細い漆の縁に線を 1 本埋める（立体の卓と同じ見立て）。縁は卓の寸法の外に描く */
  .board-frame {
    --rim: 4px;
    position: relative;
    width: 100%;
    height: 100%;
    background:
      radial-gradient(76% 72% at 40% 30%, var(--felt-lit), transparent 72%),
      radial-gradient(112% 112% at 44% 40%, transparent 42%, var(--felt-dim) 100%), var(--felt);
    box-shadow:
      inset 2px 3px 8px var(--felt-dim),
      0 0 0 1px var(--table-rim),
      0 0 0 2px var(--table-line),
      0 0 0 var(--rim) var(--table-rim),
      0 10px 32px var(--cast);
  }
  .board {
    position: absolute;
    left: 0;
    top: 0;
    width: 720px;
    height: 720px;
    transform-origin: 0 0;
    --tile-cast: var(--tile-shadow);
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
  .fx {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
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
   * 手前の辺の下に卓の厚み（面を 90° 折り返す）を描く。角は丸めない
   */
  .tilt .board-frame {
    transform: rotateX(var(--tilt));
    transform-style: preserve-3d;
  }
  .tilt .board-frame::after {
    content: '';
    position: absolute;
    left: calc(-1 * var(--rim));
    right: calc(-1 * var(--rim));
    top: calc(100% + var(--rim));
    height: 2.4%;
    transform-origin: top;
    transform: rotateX(-90deg);
    background: var(--felt-edge);
  }
  .tilt .board,
  .tilt .layer,
  .tilt:not(.gl) :is(.river, .wall, .melds, .open),
  .tilt:not(.gl) :is(.river, .wall, .melds, .open) :global(*) {
    transform-style: preserve-3d;
  }
  /*
   * 卓に置いた牌（河・壁牌・鳴き牌）は箱にする: 牌の面を厚みの分だけ浮かせ、縁から卓まで側面を下ろす。
   * 側面は ::before が画面の手前を向く面、::after は横の席だけ卓の中央を向く面（遠近で見える側）。
   * 表向きの牌は上が象牙色・下が裏の色、伏せた牌はその逆。平面の厚みの影（--side-*）は消す
   */
  .tilt .layer {
    --side-x: 0;
    --side-y: 0;
  }
  .tilt:not(.gl) :is(.river, .wall, .melds, .open) :global(.tile) {
    --th: calc(var(--tile-w, 30px) * 0.7);
    --c-near: var(--tile-side);
    --c-far: var(--tile-back-side);
    translate: 0 0 var(--th);
  }
  .tilt:not(.gl) :is(.river, .wall, .melds, .open) :global(.tile.back) {
    --c-near: var(--tile-back-side);
    --c-far: var(--tile-side);
  }
  .tilt:not(.gl) :is(.river, .wall, .melds, .open) :global(.tile)::before,
  .tilt:not(.gl) .pos1 :is(.river, .wall, .melds, .open) :global(.tile)::after,
  .tilt:not(.gl) .pos3 :is(.river, .wall, .melds, .open) :global(.tile)::after {
    content: '';
    position: absolute;
    pointer-events: none;
    --face: var(--c-near) 0 58%, var(--c-far) 58%;
  }
  .tilt:not(.gl) .pos1 :is(.river, .wall, .melds, .open) :global(.tile)::after,
  .tilt:not(.gl) .pos3 :is(.river, .wall, .melds, .open) :global(.tile)::after {
    filter: brightness(0.78);
  }
  /* 席から見た下の縁（自分の席では手前） */
  .tilt:not(.gl) .pos0 :is(.river, .wall, .melds, .open) :global(.tile)::before {
    left: 0;
    top: 100%;
    width: 100%;
    height: var(--th);
    transform-origin: top;
    transform: rotateX(-90deg);
    background: linear-gradient(to bottom, var(--face));
  }
  /* 席から見た上の縁（卓の中央の側。対面では手前、左右の席では横） */
  .tilt:not(.gl) .pos2 :is(.river, .wall, .melds, .open) :global(.tile)::before,
  .tilt:not(.gl) .pos1 :is(.river, .wall, .melds, .open) :global(.tile)::after,
  .tilt:not(.gl) .pos3 :is(.river, .wall, .melds, .open) :global(.tile)::after {
    left: 0;
    bottom: 100%;
    width: 100%;
    height: var(--th);
    transform-origin: bottom;
    transform: rotateX(90deg);
    background: linear-gradient(to top, var(--face));
  }
  /* 席から見た左の縁（下家では手前） */
  .tilt:not(.gl) .pos1 :is(.river, .wall, .melds, .open) :global(.tile)::before {
    top: 0;
    right: 100%;
    width: var(--th);
    height: 100%;
    transform-origin: right;
    transform: rotateY(-90deg);
    background: linear-gradient(to left, var(--face));
  }
  /* 席から見た右の縁（上家では手前） */
  .tilt:not(.gl) .pos3 :is(.river, .wall, .melds, .open) :global(.tile)::before {
    top: 0;
    left: 100%;
    width: var(--th);
    height: 100%;
    transform-origin: left;
    transform: rotateY(90deg);
    background: linear-gradient(to right, var(--face));
  }
  /* 壁牌の上段は、2 次元のずらしをやめて 1 枚分の厚みだけ上に積む */
  .tilt .wall :global(.upper) {
    bottom: 0;
    translate: 0 0 calc(var(--tile-w) * 0.7);
  }
  /* 相手の手牌は、外側の辺を軸に立てる（裏が卓の中央を向く） */
  .tilt:not(.gl) .hand:not(.open) {
    transform-origin: 50% 100%;
    transform: rotateX(-90deg);
  }
  .tilt:not(.gl) .hand:not(.open),
  .tilt:not(.gl) .hand:not(.open) .drawn {
    transform-style: preserve-3d;
  }
  .tilt:not(.gl) .hand:not(.open) :global(.tile) {
    box-shadow: none;
    transform-style: preserve-3d;
  }
  /* 立てた牌の上の面（厚み）。裏の色から表の象牙色へ。横の席の手牌はほぼ真横から見えるので、この面で見せる */
  .tilt:not(.gl) .hand:not(.open) :global(.tile)::before {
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
  /* WebGL で描くときは、DOM の牌と卓の面を隠す（配置を読むために牌の場所は残す） */
  .gl :global(.tile) {
    visibility: hidden;
  }
  .tilt.gl .board-frame {
    background: none;
    box-shadow: none;
  }
  .tilt.gl .board-frame::after {
    display: none;
  }
  /* 中央の台の縁にリー棒置き場（3D）を置くので、点数を内側へ寄せ、DOM の立直棒は出さない */
  .gl :global(.center .seat.pos0) {
    bottom: 24px;
  }
  .gl :global(.center .seat.pos2) {
    top: 24px;
  }
  .gl :global(.center .seat.pos1) {
    right: 24px;
  }
  .gl :global(.center .seat.pos3) {
    left: 24px;
  }
  /* 中央の台も 3D で描くので、DOM の台の面は消す */
  .gl :global(.center) {
    background: none;
  }
  .gl :global(.center)::before {
    display: none;
  }
  .gl :global(.center .stick) {
    display: none;
  }
  /* 発声は卓から浮かせて、こちらに正対させる */
  .tilt :global(.callout) {
    transform: translate(-50%, -50%) translateZ(70px) rotateX(calc(-1 * var(--tilt)));
  }
</style>
