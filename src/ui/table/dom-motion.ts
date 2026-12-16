/**
 * 平面の卓（DOM）で牌を動かす。動きは board-motion.ts が卓の論理座標で決めたものを使い、
 * 各牌の要素を Web Animations で「動き始めの位置から今の位置へ」戻す（FLIP）。
 *
 * モーションブラーは、Board.svelte に置いた SVG のぼかし（向きのある feGaussianBlur）を
 * 動きの向きに合わせて選び、速い出だしほど強く掛ける。要素の座標で掛かるので、席の向きによらず動きの向きに沿う。
 */
import type { Motion } from './board-motion';
import type { TileSpec } from './gl/collect';

const LAYER_DEG = [0, -90, 180, 90] as const;
/** CSS の ease-out-cubic（scene.ts の easeOut と同じ曲線） */
const EASE = 'cubic-bezier(0.33, 1, 0.68, 1)';

function layerDeg(el: HTMLElement): number {
  const layer = el.closest('.layer');
  const pos = Number(/\bpos(\d)\b/.exec(layer?.className ?? '')?.[1] ?? 0);
  return LAYER_DEG[pos as 0 | 1 | 2 | 3] ?? 0;
}

const norm = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** ぼかしの向き（要素の座標で x・y・斜め）と強さ（1〜3） */
export function blurId(lx: number, ly: number, level: number): string {
  const ax = Math.abs(lx);
  const ay = Math.abs(ly);
  const dir = ax > ay * 2 ? 'x' : ay > ax * 2 ? 'y' : 'd';
  return `url(#mb-${dir}${level})`;
}

export function animateDom(
  motions: readonly Motion[],
  specs: readonly TileSpec[],
  els: readonly HTMLElement[],
  opts: { filters: boolean },
): void {
  const index = new Map<string, number>();
  specs.forEach((t, i) => t.key && index.set(t.key, i));
  for (const m of motions) {
    const i = index.get(m.key);
    if (i === undefined) continue;
    const el = els[i]!;
    const to = specs[i]!;
    const from = m.from;
    for (const a of el.getAnimations()) a.cancel();
    if (m.kind === 'flip') {
      // 新ドラ: 横に細い帯から表へ開く
      el.animate(
        [
          { transform: 'scaleX(0.05)', filter: opts.filters && m.blur ? 'url(#mb-x2)' : 'none' },
          { transform: 'none', filter: 'none' },
        ],
        {
          duration: m.duration,
          easing: EASE,
        },
      );
      continue;
    }
    if (m.kind === 'draw') {
      el.animate(
        [
          { opacity: 0, transform: 'scale(1.25)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: m.duration, easing: EASE },
      );
      continue;
    }
    // 卓の座標の差を、席のレイヤーの中の座標に戻す（レイヤーの回転の逆）
    const deg = layerDeg(el);
    const t = (-deg * Math.PI) / 180;
    const dx = from.x - to.x;
    const dy = from.y - to.y;
    const lx = dx * Math.cos(t) - dy * Math.sin(t);
    const ly = dx * Math.sin(t) + dy * Math.cos(t);
    const rot = norm(from.rot - to.rot);
    const scale = to.w > 0 ? from.w / to.w : 1;
    // 倒牌: 立てていた牌を外側の辺を軸に倒す（真上から見ると、細い帯から牌の面に広がる）
    const topple = m.kind === 'reveal' && from.standing;
    const start = `translate(${lx}px, ${ly}px) rotate(${rot}deg) scale(${scale})${topple ? ' scaleY(0.2)' : ''}`;
    const dist = Math.hypot(lx, ly);
    const blur = opts.filters && m.blur && (dist > 12 || topple);
    const fx = (level: number) => (topple ? `url(#mb-y${level})` : blurId(lx, ly, level));
    const frames: Keyframe[] = blur
      ? [
          { transform: start, filter: fx(3), offset: 0 },
          { filter: fx(2), offset: 0.3 },
          { filter: fx(1), offset: 0.6 },
          { transform: 'none', filter: 'none', offset: 1 },
        ]
      : [{ transform: start }, { transform: 'none' }];
    if (topple) for (const f of frames) f.transformOrigin = '50% 100%';
    el.animate(frames, { duration: m.duration, delay: m.delay, easing: EASE, fill: 'backwards' });
  }
}
