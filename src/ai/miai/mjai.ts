/**
 * 対局のイベント・行動と MJAI 形式の相互変換（Miai の推論エンジン Mikiri との受け渡し用）。
 *
 * 席番号はそのまま MJAI の席番号として使う（席 0 が起家）。
 * Mikiri は 1 席の視点のイベント列を受け取り、その席の行動の候補を確率の高い順に返す。
 */
import type { GameEvent, PlayerAction } from '../../engine/actions';
import type { Meld } from '../../engine/meld';
import type { ClaimSource, Seat, TableState } from '../../engine/state';
import type { PlayerView } from '../../engine/view';
import {
  isRed,
  kindOf,
  numberOf,
  suitOf,
  tileId,
  type RedFiveCounts,
  type TileId,
  type TileKind,
} from '../../engine/tile';

/** MJAI のイベント。Mikiri が読む項目だけを持つ */
export type MjaiEvent =
  | { type: 'start_game' }
  | {
      type: 'start_kyoku';
      bakaze: string;
      dora_marker: string;
      kyoku: number;
      honba: number;
      kyotaku: number;
      oya: number;
      scores: number[];
      tehais: string[][];
    }
  | { type: 'tsumo'; actor: number; pai: string }
  | { type: 'dahai'; actor: number; pai: string; tsumogiri: boolean }
  | { type: 'reach'; actor: number }
  | { type: 'reach_accepted'; actor: number }
  | { type: 'chi' | 'pon' | 'daiminkan'; actor: number; target: number; pai: string; consumed: string[] }
  | { type: 'ankan'; actor: number; consumed: string[] }
  | { type: 'kakan'; actor: number; pai: string; consumed: string[] }
  | { type: 'kita'; actor: number; pai: string }
  | { type: 'dora'; dora_marker: string };

/** Mikiri が返す行動（候補）。reach_dahai は立直と打牌をまとめたもの */
export type MjaiAction =
  | { type: 'none' }
  | { type: 'dahai' | 'reach_dahai'; actor: number; pai: string; tsumogiri: boolean }
  | { type: 'reach'; actor: number }
  | { type: 'hora'; actor: number; target: number; pai: string }
  | { type: 'chi' | 'pon' | 'daiminkan'; actor: number; target: number; pai: string; consumed: string[] }
  | { type: 'ankan'; actor: number; consumed: string[] }
  | { type: 'kakan'; actor: number; pai: string; consumed: string[] }
  | { type: 'kita'; actor: number; pai: string }
  | { type: 'ryukyoku'; actor: number; reason: string };

export interface MjaiCandidate {
  action_id: number;
  prob: number;
  logit: number;
  label: string;
  mjai: MjaiAction;
}

/** Mikiri の feed / probe の結果。outcome 付きで呼ぶと推定値の項目が増える */
export interface MjaiResult {
  acted: boolean;
  frames_consumed: number;
  chosen_action: number;
  reply: MjaiAction | null;
  top_k: MjaiCandidate[];
  [key: string]: unknown;
}

const HONORS = ['E', 'S', 'W', 'N', 'P', 'F', 'C'] as const;
const WINDS = ['E', 'S', 'W', 'N'] as const;

/** 牌を MJAI の表記にする（赤5は 5mr など） */
export function mjaiTile(id: TileId, red: RedFiveCounts): string {
  const k = kindOf(id);
  const n = numberOf(k);
  const suit = suitOf(k);
  if (suit === 'z') return HONORS[n - 1]!;
  return `${n}${suit}${isRed(id, red) ? 'r' : ''}`;
}

/** MJAI の表記を牌の種類と赤かどうかに分ける */
export function parseMjaiTile(pai: string): { kind: TileKind; red: boolean } | null {
  const h = HONORS.indexOf(pai as (typeof HONORS)[number]);
  if (h >= 0) return { kind: (27 + h) as TileKind, red: false };
  const m = /^([1-9])([mps])(r?)$/.exec(pai);
  if (!m) return null;
  const base = { m: 0, p: 9, s: 18 }[m[2] as 'm' | 'p' | 's'];
  return { kind: (base + Number(m[1]) - 1) as TileKind, red: m[3] === 'r' };
}

