/**
 * 立体の牌の表に掛ける色。ツモ切り（dim）は暗く、ドラは金色に寄せる。
 * どちらも象牙色の層の色で表すので、ツモ切りのドラには両方の印が読める色を別に決めておく。
 *
 * 明るい所は階調を圧縮して描く（gl/environment.ts）ため、掛けた比率より画面の差は小さくなる。
 * 0.66 倍では見分けにくかったので、平面の卓のツモ切りと同じくらいの差になるまで暗くしている。
 */
import { Color } from 'three';
import type { TileSpec } from './collect';

const PLAIN = new Color(1, 1, 1);
const DIM = new Color(0.4, 0.4, 0.42);
const DORA = new Color(1.06, 0.93, 0.6);
/** 手出しのドラとの明るさの差を、ドラでない牌どうしの差とそろえる */
const DIM_DORA = new Color(0.48, 0.32, 0.12);

/** 象牙色の層に掛ける色 */
export function ivoryTint(t: Pick<TileSpec, 'dim' | 'dora'>): Color {
  if (t.dora) return t.dim ? DIM_DORA : DORA;
  return t.dim ? DIM : PLAIN;
}

/** 絵柄に掛ける色。ドラでも字の色は変えない */
export function symbolTint(t: Pick<TileSpec, 'dim'>): Color {
  return t.dim ? DIM : PLAIN;
}
