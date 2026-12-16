/**
 * 卓の DOM（Board.svelte、平面の配置）から、3D で描く牌の位置と向きを集める。
 * 河・壁牌・鳴き・相手の手牌の並べ方は DOM の配置をそのまま使い、3D 側では二重に持たない。
 */

/** 卓の論理座標（720×720、左上が原点、y は下向き）での 1 枚の牌 */
export interface TileSpec {
  /** 牌の中心 */
  x: number;
  y: number;
  /** 牌の幅（横向きの牌でも、牌そのものの短い辺） */
  w: number;
  /** 画面上の回転（度、時計回り）。席の向き＋横向きの 90° */
  rot: number;
  /** 画像の名前（tile-images の名前）。伏せた牌は 'back' */
  face: string;
  /** 伏せて置く（壁牌・暗槓の端） */
  down: boolean;
  /** 壁牌の上段 */
  upper: boolean;
  /** 相手の手牌（立てる）。外側に向かう方向は rot から求める */
  standing: boolean;
  dim: boolean;
  dora: boolean;
  /** 直前の打牌 */
  last: boolean;
}

const LAYER_DEG = [0, -90, 180, 90] as const;
const CENTER = 360;

/** 席のレイヤー内の座標を、卓の座標に回す（CSS の rotate と同じ向き） */
export function rotateAboutCenter(x: number, y: number, deg: number): { x: number; y: number } {
  const t = (deg * Math.PI) / 180;
  const dx = x - CENTER;
  const dy = y - CENTER;
  return { x: CENTER + dx * Math.cos(t) - dy * Math.sin(t), y: CENTER + dx * Math.sin(t) + dy * Math.cos(t) };
}

/** offsetParent をたどって、要素の左上を祖先 root からの位置で返す（transform の影響を受けない） */
function offsetWithin(el: HTMLElement, root: HTMLElement): { x: number; y: number } | null {
  let x = 0;
  let y = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== root) {
    x += cur.offsetLeft;
    y += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  return cur === root ? { x, y } : null;
}

export function collectTiles(board: HTMLElement): TileSpec[] {
  const out: TileSpec[] = [];
  for (const layer of board.querySelectorAll<HTMLElement>('.layer')) {
    const pos = Number(/\bpos(\d)\b/.exec(layer.className)?.[1] ?? 0);
    const deg = LAYER_DEG[pos as 0 | 1 | 2 | 3] ?? 0;
    for (const tile of layer.querySelectorAll<HTMLElement>('.tile')) {
      const at = offsetWithin(tile, layer);
      if (!at) continue;
      const sideways = tile.classList.contains('sideways');
      const bw = tile.offsetWidth;
      const bh = tile.offsetHeight;
      const c = rotateAboutCenter(at.x + bw / 2, at.y + bh / 2, deg);
      const standing = pos !== 0 && tile.closest('.hand') !== null;
      out.push({
        x: c.x,
        y: c.y,
        w: sideways ? bh : bw,
        rot: deg + (sideways ? 90 : 0),
        face: tile.dataset.face ?? 'back',
        down: tile.classList.contains('back'),
        upper: tile.closest('.upper') !== null,
        standing,
        dim: tile.classList.contains('dim'),
        dora: tile.classList.contains('dora'),
        last: tile.closest('.last') !== null,
      });
    }
  }
  return out;
}
