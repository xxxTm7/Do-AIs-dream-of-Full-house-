/**
 * 立体の卓（CSS 3D）の傾きと、画面に収まる大きさの計算。
 *
 * 卓は中心を軸に rotateX(TILT_DEG) で奥へ倒し、視点の距離は卓の一辺の PERSPECTIVE_RATIO 倍にする。
 * 視点の距離を卓の大きさに比例させるので、見え方（台形の形）は画面の大きさによらず同じになる。
 */
export const TILT_DEG = 34;
export const PERSPECTIVE_RATIO = 2.4;
/** 奥の辺の上に空ける高さ（一辺に対する割合）。対面の立てた手牌が切れないように */
export const HEADROOM = 0.035;
/** 卓の縁（枠）の幅。卓の一辺（720）の外に付ける。一辺に対する割合 */
export const RIM_RATIO = 26 / 720;

export interface TiltShape {
  /** 一辺 1 の卓を傾けたときの、画面上の高さ */
  height: number;
  /** 手前の辺の幅（いちばん広い） */
  nearWidth: number;
  /** 奥の辺の幅 */
  farWidth: number;
  /** 画面上の中心のずれ（下向きが正）。手前が大きく見える分だけ中心が下がる */
  centerShift: number;
}

/** 一辺 1 の卓（rim は外側の縁の幅）を傾けたときの見え方 */
export function tiltShape(deg = TILT_DEG, ratio = PERSPECTIVE_RATIO, rim = RIM_RATIO): TiltShape {
  const t = (deg * Math.PI) / 180;
  const half = 0.5 + rim;
  // 手前の辺は視点に近づき（z が正）、奥の辺は遠ざかる
  const near = ratio / (ratio - half * Math.sin(t));
  const far = ratio / (ratio + half * Math.sin(t));
  const top = half * Math.cos(t) * far;
  const bottom = half * Math.cos(t) * near;
  // 上の余白も含めた高さの中で、卓を下に寄せる
  const head = HEADROOM * far;
  return {
    height: top + bottom + head,
    nearWidth: 2 * half * near,
    farWidth: 2 * half * far,
    centerShift: (bottom - top - head) / 2,
  };
}

/** 幅 w・高さ h の場所に収まる、傾けた卓の一辺（傾ける前の大きさ） */
export function tiltFit(w: number, h: number, shape: TiltShape = tiltShape()): number {
  return Math.min(w / shape.nearWidth, h / shape.height);
}
