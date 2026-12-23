import type { WinRecord } from '../../engine/state';

/**
 * 和了の結果を 1 行ずつ出すための時刻表（ms）。描画は ResultOverlay の CSS が --at を見て行う。
 * 尺は k（動きの設定の倍率。1=標準、0=動きなし）で縮める。
 */
export interface RevealRow {
  key: string;
  name: string;
  value: string;
  /** この行を出し始める時刻 */
  at: number;
}

export interface WinReveal {
  /** 見出しと手牌を出す時刻 */
  start: number;
  rows: RevealRow[];
  /** 符・翻と満貫などを出す時刻 */
  totalAt: number;
  yakuman: boolean;
}

export interface RevealPlan {
  wins: WinReveal[];
  /** 役の演出が終わる時刻。FLOW_HOLD の間を置いて点数の移動の図に切り替える */
  flowAt: number;
}

/** 枠が出きってから最初の役を出すまで */
export const FIRST_ROW = 520;
/** 役 1 行の間隔。役満は一つずつ重みを持たせて長めに */
export const ROW_STEP = 400;
export const ROW_STEP_YAKUMAN = 760;
/** 1 行が出きるまでの尺（CSS の .yaku li と合わせる） */
export const ROW_DUR = 360;
/** 最後の役から合計までの間 */
const BEFORE_TOTAL = 160;
/** 合計が出きるまでの尺（CSS の .total と合わせる） */
export const TOTAL_DUR = 620;
/** ダブロンなどで次の和了に移るまでの間 */
const BETWEEN_WINS = 360;
const BEFORE_FLOW = 120;
/** 満貫などが出きってから、点数の移動の図に切り替えるまで。読む間なので動きの設定では縮めない */
export const FLOW_HOLD = 900;
/** 図が右から中央へ寄りきるまでの尺（CSS の .zoom と合わせる）。矢印はその後に描き始める */
export const FLOW_ENTER = 760;

function rowsOf(w: WinRecord): Omit<RevealRow, 'at'>[] {
  const s = w.score;
  const rows: Omit<RevealRow, 'at'>[] = [];
  for (const y of s.yakuman) {
    rows.push({ key: `m-${y.id}`, name: y.name, value: y.multiplier === 2 ? 'ダブル役満' : '役満' });
  }
  for (const y of s.yaku) rows.push({ key: `y-${y.id}`, name: y.name, value: `${y.han}翻` });
  if (s.yakuman.length === 0) {
    const d = s.dora;
    if (d.dora > 0) rows.push({ key: 'dora', name: 'ドラ', value: `${d.dora}翻` });
    if (d.aka > 0) rows.push({ key: 'aka', name: '赤ドラ', value: `${d.aka}翻` });
    if (d.ura > 0) rows.push({ key: 'ura', name: '裏ドラ', value: `${d.ura}翻` });
    if (d.kita > 0) rows.push({ key: 'kita', name: '抜きドラ', value: `${d.kita}翻` });
  }
  return rows;
}

export function revealPlan(wins: readonly WinRecord[], k: number): RevealPlan {
  const out: WinReveal[] = [];
  let t = 0;
  for (const w of wins) {
    const yakuman = w.score.yakuman.length > 0;
    const step = yakuman ? ROW_STEP_YAKUMAN : ROW_STEP;
    const start = t;
    const base = rowsOf(w);
    const rows = base.map((r, i) => ({ ...r, at: Math.round((start + FIRST_ROW + i * step) * k) }));
    const lastRow = start + FIRST_ROW + Math.max(0, base.length - 1) * step;
    const totalAt = lastRow + (base.length > 0 ? ROW_DUR + BEFORE_TOTAL : 0);
    out.push({ start: Math.round(start * k), rows, totalAt: Math.round(totalAt * k), yakuman });
    t = totalAt + TOTAL_DUR + BETWEEN_WINS;
  }
  const flowAt = wins.length === 0 ? 0 : Math.round((t - BETWEEN_WINS + BEFORE_FLOW) * k);
  return { wins: out, flowAt };
}
