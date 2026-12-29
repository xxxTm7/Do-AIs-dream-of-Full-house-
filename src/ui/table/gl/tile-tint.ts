/**
 * 立体の牌の表に掛ける色。ツモ切り（dim）は暗く、ドラは金色に寄せる。
 * どちらも象牙色の層の色で表すので、ツモ切りのドラには両方の印が読める色を別に決めておく。
 */
import { Color } from 'three';
import type { TileSpec } from './collect';

const PLAIN = new Color(1, 1, 1);
const DIM = new Color(0.66, 0.66, 0.7);
const DORA = new Color(1.06, 0.93, 0.6);
/** 明るさはほかのツモ切りと、ドラでない牌との色の差は手出しのドラとそろえる */
const DIM_DORA = new Color(0.8, 0.66, 0.4);

/** 象牙色の層に掛ける色 */
export function ivoryTint(t: Pick<TileSpec, 'dim' | 'dora'>): Color {
  if (t.dora) return t.dim ? DIM_DORA : DORA;
  return t.dim ? DIM : PLAIN;
}

/** 絵柄に掛ける色。ドラでも字の色は変えない */
export function symbolTint(t: Pick<TileSpec, 'dim'>): Color {
  return t.dim ? DIM : PLAIN;
}
