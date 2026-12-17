/**
 * 卓の牌の動き（打牌・鳴き・倒牌・ツモ）を、前後の盤面の差から決める。
 *
 * 平面（DOM）と立体（WebGL）のどちらも、牌の位置は卓の論理座標（collect.ts の TileSpec）で持つので、
 * 動きもその座標で決め、描き方だけをそれぞれで受け持つ。
 * 表向きの牌は牌の番号で同じ牌を追い、伏せた相手の手牌は席と並びの番号で、牌山（王牌を含む）は場所で追う。
 */
import type { TileSpec } from './gl/collect';

/**
 * rinshan: 嶺上牌を王牌から相手の手元へ。flip: 新ドラの表示牌をめくる。
 * exit: 卓から消える牌（自分が取った嶺上牌）を持ち上げて消す。key は前の盤面の牌で、from がその位置
 */
export type MotionKind = 'discard' | 'call' | 'reveal' | 'draw' | 'move' | 'rinshan' | 'flip' | 'exit';

export interface Motion {
  key: string;
  kind: MotionKind;
  /** 動き始めの位置と向き（卓の論理座標） */
  from: TileSpec;
  delay: number;
  duration: number;
  /** モーションブラーを掛ける */
  blur: boolean;
}

export interface MotionTiming {
  /** 打牌・鳴き・倒牌の尺（ms）。0 なら動かさない */
  move: number;
  /** 相手のツモの尺（ms） */
  draw: number;
  /** 倒牌で 1 枚ずつずらす間（ms） */
  stagger: number;
  blur: boolean;
}

/** 自分の手牌（HTML）の牌の位置を、卓の論理座標にしたもの（牌の番号ごと） */
export type HandOrigins = ReadonlyMap<number, TileSpec>;

const idOf = (key: string): number | null => (key.startsWith('t') ? Number(key.slice(1)) : null);

function moved(a: TileSpec, b: TileSpec): boolean {
  return (
    Math.abs(a.x - b.x) > 0.5 ||
    Math.abs(a.y - b.y) > 0.5 ||
    Math.abs(a.w - b.w) > 0.5 ||
    (a.rot - b.rot) % 360 !== 0 ||
    a.standing !== b.standing ||
    a.down !== b.down
  );
}

/** 自分の手牌が見つからないとき: 卓の手前の外（手牌の方向）から */
function fromBelow(t: TileSpec): TileSpec {
  return { ...t, y: t.y + 160, rot: t.rot, standing: false, down: false };
}

/**
 * prev: 前の盤面、next: 今の盤面。rand は相手の手牌のどこから切ったかを選ぶ（見た目だけ）
 */
