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
  /** 動きで同じ牌を追うための名前（表向きは t＋牌の番号、相手の伏せた手牌は h席:並び、ツモ牌は d席）。追わない牌は null */
  key: string | null;
  seat: number;
  zone: 'river' | 'wall' | 'hand' | 'meld';
  /** 手牌の右に離して置く牌（ツモ牌・倒牌の和了牌） */
  drawn: boolean;
  /** 王牌の牌 */
  dead: boolean;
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

/** els を渡すと、返す牌と同じ順に要素を入れる（平面の卓で動かすため） */
export function collectTiles(board: HTMLElement, els?: HTMLElement[]): TileSpec[] {
  const out: TileSpec[] = [];
  for (const layer of board.querySelectorAll<HTMLElement>('.layer')) {
    const pos = Number(/\bpos(\d)\b/.exec(layer.className)?.[1] ?? 0);
    const deg = LAYER_DEG[pos as 0 | 1 | 2 | 3] ?? 0;
    const seat = Number(layer.dataset.seat ?? pos);
    let handIndex = 0;
    for (const tile of layer.querySelectorAll<HTMLElement>('.tile')) {
      const at = offsetWithin(tile, layer);
      if (!at) continue;
      const sideways = tile.classList.contains('sideways');
      const bw = tile.offsetWidth;
      const bh = tile.offsetHeight;
      const c = rotateAboutCenter(at.x + bw / 2, at.y + bh / 2, deg);
      const inHand = tile.closest('.hand') !== null;
      const open = tile.closest('.open') !== null;
      const standing = pos !== 0 && inHand && !open;
      const drawn = tile.closest('.drawn') !== null;
      const zone = inHand
        ? 'hand'
        : tile.closest('.river')
          ? 'river'
          : tile.closest('.wall')
            ? 'wall'
            : 'meld';
      const id = tile.dataset.tile;
      // 牌山の牌は場所（輪の通し番号と上下）で追う。ドラ表示牌がめくれても同じ牌として扱う
      const wallAt = zone === 'wall' ? tile.closest<HTMLElement>('[data-w]')?.dataset.w : undefined;
      const key = wallAt
        ? `w${wallAt}`
        : id !== undefined && id !== ''
          ? `t${id}`
          : zone === 'hand'
            ? drawn
              ? `d${seat}`
              : `h${seat}:${handIndex++}`
            : null;
      els?.push(tile);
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
        key,
        seat,
        zone,
        drawn,
        dead: tile.closest('.dead') !== null,
      });
    }
  }
  return out;
}

/** 画面上の席の位置（0=下 1=右 2=上 3=左）。三麻は上を空ける（Board.svelte と同じ） */
export function seatPos(seat: number, mySeat: number, players: 3 | 4): number {
  const rel = (seat - mySeat + players) % players;
  return players === 3 && rel === 2 ? 3 : rel;
}

/** 卓に置く点棒 1 本（卓の論理座標）。長い辺は rot の向き */
export interface StickSpec {
  x: number;
  y: number;
  /** 下から何段目か（0 が卓の上） */
  level: number;
  rot: number;
  kind: 'k1000' | 'k100';
  /** 中央の台のリー棒置き場（くぼみ）に置く */
  inSlot?: boolean;
}

/** リー棒置き場の中心の、卓の中心からの距離（各席の側の、中央の台の縁の近く） */
export const SLOT_OFFSET = 106;

/** リー棒置き場の位置と向き（席の位置ごと）。三麻は空席の位置を除く */
export function slotAt(pos: number): { x: number; y: number; rot: number } {
  const deg = LAYER_DEG[pos as 0 | 1 | 2 | 3] ?? 0;
  const at = rotateAboutCenter(CENTER, CENTER + SLOT_OFFSET, deg);
  return { x: at.x, y: at.y, rot: deg };
}

/**
 * 今の局でリーチした人の千点棒は、その人のリー棒置き場に置く。
 * 供託の本数より多くは置かない（宣言牌が通る前や、和了で供託が精算された後）
 */
export function riichiSticks(riichiPos: number[], deposits: number): StickSpec[] {
  return riichiPos
    .slice(0, Math.max(0, deposits))
    .map((pos) => ({ ...slotAt(pos), level: 0, kind: 'k1000', inSlot: true }));
}

/** 点棒を横に並べる本数。これを超えたら上に積む */
const STICKS_PER_LEVEL = 4;
/** 点棒を置く場所（親の席から見た座標）: 手前右、河の右で壁牌の手前 */
const STICK_X = 578;
const STICK_Y0 = 508;
const STICK_PITCH = 13;

/**
 * 供託（千点棒）と積み棒（百点棒）を、親の手前の右端に置く。
 * 親の席から見て、千点棒を奥に、百点棒をその手前に、辺と平行に並べる。
 */
export function stickLayout(k1000: number, k100: number, dealerPos: number): StickSpec[] {
  const deg = LAYER_DEG[dealerPos as 0 | 1 | 2 | 3] ?? 0;
  const out: StickSpec[] = [];
  let row = 0;
  for (const [kind, count] of [
    ['k1000', k1000],
    ['k100', k100],
  ] as const) {
    const rows = Math.min(count, STICKS_PER_LEVEL);
    for (let i = 0; i < count; i++) {
      const r = row + (i % STICKS_PER_LEVEL);
      const at = rotateAboutCenter(
        STICK_X,
        STICK_Y0 + r * STICK_PITCH + (kind === 'k100' && row > 0 ? 4 : 0),
        deg,
      );
      out.push({ x: at.x, y: at.y, level: Math.floor(i / STICKS_PER_LEVEL), rot: deg, kind });
    }
    row += rows;
  }
  return out;
}
