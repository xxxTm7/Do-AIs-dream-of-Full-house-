import { describe, expect, it } from 'vitest';
import { TILE_H, TILE_T } from '../gl/tile-size';
import { BOX, HAND_SIZE, OUTLINE, PITCH, project, ROW, sizeAt, tileAlong, tileAt, WIN_GAP } from './stage';

const TILES = Array.from({ length: HAND_SIZE }, (_, i) => i);

describe('タイトルの 14 枚の並び', () => {
  it('13 枚は等間隔に並び、和了牌だけ離れる', () => {
    for (let i = 1; i < HAND_SIZE - 1; i++) expect(tileAlong(i) - tileAlong(i - 1)).toBeCloseTo(PITCH);
    expect(tileAlong(HAND_SIZE - 1) - tileAlong(HAND_SIZE - 2)).toBeCloseTo(PITCH + WIN_GAP);
  });
});

describe('牌の見え方', () => {
  const wide = (i: number) => project(tileAlong(i) + 0.5, 0, 0).x - project(tileAlong(i) - 0.5, 0, 0).x;
  const tall = (i: number) => project(tileAlong(i), 0, 0).y - project(tileAlong(i), TILE_H, 0).y;

  it('いちばん奥の牌まで、正面から見たときの半分より広く見える', () => {
    for (const i of TILES) expect((wide(i) * TILE_H) / tall(i)).toBeGreaterThan(0.5);
  });

  it('奥の牌ほど小さく写る割合が、画面での高さと合う', () => {
    for (const i of TILES) expect(sizeAt(tileAlong(i)) * TILE_H).toBeCloseTo(tall(i));
  });
});

describe('押した牌を探す', () => {
  it('手前の牌の、表の左下の角が ROW.corner に写る', () => {
    const p = project(0, 0, 0);
    expect(p.x).toBeCloseTo(ROW.corner.x);
    expect(p.y).toBeCloseTo(ROW.corner.y);
  });

  it('表のどこを押しても、その牌になる', () => {
    for (const i of TILES)
      for (const side of [-0.45, 0, 0.45])
        for (const up of [0.05, 1.3]) expect(tileAt(project(tileAlong(i) + side, up, 0).x)).toBe(i);
  });

  it('列の外を押したときは、近い方の端の牌になる', () => {
    expect(tileAt(-40)).toBe(0);
    expect(tileAt(BOX.x + BOX.w)).toBe(HAND_SIZE - 1);
  });
});

describe('押せる範囲の輪郭', () => {
  /** 凸な輪郭の中にあるか: どの辺から見ても同じ側にある */
  const inside = ({ x, y }: { x: number; y: number }) => {
    const sides = OUTLINE.map((a, i) => {
      const b = OUTLINE[(i + 1) % OUTLINE.length]!;
      return Math.sign((b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x));
    });
    return new Set(sides).size === 1;
  };

  it('どの牌の角も中にある', () => {
    for (const i of TILES)
      for (const side of [-0.5, 0.5])
        for (const up of [0, TILE_H])
          for (const deep of [0, TILE_T]) expect(inside(project(tileAlong(i) + side, up, deep))).toBe(true);
  });

  it('見出しの下に離れて置いた、牌を描く範囲からはみ出さない。右の列にもかからない', () => {
    // 幅 1440 の画面で、左の列は 84 から 965 まで（Title.svelte）
    for (const { x, y } of OUTLINE) {
      expect(x).toBeGreaterThanOrEqual(BOX.x);
      expect(x).toBeLessThanOrEqual(965);
      expect(y).toBeGreaterThanOrEqual(BOX.y);
      expect(y).toBeLessThanOrEqual(BOX.y + BOX.h);
    }
  });
});