export function computeMotions(
  prev: readonly TileSpec[],
  next: readonly TileSpec[],
  mySeat: number,
  hand: HandOrigins,
  timing: MotionTiming,
  rand: () => number = Math.random,
  /** 前の盤面と同じ局か（局が変わったら山の位置が変わるので、何も動かさない） */
  sameRound = true,
): Motion[] {
  if (timing.move <= 0 || prev.length === 0 || !sameRound) return [];
  const prevByKey = new Map<string, TileSpec>();
  for (const t of prev) if (t.key) prevByKey.set(t.key, t);
  const nextKeys = new Set(next.map((t) => t.key).filter((k): k is string => k !== null));

  // 席ごとの、前の盤面の伏せた手牌（並び順）と、今は無くなった手牌
  const hands = new Map<number, TileSpec[]>();
  const vanished = new Map<number, TileSpec[]>();
  for (const t of prev) {
    if (!t.key || !/^[hd]/.test(t.key)) continue;
    (hands.get(t.seat) ?? hands.set(t.seat, []).get(t.seat)!).push(t);
    if (!nextKeys.has(t.key)) (vanished.get(t.seat) ?? vanished.set(t.seat, []).get(t.seat)!).push(t);
  }
  const used = new Set<string>();
  // 王牌から無くなった牌（嶺上牌）
  const deadGone = prev.filter((t) => t.key && t.zone === 'wall' && t.dead && !nextKeys.has(t.key));
  /** 相手の手牌から 1 枚選ぶ（まだ使っていない牌を優先） */
  const pickHand = (seat: number): TileSpec | null => {
    const v = (vanished.get(seat) ?? []).find((t) => !used.has(t.key!));
    if (v) {
      used.add(v.key!);
      return v;
    }
    const all = (hands.get(seat) ?? []).filter((t) => t.key!.startsWith('h') && !used.has(t.key!));
    if (all.length === 0) return (hands.get(seat) ?? [])[0] ?? null;
    const t = all[Math.floor(rand() * all.length) % all.length]!;
    used.add(t.key!);
    return t;
  };

  const out: Motion[] = [];
  const openIndex = new Map<number, number>();
  const push = (key: string, kind: MotionKind, from: TileSpec, delay = 0) =>
    out.push({
      key,
      kind,
      from,
      delay,
      duration: kind === 'draw' ? timing.draw : timing.move,
      blur: timing.blur && kind !== 'draw',
    });

  for (const t of next) {
    const key = t.key;
    if (!key) continue;
    if (t.zone === 'wall') {
      // 新ドラ: 伏せていた王牌の上段を表に返す
      const before = prevByKey.get(key);
      if (before && before.down && !t.down) push(key, 'flip', before);
      continue;
    }
    const kind: MotionKind =
      t.zone === 'river'
        ? 'discard'
        : t.zone === 'meld'
          ? 'call'
          : t.zone === 'hand' && !t.standing
            ? 'reveal'
            : 'move';
    // 倒牌の並び（席ごとに 1 枚ずつずらす）
    const order = kind === 'reveal' ? (openIndex.get(t.seat) ?? 0) : 0;
    if (kind === 'reveal') openIndex.set(t.seat, order + 1);
    const delay = kind === 'reveal' ? order * timing.stagger : 0;

    const before = prevByKey.get(key);
    if (before) {
      // 相手の伏せた手牌は、ツモ牌の有無で並びが 1〜2px ずれるだけなので動かさない
      if (moved(before, t) && !/^[hd]/.test(key)) push(key, kind, before, delay);
      continue;
    }
    // 相手のツモ: 嶺上牌なら王牌から手元へ、ふつうのツモは上から置く
    if (key.startsWith('d')) {
      const rinshan = deadGone.find((w) => !used.has(w.key!));
      if (rinshan) {
        used.add(rinshan.key!);
        push(key, 'rinshan', rinshan);
      } else if (timing.draw > 0) push(key, 'draw', t);
      continue;
    }
    if (key.startsWith('h')) continue;
    const id = idOf(key);
    if (id === null) continue;
    if (t.seat === mySeat) {
      push(key, kind, hand.get(id) ?? fromBelow(t), delay);
      continue;
    }
    let from: TileSpec | null;
    if (kind === 'reveal') {
      // 立てていた手牌を、同じ並びの位置から倒す。和了牌（離して置く牌）はツモ牌の位置から
      const own = hands.get(t.seat) ?? [];
      const standing = own.filter((h) => h.key!.startsWith('h'));
      from = t.drawn
        ? (own.find((h) => h.key!.startsWith('d')) ?? standing.at(-1) ?? null)
        : (standing[order] ?? null);
    } else if (kind === 'discard') {
      // ツモ切りはツモ牌から、手出しは手牌のどこかから
      const drawn = (hands.get(t.seat) ?? []).find((h) => h.key!.startsWith('d'));
      if (t.dim && drawn) {
        from = drawn;
        used.add(drawn.key!);
      } else {
        // ツモ牌は手牌に入ったとみなし、手牌の並びのどこかから
        if (drawn) used.add(drawn.key!);
        from = pickHand(t.seat);
      }
    } else {
      from = pickHand(t.seat);
    }
    if (from) push(key, kind, from, delay);
  }
  // 自分が取った嶺上牌（卓の上に行き先がない）は、持ち上げて消す。局の始めのように一度に多く消えるときは動かさない
  const rest = deadGone.filter((w) => !used.has(w.key!));
  if (rest.length <= 2) for (const w of rest) push(w.key!, 'exit', w);
  return out;
}

/**
 * 局を見分ける名前（局が変わったら牌を動かさない）。
 * 局が終わった盤面（和了・流局・連荘の確認）では、エンジンがもう次の局の場（table）にしているので、
 * 「end:」を付けて区別する。局の途中から終わりへは同じ局として動かし（倒牌・ロンの和了牌）、
 * 終わりから次の局へは動かさない（sameRound）
 */
export function roundKey(view: {
  extension: boolean;
  table: { roundWind: number; roundNumber: number; honba: number };
  pending: { kind: string };
}): string {
  const t = view.table;
  const key = `${view.extension}-${t.roundWind}-${t.roundNumber}-${t.honba}`;
  const ended =
    view.pending.kind === 'roundEnd' || view.pending.kind === 'yame' || view.pending.kind === 'gameEnd';
  return ended ? `end:${key}` : key;
}

/** 前の盤面（prev）と今の盤面（next）が同じ局か。局の途中から終わりへ移ったときも同じ局とみなす */
export function sameRound(prev: string, next: string): boolean {
  return prev === next || (prev !== '' && !prev.startsWith('end:') && next.startsWith('end:'));
}

/** 0〜1 の進み具合の曲線（出だしが速く、なめらかに止まる） */
export function easeOut(p: number): number {
  const x = Math.min(1, Math.max(0, p));
  return 1 - Math.pow(1 - x, 3);
}
