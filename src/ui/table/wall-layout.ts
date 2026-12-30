import type { TileId } from '../../engine/tile';
import type { PlayerView } from '../../engine/view';
import { deadWallSize } from '../../engine/wall';

/** 山の1幢（上下2枚）の表示状態 */
export interface WallStack {
  /** 上段・下段に牌が残っているか */
  top: boolean;
  bottom: boolean;
  /** 上段が表向きのドラ表示牌ならその牌 */
  indicator: TileId | null;
  dead: boolean;
  /** 牌山の輪の中の位置（切れ目に関係しない通し番号）。牌の動きで同じ幢を追うのに使う */
  ring: number;
}

/**
 * 牌山の表示。席ごとの辺に、その席から見て右から左の順で幢を並べる。
 * 配牌・ツモは時計回り（親から見て右の辺へ進む向き）に、サイコロで決まる切れ目から取る。
 * 牌の並び（何がどこにあるか）は表示しない。見えるのは枚数とドラ表示牌だけ。
 */
export function wallLayout(view: PlayerView): WallStack[][] {
  return buildWall(view).sides;
}

/** 王牌の幢。切れ目に接する嶺上牌の幢から海底の側へ順に並べる（ドラ表示牌は嶺上牌の幢の次から） */
export function deadWallStacks(view: PlayerView): WallStack[] {
  return buildWall(view).dead;
}

function buildWall(view: PlayerView): { sides: WallStack[][]; dead: WallStack[] } {
  const r = view.round;
  const n = view.rules.players;
  const total = n === 4 ? 136 : 108;
  const perSide = total / 2 / n;
  const ringStacks = perSide * n;
  const sides: WallStack[][] = Array.from({ length: n }, () =>
    Array.from({ length: perSide }, () => ({
      top: false,
      bottom: false,
      indicator: null,
      dead: false,
      ring: 0,
    })),
  );
  // 輪の通し番号（席0の辺から時計回り）
  for (let i = 0; i < ringStacks; i++) {
    const sidePos = Math.floor(i / perSide);
    sides[(n - sidePos) % n]![i % perSide]!.ring = i;
  }
  const dead: WallStack[] = [];
  if (!r) return { sides, dead };

  // リング上の幢の位置 → 席と辺の中の位置。リングは席0の辺から時計回り（席0 → 席n-1 → …）
  const at = (ringIndex: number): WallStack => {
    const i = ((ringIndex % ringStacks) + ringStacks) % ringStacks;
    const sidePos = Math.floor(i / perSide);
    const seat = (n - sidePos) % n;
    return sides[seat]![i % perSide]!;
  };
  const sideOffset = (seat: number): number => ((n - seat) % n) * perSide;

  const sum = r.dice[0] + r.dice[1];
  const breakSeat = (view.table.dealer + sum - 1) % n;
  const start = sideOffset(breakSeat) + Math.min(sum, perSide - 1);

  const deadTiles = deadWallSize(view.rules);
  const deadStacks = deadTiles / 2;
  const live = total - deadTiles;
  const rinshanDraws = r.kanCount + r.players.reduce((a, p) => a + p.kita.length, 0);
  const tail = Math.min(rinshanDraws, live);
  const front = live - r.wallRemaining - tail;

  // 山（ツモ順に i 番目の牌は、切れ目から floor(i/2) 幢目の上段（偶数）か下段（奇数））。
  // 嶺上牌を取った分だけ山の最後（海底の側）の牌は王牌に回るが、卓の上では動かさずに残す
  for (let i = front; i < live; i++) {
    const s = at(start + Math.floor(i / 2));
    if (i % 2 === 0) s.top = true;
    else s.bottom = true;
  }
  // 王牌（切れ目の手前の幢）。切れ目に接する幢から海底の側へ順に並べる。
  // 作法（最高位戦 競技規定 第12条・WRC Rules 2022 7.5/8.13）: 嶺上牌は切れ目の側の端の幢から
  // 上段→下段の順に取り、ドラ表示牌はその端から3幢目の上段、槓ドラは海底の側へ進む
  for (let j = 0; j < deadStacks; j++) {
    const s = at(start - 1 - j);
    s.top = true;
    s.bottom = true;
    s.dead = true;
    dead.push(s);
  }
  const rinshanStacks = view.rules.rinshanCount / 2;
  for (let d = 0; d < Math.min(rinshanDraws, rinshanStacks * 2); d++) {
    const s = dead[Math.floor(d / 2)]!;
    if (d % 2 === 0) s.top = false;
    else s.bottom = false;
  }
  r.doraIndicators.forEach((tile, i) => {
    dead[rinshanStacks + i]!.indicator = tile;
  });
  return { sides, dead };
}
