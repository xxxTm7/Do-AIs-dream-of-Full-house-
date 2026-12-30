/**
 * タイトル画面の構図: 大見出しの下に、役満の 14 枚を手前から奥へ 1 列に立てる。
 *
 * 画面上の数値は幅 1440・高さ 900 の画面での px。画面に置くときは Title.svelte の --u（1 px にあたる長さ）を掛ける。
 * 立体の数値は牌の幅を 1 とする。three.js を読み込まなくても使えるよう、描画（gl/hand-stage.ts）とは分けてある。
 */
import { TILE_H, TILE_T } from '../gl/tile-size';

/** 構図を決めた画面と、その中で牌と影を描く範囲（canvas と静止画の範囲） */
export const FRAME = { w: 1440, h: 900 };
export const BOX = { x: 0, y: 420, w: 1010, h: 480 };

export const HAND_SIZE = 14;
/** 牌と牌の間隔（牌の幅を含む）と、和了牌だけ離す幅 */
export const PITCH = 1.012;
export const WIN_GAP = 0.4;

/** 列に沿った、牌の中心の位置。0 が手前の端 */
export function tileAlong(i: number): number {
  return i * PITCH + 0.5 + (i === HAND_SIZE - 1 ? WIN_GAP : 0);
}

/**
 * 列の置き方。手前の端の牌の、表の左下の角を原点にする。
 * yaw は列の傾き（度。0 で画面と平行、90 で真奥へ）、corner は原点の画面上の位置、scale は原点での牌の幅（px）、
 * eye は視点から原点までの奥行き、center は奥行きの線が集まる点（消失点の高さと、遠近の中心）。
 * 列の長さは左の列の幅で決まるので、傾けるほど・視点を近づけるほど、手前の牌が大きくなる代わりに奥の牌が細くなる。
 * いちばん奥の牌でも、正面から見たときの半分より広く見えるようにしてある（2026-12-30 作成者「斜めすぎて見えづらい」）
 */
export const ROW = {
  yaw: 42,
  corner: { x: 131, y: 806 },
  scale: 108,
  eye: 11,
  center: { x: 525, y: 420 },
};

const YAW = (ROW.yaw * Math.PI) / 180;
/** 視点から見た原点の位置（牌の幅の単位で、左と下へ） */
const EYE = { x: (ROW.center.x - ROW.corner.x) / ROW.scale, y: (ROW.corner.y - ROW.center.y) / ROW.scale };

/** 列に沿った位置・床からの高さ・表の面からの奥行きが決まる点の、画面上の位置。視点の揺れは含まない */
export function project(along: number, up: number, deep: number): { x: number; y: number } {
  const right = along * Math.cos(YAW) - deep * Math.sin(YAW);
  const away = along * Math.sin(YAW) + deep * Math.cos(YAW);
  const px = (ROW.scale * ROW.eye) / (ROW.eye + away);
  return { x: ROW.center.x + (right - EYE.x) * px, y: ROW.center.y + (EYE.y - up) * px };
}

/** 列に沿った位置での、牌の幅 1 にあたる画面上の長さ（px）。奥へ行くほど小さい */
export function sizeAt(along: number): number {
  return (ROW.scale * ROW.eye) / (ROW.eye + along * Math.sin(YAW));
}

/** 画面の横の位置 x に表の面が写っている牌。列の外では、近い方の端の牌 */
export function tileAt(x: number): number {
  const slope = (x - ROW.center.x) / (ROW.scale * ROW.eye);
  const along = (EYE.x + slope * ROW.eye) / (Math.cos(YAW) - slope * Math.sin(YAW));
  return Math.min(HAND_SIZE - 1, Math.max(0, Math.floor(along / PITCH)));
}

/** 押せる範囲: 列をひとまとめにおおう直方体の輪郭。視点が揺れても牌が外に出ないよう、少し大きくとる */
const PAD = 0.15;
const END = tileAlong(HAND_SIZE - 1) + 0.5 + 0.6;
export const OUTLINE = [
  project(-PAD, -PAD, TILE_T + PAD),
  project(-PAD, -PAD, -PAD),
  project(END, -PAD, -PAD),
  project(END, TILE_H + PAD, -PAD),
  project(END, TILE_H + PAD, TILE_T + PAD),
  project(-PAD, TILE_H + PAD, TILE_T + PAD),
];

/** 牌の色と光。デザインごとに themes.ts で決める */
export interface StagePalette {
  /** 牌の表の地と裏の色 */
  ivory: string;
  back: string;
  /** 明かりの色と強さ、周りからの光、映り込みの強さ */
  lamp: string;
  key: number;
  fill: number;
  env: number;
  /** 映り込む部屋が明るいか */
  bright: boolean;
  /** 壁と床の色と、そこからの照り返しの強さ */
  wall: string;
  bounce: number;
  /** 影の色と、地に当たっている明かり・周りの光の割合（周りの光が少ないほど影が濃い） */
  shadow: string;
  groundKey: number;
  groundFill: number;
}
