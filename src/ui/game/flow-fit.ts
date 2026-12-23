/**
 * 点数の移動の図の寸法。図は席の箱と矢印を viewBox の座標（単位）で置き、px への倍率 unit で広げる。
 * 広い場所に大きく出すときは、箱と文字の比を保ったまま席どうしの間だけを伸ばし、縦長でも横長でも場所を使い切る。
 */
export interface FlowFit {
  /** viewBox の幅・高さ */
  w: number;
  h: number;
  /** 席の箱の半分の幅・高さ */
  nodeW: number;
  nodeH: number;
  /** 供託の札の半分の幅・高さ */
  potW: number;
  potH: number;
  /** 供託の札を 2 行に積むか（縦長では、隣の席の箱との間に矢印の入る幅を残すため） */
  potStacked: boolean;
  /** 1 単位の px */
  unit: number;
}

/** 結果の画面の隅に出すとき（幅は CSS が決めるので unit は使わない） */
export const SMALL_FIT: FlowFit = {
  w: 320,
  h: 220,
  nodeW: 52,
  nodeH: 29,
  potW: 40,
  potH: 12,
  potStacked: false,
  unit: 1,
};

/** 席の間を伸ばす上限。これ以上は矢印が間延びするので余白にする */
const MAX_W = 430;
const MAX_H = 430;
/** 4K などで箱と文字が大きくなりすぎない上限 */
const MAX_UNIT = 4.5;

export function flowFit(areaW: number, areaH: number): FlowFit {
  // 縦長では横幅が足りないので、箱を細く高くして文字を大きくする
  const tall = areaH > areaW;
  const min = tall ? { w: 280, h: 260 } : { w: SMALL_FIT.w, h: SMALL_FIT.h };
  const unit = Math.min(MAX_UNIT, Math.max(1, areaW) / min.w, Math.max(1, areaH) / min.h);
  return {
    w: Math.min(MAX_W, areaW / unit),
    h: Math.min(MAX_H, areaH / unit),
    nodeW: tall ? 49 : SMALL_FIT.nodeW,
    nodeH: tall ? 36 : SMALL_FIT.nodeH,
    potW: tall ? 24 : SMALL_FIT.potW,
    potH: tall ? 15 : SMALL_FIT.potH,
    potStacked: tall,
    unit,
  };
}
