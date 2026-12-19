import type { PlayerAction } from '../../engine/actions';
import { isRed, kindOf, type RedFiveCounts, type TileId } from '../../engine/tile';
import { tileLabel } from '../table/tile-face';

/** 候補の見出し（打 五萬 リーチ、ポン、見送り など） */
export function actionLabel(a: PlayerAction, red: RedFiveCounts): string {
  const t = (x: TileId) => tileLabel(kindOf(x), isRed(x, red));
  switch (a.type) {
    case 'discard':
      return `${a.riichi ? 'リーチ ' : '打 '}${t(a.tile)}`;
    case 'chi':
      return 'チー';
    case 'pon':
      return 'ポン';
    case 'minkan':
      return '大明槓';
    case 'ankan':
      return '暗槓';
    case 'kakan':
      return '加槓';
    case 'kita':
      return '北抜き';
    case 'tsumo':
      return 'ツモ';
    case 'ron':
      return 'ロン';
    case 'pass':
      return '見送り';
    case 'kyuushu':
      return '九種九牌';
    case 'yame':
      return 'アガリやめ';
    case 'continue':
      return '続行';
  }
}

/** 候補に添える牌（打牌はその牌、鳴きは使う 2 枚） */
export function actionTiles(a: PlayerAction): TileId[] {
  switch (a.type) {
    case 'discard':
    case 'kakan':
      return [a.tile];
    case 'chi':
    case 'pon':
      return [...a.tiles];
    default:
      return [];
  }
}

export const formatPt = (v: number): string => `${v > 0 ? '+' : v < 0 ? '−' : '±'}${Math.abs(v).toFixed(1)}`;

export const formatProb = (p: number): string => {
  const x = p * 100;
  if (x >= 10) return x.toFixed(0);
  if (x >= 0.1) return x.toFixed(1);
  return x > 0 ? '<0.1' : '0';
};
