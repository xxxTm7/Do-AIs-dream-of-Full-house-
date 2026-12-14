import { createRng } from '../engine/rng';

/**
 * 席ごとの AI 用シード。ゲームシードから派生させるが、AI にはゲームシードそのもの
 * （山を復元できる情報）を渡さないよう、ハッシュした値だけを渡す。
 */
export function aiSeatSeed(gameSeed: string, seat: number): string {
  const rng = createRng(`${gameSeed}|ai|${seat}`);
  let hex = '';
  for (let i = 0; i < 4; i++) hex += rng.nextU32().toString(16).padStart(8, '0');
  return hex;
}
