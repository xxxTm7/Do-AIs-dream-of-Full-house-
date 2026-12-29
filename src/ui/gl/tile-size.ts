/** 牌の寸法（幅 1 に対して）。高さ 4/3、厚み 0.78（裏の層 0.32＋表の層 0.46）。three.js を読み込まない画面からも使う */
export const TILE_H = 4 / 3;
export const BACK_T = 0.32;
export const FRONT_T = 0.46;
export const TILE_T = BACK_T + FRONT_T;
/** 牌の中心を原点にしたときの、合わせ目の高さ */
export const SEAM_Z = BACK_T - TILE_T / 2;