/** 種類だけ分かる牌（暗槓の4枚など）を、赤の枚数に合わせて表記する */
function kindTiles(kind: TileKind, count: number, red: RedFiveCounts): string[] {
  return Array.from({ length: count }, (_, copy) => mjaiTile(tileId(kind, copy), red));
}

function sameTile(id: TileId, pai: string, red: RedFiveCounts): boolean {
  const t = parseMjaiTile(pai);
  return t !== null && t.kind === kindOf(id) && t.red === isRed(id, red);
}

/**
 * 1 席の視点のイベント列を MJAI に変換する。局をまたいで使い、局の始まりで状態を戻す。
 * 渡すイベントは、その席向けに伏せたもの（view.ts の redactEvent）。
 */
export class MjaiConverter {
  private start: { table: TableState; dora: TileId; scores: number[] } | null = null;
  /** 槍槓・北の栄和の判断のため、宣言の時点で先に送った加槓・暗槓・北（後から来る同じイベントは送らない） */
  private declared: { seat: Seat; source: ClaimSource } | null = null;

  constructor(
    readonly seat: Seat,
    private readonly players: 3 | 4,
    private readonly red: RedFiveCounts,
  ) {}

  /** 対局の最初に送るイベント */
  gameStart(): MjaiEvent[] {
    return [{ type: 'start_game' }];
  }

  convert(ev: GameEvent): MjaiEvent[] {
    const red = this.red;
    switch (ev.type) {
      case 'roundStart':
        this.start = { table: ev.table, dora: ev.doraIndicators[0]!, scores: ev.scores };
        this.declared = null;
        return [];
      case 'deal': {
        if (ev.seat !== this.seat || !ev.hand || !this.start) return [];
        const { table, dora, scores } = this.start;
        const tehais = Array.from({ length: this.players }, (_, s) =>
          s === this.seat
            ? ev.hand!.map((t) => mjaiTile(t, red))
            : new Array<string>(ev.hand!.length).fill('?'),
        );
        return [
          {
            type: 'start_kyoku',
            bakaze: WINDS[table.roundWind]!,
            dora_marker: mjaiTile(dora, red),
            kyoku: table.roundNumber + 1,
            honba: table.honba,
            kyotaku: table.riichiSticks,
            oya: table.dealer,
            scores: [...scores],
            tehais,
          },
        ];
      }
      case 'draw':
        return [{ type: 'tsumo', actor: ev.seat, pai: ev.tile === null ? '?' : mjaiTile(ev.tile, red) }];
      case 'discard': {
        const dahai: MjaiEvent = {
          type: 'dahai',
          actor: ev.seat,
          pai: mjaiTile(ev.tile, red),
          tsumogiri: ev.tsumogiri,
        };
        return ev.riichi ? [{ type: 'reach', actor: ev.seat }, dahai] : [dahai];
      }
      case 'riichiAccepted':
        return [{ type: 'reach_accepted', actor: ev.seat }];
      case 'call': {
        const m = ev.meld;
        if ((m.type === 'kakan' || m.type === 'ankan') && this.takeDeclared(ev.seat, m.type)) return [];
        return [meldEvent(ev.seat, m, red)];
      }
      case 'kita':
        if (this.takeDeclared(ev.seat, 'kita')) return [];
        return [{ type: 'kita', actor: ev.seat, pai: 'N' }];
      case 'doraRevealed':
        return [{ type: 'dora', dora_marker: mjaiTile(ev.indicator, red) }];
      case 'roundEnd':
      case 'abortiveDraw':
      case 'gameEnd':
        return [];
    }
  }

