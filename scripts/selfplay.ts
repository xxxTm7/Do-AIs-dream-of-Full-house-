/**
 * AI 同士の自動対局。例外・不変条件違反・牌譜の再現性を検査し、成績を集計する。
 *
 *   npm run selfplay -- --games 1000 --players 4 --length tonpuu --levels beginner,beginner,beginner,beginner
 *
 * 席ごとの難易度は対局ごとに席を回して偏りを消す（--rotate、既定で有効）。
 *
 * 難易度に miai を書くと Miai（Mikiri の WebAssembly 版）が打つ。advanced は従来の上級 AI（Miai の代打ち）。
 * モデルは npm run miai:fetch が .cache/miai/ に置いたものを使う（--miai-model で変えられる）。
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { AI_LEVELS, type AiLevel } from '../src/ai/types';
import { newGame } from '../src/engine/game';
import { checkInvariants } from '../src/engine/invariants';
import { replay } from '../src/engine/paifu';
import type { GameState, Seat } from '../src/engine/state';
import { STANDARD_3P, STANDARD_4P } from '../src/rules/presets';
import type { RuleConfig } from '../src/rules/types';
import { LocalAiPlayer } from '../src/runner/local-ai';
import { GameRunner } from '../src/runner/runner';
import { aiSeatSeed } from '../src/runner/seed';
import { MiaiPool } from '../src/ai/miai/engine';
import type { MikiriFactory } from '../src/ai/miai/host';
import { InProcessBackend } from '../src/ai/miai/in-process';
import { MiaiPlayer } from '../src/runner/miai-ai';
import type { Player } from '../src/runner/player';

const { values } = parseArgs({
  options: {
    games: { type: 'string', default: '200' },
    players: { type: 'string', default: '4' },
    length: { type: 'string', default: 'tonpuu' },
    levels: { type: 'string' },
    seed: { type: 'string', default: 'selfplay' },
    rotate: { type: 'boolean', default: true },
    'no-rotate': { type: 'boolean', default: false },
    'check-every': { type: 'string', default: '1' },
    'miai-model': { type: 'string' },
  },
});

const players = Number(values.players);
if (players !== 3 && players !== 4) throw new Error('--players は 3 か 4');
const base = players === 3 ? STANDARD_3P : STANDARD_4P;
const length = values.length === 'hanchan' ? 'hanchan' : 'tonpuu';
const rules: RuleConfig = { ...base, length };
const games = Number(values.games);
type SeatKind = AiLevel | 'miai';
const levels = (values.levels ?? Array(players).fill('beginner').join(',')).split(',') as SeatKind[];
if (levels.length !== players || levels.some((l) => l !== 'miai' && !AI_LEVELS.includes(l))) {
  throw new Error(`--levels は ${players} 個の ${AI_LEVELS.join('|')}|miai`);
}
const useMiai = levels.includes('miai');
const miaiBytes = useMiai
  ? new Uint8Array(readFileSync(values['miai-model'] ?? `.cache/miai/riichi-${players}p-2612.safetensors`))
  : null;
const miaiFactory = useMiai
  ? ((await import('../vendor/mikiri/mikiri.mjs')).default as unknown as MikiriFactory)
  : null;
const miaiBackend = miaiFactory ? new InProcessBackend(miaiFactory) : null;
let miaiFallbacks = 0;
const rotate = values.rotate && !values['no-rotate'];
const checkEvery = Number(values['check-every']);

interface Stats {
  games: number;
  rankSum: number;
  rankSqSum: number;
  ranks: number[];
  points: number;
  wins: number;
  dealIns: number;
  riichi: number;
  calls: number;
  rounds: number;
}
const byLevel = new Map<SeatKind, Stats>();
const statOf = (l: SeatKind): Stats => {
  let s = byLevel.get(l);
  if (!s) {
    s = {
      games: 0,
      rankSum: 0,
      rankSqSum: 0,
      ranks: new Array(players).fill(0),
      points: 0,
      wins: 0,
      dealIns: 0,
      riichi: 0,
      calls: 0,
      rounds: 0,
    };
    byLevel.set(l, s);
  }
  return s;
};

let rounds = 0;
let draws = 0;
let errors = 0;
let decisions = 0;
let cutoffs = 0;
const t0 = performance.now();

for (let g = 0; g < games; g++) {
  const seed = `${values.seed}-${g}`;
  const shift = rotate ? g % players : 0;
  const seatLevel = (seat: number): SeatKind => levels[(seat + shift) % players]!;
  let n = 0;
  // 対局ごとにモデルを読み直す（同じバイト列から。約0.3秒）
  const pool =
    miaiBackend && miaiBytes ? new MiaiPool([miaiBackend], () => Promise.resolve(miaiBytes)) : null;
  const seatPlayers: Player[] = Array.from({ length: players }, (_, seat) => {
    const l = seatLevel(seat);
    const s = aiSeatSeed(seed, seat);
    if (l !== 'miai') return new LocalAiPlayer(l, s);
    return new MiaiPlayer(seat as Seat, rules, pool!, new LocalAiPlayer('advanced', s));
  });
  const runner = new GameRunner(newGame(rules, seed), {
    players: seatPlayers,
    onApplied: ({ state, action }) => {
      if (action.by !== 'system') decisions++;
      if (++n % checkEvery === 0) checkInvariants(state);
    },
  });
  let final: GameState;
  try {
    final = await runner.run();
    checkInvariants(final);
    const replayed = replay(runner.paifu());
    if (JSON.stringify(replayed) !== JSON.stringify(final)) throw new Error('牌譜の再生結果が一致しない');
  } catch (e) {
    errors++;
    console.error(`[${seed}] ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
    continue;
  }
  cutoffs += runner.notes.filter((x) => x.text.includes('打ち切り')).length;
  miaiFallbacks += runner.notes.filter((x) => x.text.includes('代打ち')).length;
  for (const note of runner.notes)
    if (note.text.includes('代打ち') || note.text.includes('不正'))
      console.error(`[${seed}] #${note.index} 席${note.seat}: ${note.text}`);
  console.error(`対局 ${g + 1}/${games} 終了（${((performance.now() - t0) / 1000).toFixed(0)}s）`);
  if (final.pending.kind !== 'gameEnd') throw new Error('終局していない');

  for (const st of final.pending.result.standings) {
    const s = statOf(seatLevel(st.seat));
    s.games++;
    s.rankSum += st.rank + 1;
    s.rankSqSum += (st.rank + 1) ** 2;
    s.ranks[st.rank]!++;
    s.points += st.points;
  }
  for (const h of final.history) {
    rounds++;
    for (let seat = 0; seat < players; seat++) statOf(seatLevel(seat)).rounds++;
    if (h.result.type === 'draw') {
      draws++;
      continue;
    }
    for (const w of h.result.wins) {
      statOf(seatLevel(w.winner)).wins++;
      if (w.loser !== null) statOf(seatLevel(w.loser)).dealIns++;
    }
  }
  for (const a of runner.actions) {
    if (a.by === 'system') continue;
    const l = seatLevel(a.by);
    if (a.act.type === 'discard' && a.act.riichi) statOf(l).riichi++;
    if (a.act.type === 'pon' || a.act.type === 'chi' || a.act.type === 'minkan') statOf(l).calls++;
  }
}

const sec = (performance.now() - t0) / 1000;
const pct = (x: number, d: number) => (d === 0 ? '-' : `${((100 * x) / d).toFixed(1)}%`);
console.log(`ルール: ${players}人 ${length}  対局: ${games}  局: ${rounds}  流局率: ${pct(draws, rounds)}`);
console.log(
  `エラー: ${errors}  思考打ち切り: ${cutoffs}/${decisions}  所要: ${sec.toFixed(1)}s（${((1000 * sec) / Math.max(1, decisions)).toFixed(3)}ms/判断）`,
);
if (useMiai) console.log(`Miai の代打ち: ${miaiFallbacks}`);
console.log('難易度  対局  平均順位（95%区間）  順位分布  平均pt  和了率  放銃率  立直/局  副露/局');
for (const [l, s] of byLevel) {
  console.log(
    [
      l.padEnd(12),
      String(s.games).padStart(5),
      `${(s.rankSum / s.games).toFixed(3)}±${(1.96 * Math.sqrt(Math.max(0, s.rankSqSum / s.games - (s.rankSum / s.games) ** 2) / s.games)).toFixed(3)}`,
      s.ranks.map((r) => pct(r, s.games)).join('/'),
      (s.points / s.games).toFixed(1).padStart(6),
      pct(s.wins, s.rounds),
      pct(s.dealIns, s.rounds),
      (s.riichi / s.rounds).toFixed(2),
      (s.calls / s.rounds).toFixed(2),
    ].join('  '),
  );
}
if (errors > 0) process.exit(1);
