/**
 * タイトル画面の役満が次の役満に替わる動き: 牌が 1 枚ずつ、列の軸のまわりを後ろへ 1 回転する。
 * 裏を向いた瞬間に表の絵を替える。ひとりでに替わるときは手前から、押されたときは押された牌から両側へ順に回る。
 */
import { HAND_SIZE } from './stage';

/** 回る速さ: 1 枚の回転の長さと、隣の牌が動き始めるまでの遅れ（ミリ秒）。snap は 1 より小さいほど出足が速い */
export interface Pace {
  each: number;
  delay: number;
  snap: number;
}
/** ひとりでに替わるとき */
export const AUTO: Pace = { each: 1150, delay: 85, snap: 1 };
/** 押されて替わるとき */
export const TAP: Pace = { each: 760, delay: 42, snap: 0.72 };
/** 回り終えてから、次にひとりでに替わるまで（ミリ秒） */
export const REST = 6500;

const smooth = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);

/** 1 枚の 1 回転: 回り始める時刻と、替える表の絵 */
interface Flip<T> {
  at: number;
  pace: Pace;
  face: T;
}

/** 14 枚それぞれの回転の予定。T は表の絵。時刻は呼ぶ側の時計のミリ秒 */
export class Turns<T> {
  private flips: Flip<T>[][] = Array.from({ length: HAND_SIZE }, () => []);
  /** 予定した回転がすべて終わる時刻 */
  end = 0;

  /**
   * faces（手前から）の役満に替える。from 枚目から両側へ順に回り始める。
   * 回っている牌は、回り終えてから続けて回る。まだ回り始めていない牌は、回り始める時刻はそのままで絵だけを差し替える
   */
  start(faces: readonly T[], from: number, pace: Pace, now: number): void {
    this.flips = this.flips.map((flips, i) => {
      const turning = flips.filter((f) => f.at <= now);
      const waiting = flips[turning.length];
      const free = turning.reduce((_, f) => f.at + f.pace.each, now);
      const at = Math.max(free, now + Math.abs(i - from) * pace.delay);
      return [...turning, { at: Math.min(at, waiting?.at ?? at), pace, face: faces[i]! }];
    });
    this.end = Math.max(...this.flips.map((flips) => flips.at(-1)!).map((f) => f.at + f.pace.each));
  }

  /** 時刻 now での牌ごとの回転（0 以上 1 未満。0.5 で真裏）を返す。裏を向いた牌の新しい絵を show に渡す */
  step(now: number, show: (i: number, face: T) => void): number[] {
    return this.flips.map((flips, i) => {
      for (;;) {
        const f = flips[0];
        if (!f || f.at > now) return 0;
        const turned = smooth(Math.min(1, (now - f.at) / f.pace.each) ** f.pace.snap);
        if (turned >= 0.5) show(i, f.face);
        if (turned < 1) return turned;
        flips.shift();
      }
    });
  }

  /** これから出す絵 */
  *pending(): Generator<T> {
    for (const flips of this.flips) for (const f of flips) yield f.face;
  }
}