  /**
   * 加槓・暗槓・北抜きの宣言の直後（他家の槍槓・栄和の判断の前）に呼ぶ。
   * この対局の engine はこれらのイベントを判断の後に出すが、MJAI では宣言の時点で出す。
   */
  declare(view: PlayerView): MjaiEvent[] {
    const p = view.pending;
    if (p.kind !== 'claim' || p.source === 'discard' || !view.round) return [];
    if (this.declared) return [];
    this.declared = { seat: p.from, source: p.source };
    const red = this.red;
    if (p.source === 'kita') return [{ type: 'kita', actor: p.from, pai: 'N' }];
    if (p.source === 'ankan') {
      return [{ type: 'ankan', actor: p.from, consumed: kindTiles(kindOf(p.tile), 4, red) }];
    }
    const pon = view.round.players[p.from]!.melds.find(
      (m) => m.type === 'pon' && kindOf(m.tiles[0]!) === kindOf(p.tile),
    );
    const consumed = pon ? pon.tiles.map((t) => mjaiTile(t, red)) : kindTiles(kindOf(p.tile), 3, red);
    return [{ type: 'kakan', actor: p.from, pai: mjaiTile(p.tile, red), consumed }];
  }

  private takeDeclared(seat: Seat, type: 'kakan' | 'ankan' | 'kita'): boolean {
    const d = this.declared;
    if (!d || d.seat !== seat || d.source !== type) return false;
    this.declared = null;
    return true;
  }
}

function meldEvent(seat: Seat, m: Meld, red: RedFiveCounts): MjaiEvent {
  const t = (x: TileId): string => mjaiTile(x, red);
  switch (m.type) {
    case 'chi':
    case 'pon':
    case 'minkan': {
      const consumed = m.tiles.filter((x) => x !== m.called).map(t);
      return {
        type: m.type === 'minkan' ? 'daiminkan' : m.type,
        actor: seat,
        target: m.from,
        pai: t(m.called),
        consumed,
      };
    }
    case 'kakan':
      return {
        type: 'kakan',
        actor: seat,
        pai: t(m.added),
        consumed: m.tiles.filter((x) => x !== m.added).map(t),
      };
    case 'ankan':
      return { type: 'ankan', actor: seat, consumed: m.tiles.map(t) };
  }
}

/** 鳴きの2枚が MJAI の consumed と一致するか（並びは問わない） */
function sameConsumed(tiles: readonly TileId[], consumed: readonly string[], red: RedFiveCounts): boolean {
  if (tiles.length !== consumed.length) return false;
  const rest = [...consumed];
  for (const id of tiles) {
    const i = rest.findIndex((pai) => sameTile(id, pai, red));
    if (i < 0) return false;
    rest.splice(i, 1);
  }
  return true;
}

function sameKinds(tiles: readonly TileId[], consumed: readonly string[]): boolean {
  const a = tiles.map((id) => kindOf(id)).sort((x, y) => x - y);
  const b = consumed.map((pai) => parseMjaiTile(pai)?.kind ?? -1).sort((x, y) => x - y);
  return a.length === b.length && a.every((k, i) => k === b[i]);
}

/**
 * MJAI の行動に当たる合法手を探す。なければ null。
 * 同じ種類の牌が複数あるときは、赤かどうかと、ツモ切りかどうかで選ぶ。
 */
