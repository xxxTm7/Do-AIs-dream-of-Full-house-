/**
 * タイトル画面の構図: 大見出しの下に、役満の 14 枚を手前から奥へ 1 列に立てる。
 *
 * 画面上の数値は幅 1440・高さ 900 の画面での px。画面に置くときは Title.svelte の --u（1 px にあたる長さ）を掛ける。
 * 立体の数値は牌の幅を 1 とする。three.js を読み込まなくても使えるよう、描画（gl/hand-stage.ts）とは分けてある。
 */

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
 * eye は視点から原点までの奥行き、center は奥行きの線が集まる点（消失点の高さと、遠近の中心）
 */
export const ROW = {
  yaw: 60,
  corner: { x: 200, y: 832 },
  scale: 226,
  eye: 4.4,
  center: { x: 600, y: 462 },
};

/** 次の役満に替わる動き: 手前から順に、牌が列の軸のまわりを後ろへ 1 回転する。裏を向いた瞬間に表の絵を替える */
export const TURN = {
  /** 1 枚の回転の長さと、隣の牌が動き始めるまでの遅れ（ミリ秒） */
  each: 1150,
  delay: 85,
  /** 回り終えてから次に回り始めるまで */
  rest: 6500,
};
export const TURN_TOTAL = TURN.each + TURN.delay * (HAND_SIZE - 1);

const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

/** 回り始めてから t ミリ秒での、i 枚目の回転（0〜1。0.5 で真裏） */
export function turnAt(i: number, t: number): number {
  return smooth(Math.min(1, Math.max(0, (t - i * TURN.delay) / TURN.each)));
}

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
