import type { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { ivoryTint } from './tile-tint';

/** 黄みの強さ（赤に比べて青をどれだけ落としたか。0 なら無彩色） */
const yellow = (c: Color): number => 1 - c.b / c.r;
/** 明るさ（線形の輝度） */
const luma = (c: Color): number => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

describe('立体の牌の表に掛ける色', () => {
  it.each([
    ['手出し', false],
    ['ツモ切り', true],
  ])('%sのドラは、ドラでない牌より金色に寄る', (_, dim) => {
    const dora = ivoryTint({ dim, dora: true });
    const other = ivoryTint({ dim, dora: false });
    expect(yellow(dora) - yellow(other)).toBeGreaterThan(0.25);
  });

  // 明かりの当たる面は階調を圧縮して描くので、半分より明るい色では画面でほとんど差が出ない
  it.each([
    ['ドラ', true],
    ['ドラでない牌', false],
  ])('%sも、ツモ切りの明るさは手出しの半分より低い', (_, dora) => {
    expect(luma(ivoryTint({ dim: true, dora }))).toBeLessThan(0.5 * luma(ivoryTint({ dim: false, dora })));
  });
});