export function matchAction(
  a: MjaiAction,
  legal: readonly PlayerAction[],
  view: PlayerView,
): PlayerAction | null {
  const red = view.rules.redFives;
  const drawn = view.round?.myDrawn ?? null;
  switch (a.type) {
    case 'none':
      return legal.find((x) => x.type === 'pass') ?? null;
    case 'dahai':
    case 'reach_dahai': {
      const riichi = a.type === 'reach_dahai';
      const cands = legal.filter(
        (x): x is Extract<PlayerAction, { type: 'discard' }> =>
          x.type === 'discard' && (x.riichi === true) === riichi && sameTile(x.tile, a.pai, red),
      );
      if (cands.length === 0) return null;
      const byDrawn = cands.find((x) => (x.tile === drawn) === a.tsumogiri);
      return byDrawn ?? cands[0]!;
    }
    case 'reach':
      return null;
    case 'hora':
      return legal.find((x) => (a.target === a.actor ? x.type === 'tsumo' : x.type === 'ron')) ?? null;
    case 'chi':
    case 'pon':
      // 赤まで一致するものを優先し、なければ種類だけで合わせる
      return (
        legal.find((x) => x.type === a.type && sameConsumed(x.tiles, a.consumed, red)) ??
        legal.find((x) => x.type === a.type && sameKinds(x.tiles, a.consumed)) ??
        null
      );
    case 'daiminkan':
      return legal.find((x) => x.type === 'minkan') ?? null;
    case 'ankan': {
      const t = parseMjaiTile(a.consumed[0] ?? '');
      return (t && legal.find((x) => x.type === 'ankan' && x.kind === t.kind)) || null;
    }
    case 'kakan': {
      const t = parseMjaiTile(a.pai);
      return (t && legal.find((x) => x.type === 'kakan' && kindOf(x.tile) === t.kind)) || null;
    }
    case 'kita':
      return legal.find((x) => x.type === 'kita') ?? null;
    case 'ryukyoku':
      return legal.find((x) => x.type === 'kyuushu') ?? null;
  }
}

/** 候補を確率の高い順に見て、最初に合法手と一致したもの */
export function chooseAction(
  candidates: readonly MjaiCandidate[],
  legal: readonly PlayerAction[],
  view: PlayerView,
): { action: PlayerAction; rank: number } | null {
  for (let i = 0; i < candidates.length; i++) {
    const action = matchAction(candidates[i]!.mjai, legal, view);
    if (action) return { action, rank: i };
  }
  return null;
}

/**
 * こちらの行動を MJAI の行動にする（matchAction の逆）。牌譜の検討で、実際の行動を Miai の候補と比べるのに使う。
 * アガリやめなど MJAI にない行動は null
 */
export function actionToMjai(act: PlayerAction, view: PlayerView): MjaiAction | null {
  const red = view.rules.redFives;
  const me = view.seat;
  const t = (x: TileId): string => mjaiTile(x, red);
  const p = view.pending;
  const claim = p.kind === 'claim' ? p : null;
  switch (act.type) {
    case 'discard':
      return {
        type: act.riichi ? 'reach_dahai' : 'dahai',
        actor: me,
        pai: t(act.tile),
        tsumogiri: act.tile === (view.round?.myDrawn ?? null),
      };
    case 'tsumo':
      return {
        type: 'hora',
        actor: me,
        target: me,
        pai: view.round?.myDrawn != null ? t(view.round.myDrawn) : '?',
      };
    case 'ron':
      return claim ? { type: 'hora', actor: me, target: claim.from, pai: t(claim.tile) } : null;
    case 'chi':
    case 'pon':
      return claim
        ? { type: act.type, actor: me, target: claim.from, pai: t(claim.tile), consumed: act.tiles.map(t) }
        : null;
    case 'minkan': {
      if (!claim || !view.round) return null;
      const used = view.round.myHand.filter((x) => kindOf(x) === kindOf(claim.tile)).slice(0, 3);
      return { type: 'daiminkan', actor: me, target: claim.from, pai: t(claim.tile), consumed: used.map(t) };
    }
    case 'ankan':
      return { type: 'ankan', actor: me, consumed: kindTiles(act.kind, 4, red) };
    case 'kakan': {
      const pon = view.round?.players[me]?.melds.find(
        (m) => m.type === 'pon' && kindOf(m.tiles[0]!) === kindOf(act.tile),
      );
      return { type: 'kakan', actor: me, pai: t(act.tile), consumed: pon ? pon.tiles.map(t) : [] };
    }
    case 'kita':
      return { type: 'kita', actor: me, pai: 'N' };
    case 'kyuushu':
      return { type: 'ryukyoku', actor: me, reason: 'kyuushu' };
    case 'pass':
      return { type: 'none' };
    case 'yame':
    case 'continue':
      return null;
  }
}
