import type { RuleConfig } from '../rules/types';
import { createRng } from './rng';
import { NUM_TILES, type TileId } from './tile';

/** 王牌。ドラ表示牌と裏ドラ表示牌はそれぞれ最大5枚（槓ドラ4回分を含む） */
export interface DeadWall {
  rinshan: TileId[];
  indicators: TileId[];
  uraIndicators: TileId[];
}

export interface Wall {
  /** ツモ山。先頭からツモる */
  live: TileId[];
  dead: DeadWall;
}

const INDICATOR_SLOTS = 5;

/** ルールで使う全牌。三麻は 2萬〜8萬（種類 1..7, id 4..31）を除く */
export function buildTileSet(rules: Pick<RuleConfig, 'players'>): TileId[] {
  const ids: TileId[] = [];
  for (let id = 0; id < NUM_TILES; id++) {
    const kind = id >> 2;
    if (rules.players === 3 && kind >= 1 && kind <= 7) continue;
    ids.push(id as TileId);
  }
  return ids;
}

export function deadWallSize(rules: Pick<RuleConfig, 'rinshanCount'>): number {
  return rules.rinshanCount + INDICATOR_SLOTS * 2;
}

/** シードから山を作る。同じシード・同じルールなら必ず同じ山になる */
export function createWall(seed: string, rules: Pick<RuleConfig, 'players' | 'rinshanCount'>): Wall {
  const shuffled = createRng(seed).shuffle(buildTileSet(rules));
  const deadSize = deadWallSize(rules);
  const live = shuffled.slice(0, shuffled.length - deadSize);
  const deadTiles = shuffled.slice(shuffled.length - deadSize);
  return {
    live,
    dead: {
      rinshan: deadTiles.slice(0, rules.rinshanCount),
      indicators: deadTiles.slice(rules.rinshanCount, rules.rinshanCount + INDICATOR_SLOTS),
      uraIndicators: deadTiles.slice(rules.rinshanCount + INDICATOR_SLOTS),
    },
  };
}
