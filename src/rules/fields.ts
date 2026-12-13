import type { RuleConfig } from './types';

/**
 * ルール設定画面の項目と値の範囲。画面の表示と、読み込んだ JSON の値の検査の両方に使う。
 * path は RuleConfig 内の位置（'extension.targetPoints' など）。
 */
export type RuleField =
  | { kind: 'bool'; path: string; label: string; help?: string; only?: 3 | 4 }
  | {
      kind: 'int';
      path: string;
      label: string;
      min: number;
      max: number;
      step: number;
      unit?: string;
      help?: string;
      only?: 3 | 4;
    }
  | {
      kind: 'select';
      path: string;
      label: string;
      options: { value: string; label: string }[];
      help?: string;
    }
  | { kind: 'uma'; path: 'uma'; label: string; min: number; max: number };

/** 持ち時間の範囲（秒） */
export const TIME_LIMIT = { perTurn: { min: 3, max: 60 }, bank: { min: 0, max: 300 } } as const;

export interface RuleSection {
  title: string;
  fields: RuleField[];
}

export const RULE_SECTIONS: RuleSection[] = [
  {
    title: '対局',
    fields: [
      {
        kind: 'select',
        path: 'length',
        label: '長さ',
        options: [
          { value: 'tonpuu', label: '東風戦' },
          { value: 'hanchan', label: '半荘戦' },
        ],
      },
      {
        kind: 'int',
        path: 'startingPoints',
        label: '配給原点',
        min: 1000,
        max: 200000,
        step: 1000,
        unit: '点',
      },
      { kind: 'int', path: 'returnPoints', label: '返し点', min: 1000, max: 200000, step: 1000, unit: '点' },
      { kind: 'uma', path: 'uma', label: 'ウマ（千点単位、1位から）', min: -100, max: 100 },
      {
        kind: 'bool',
        path: 'extension.enabled',
        label: '延長戦（西入・北入）',
        help: '誰も目標点に届かなければ延長する',
      },
      {
        kind: 'int',
        path: 'extension.targetPoints',
        label: '延長戦の目標点',
        min: 0,
        max: 200000,
        step: 1000,
        unit: '点',
      },
      { kind: 'bool', path: 'tobi', label: 'トビ終了', help: '0点未満になったら終了（ちょうど0点は続行）' },
      { kind: 'bool', path: 'tenpaiRenchan', label: 'テンパイ連荘', help: '流局時に親がテンパイなら連荘' },
      { kind: 'bool', path: 'agariYame', label: 'アガリやめ' },
      { kind: 'bool', path: 'tenpaiYame', label: 'テンパイやめ' },
    ],
  },
  {
    title: 'ドラと役',
    fields: [
      {
        kind: 'int',
        path: 'redFives.m',
        label: '赤五萬の枚数',
        min: 0,
        max: 2,
        step: 1,
        unit: '枚',
        only: 4,
      },
      { kind: 'int', path: 'redFives.p', label: '赤五筒の枚数', min: 0, max: 2, step: 1, unit: '枚' },
      { kind: 'int', path: 'redFives.s', label: '赤五索の枚数', min: 0, max: 2, step: 1, unit: '枚' },
      { kind: 'bool', path: 'uraDora', label: '裏ドラ' },
      { kind: 'bool', path: 'kanDora', label: '槓ドラ' },
      { kind: 'bool', path: 'kanUra', label: '槓裏' },
      {
        kind: 'select',
        path: 'openKanDoraTiming',
        label: '明槓・加槓の槓ドラ',
        options: [
          { value: 'afterDiscard', label: '打牌後にめくる' },
          { value: 'immediate', label: 'すぐめくる' },
        ],
      },
      { kind: 'int', path: 'minHan', label: '翻縛り', min: 1, max: 4, step: 1, unit: '翻' },
      { kind: 'bool', path: 'kuitan', label: '喰いタン' },
      { kind: 'bool', path: 'atozuke', label: '後付け' },
      { kind: 'bool', path: 'kuikae', label: '喰い替え', help: 'オフなら同じ牌・筋の牌を鳴いてすぐ切れない' },
      { kind: 'bool', path: 'ippatsu', label: '一発' },
      { kind: 'bool', path: 'kiriageMangan', label: '切り上げ満貫' },
      { kind: 'bool', path: 'kazoeYakuman', label: '数え役満' },
      { kind: 'bool', path: 'nagashiMangan', label: '流し満貫' },
      { kind: 'bool', path: 'multipleYakuman', label: '役満の複合' },
      {
        kind: 'bool',
        path: 'doubleYakumanHands',
        label: '単独ダブル役満',
        help: '四暗刻単騎・国士無双十三面・純正九蓮宝燈・大四喜',
      },
      { kind: 'bool', path: 'kokushiChankanOnAnkan', label: '暗槓への国士無双の槍槓' },
      { kind: 'bool', path: 'pao.daisangen', label: '大三元の責任払い' },
      { kind: 'bool', path: 'pao.daisuushii', label: '大四喜の責任払い' },
      { kind: 'bool', path: 'furitenRiichi', label: 'フリテン立直' },
    ],
  },
  {
    title: '点数のやり取り',
    fields: [
      {
        kind: 'int',
        path: 'honbaPoints',
        label: '積み棒1本の点（ロン）',
        min: 0,
        max: 3000,
        step: 300,
        unit: '点',
        only: 4,
        help: 'ツモは3人で割る',
      },
      {
        kind: 'int',
        path: 'honbaPoints',
        label: '積み棒1本の点（ロン）',
        min: 0,
        max: 2000,
        step: 200,
        unit: '点',
        only: 3,
        help: 'ツモは2人で割る',
      },
      {
        kind: 'int',
        path: 'notenPenaltyTotal',
        label: 'ノーテン罰符（合計）',
        min: 0,
        max: 12000,
        step: 600,
        unit: '点',
        only: 4,
      },
      {
        kind: 'int',
        path: 'notenPenaltyTotal',
        label: 'ノーテン罰符（合計）',
        min: 0,
        max: 12000,
        step: 200,
        unit: '点',
        only: 3,
      },
      {
        kind: 'bool',
        path: 'keishikiTenpai',
        label: '形式テンパイ',
        help: '役がなくても形がテンパイなら認める',
      },
      { kind: 'bool', path: 'multiRon.double', label: 'ダブロン', help: 'オフなら頭ハネ' },
      {
        kind: 'select',
        path: 'multiRon.triple',
        label: '3人同時のロン',
        options: [
          { value: 'abortiveDraw', label: '流局（三家和）' },
          { value: 'allWin', label: '全員の和了' },
          { value: 'headBump', label: '頭ハネ' },
        ],
      },
      {
        kind: 'bool',
        path: 'sanma.tsumoLoss',
        label: 'ツモ損',
        only: 3,
        help: 'オフなら北家の分を2人で折半',
      },
    ],
  },
  {
    title: '途中流局',
    fields: [
      { kind: 'bool', path: 'abortiveDraws.kyuushu', label: '九種九牌' },
      { kind: 'bool', path: 'abortiveDraws.suukaikan', label: '四槓散了' },
      { kind: 'bool', path: 'abortiveDraws.suufon', label: '四風連打', only: 4 },
      { kind: 'bool', path: 'abortiveDraws.suuchaRiichi', label: '四家立直', only: 4 },
    ],
  },
  {
    title: '三人麻雀',
    fields: [{ kind: 'bool', path: 'sanma.kita', label: '北抜き', only: 3, help: 'オフなら北は普通の牌' }],
  },
];

export function fieldsFor(players: 3 | 4): RuleSection[] {
  return RULE_SECTIONS.map((s) => ({
    ...s,
    fields: s.fields.filter((f) => !('only' in f) || f.only === undefined || f.only === players),
  })).filter((s) => s.fields.length > 0);
}

export function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const key of path.split('.')) {
    if (typeof cur !== 'object' || cur === null || !Object.hasOwn(cur, key)) return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

/** 値を書き換えた新しいルールを返す（元は変更しない） */
export function setPath(rules: RuleConfig, path: string, value: unknown): RuleConfig {
  // Svelte の Proxy でも複製できるよう JSON で複製する（RuleConfig は JSON で表せる値だけ）
  const next = JSON.parse(JSON.stringify(rules)) as Record<string, unknown>;
  const keys = path.split('.');
  let cur = next;
  for (const key of keys.slice(0, -1)) {
    const child = cur[key];
    if (typeof child !== 'object' || child === null) throw new Error(`ルールの項目がない: ${path}`);
    cur = child as Record<string, unknown>;
  }
  const last = keys.at(-1)!;
  if (!Object.hasOwn(cur, last)) throw new Error(`ルールの項目がない: ${path}`);
  cur[last] = value;
  return next as unknown as RuleConfig;
}

/** 値の範囲の検査。問題ごとに日本語の説明を返す（空なら問題なし） */
export function rangeErrors(rules: RuleConfig): string[] {
  const errors: string[] = [];
  for (const section of fieldsFor(rules.players)) {
    for (const f of section.fields) {
      const v = getPath(rules, f.path);
      if (f.kind === 'int') {
        if (
          typeof v !== 'number' ||
          !Number.isInteger(v) ||
          v < f.min ||
          v > f.max ||
          (v - f.min) % f.step !== 0
        ) {
          errors.push(`${f.label}は ${f.min}〜${f.max} の範囲で ${f.step} 刻みにしてください`);
        }
      } else if (f.kind === 'select') {
        if (!f.options.some((o) => o.value === v)) errors.push(`${f.label}の値が正しくありません`);
      } else if (f.kind === 'uma') {
        if (
          !Array.isArray(v) ||
          v.length !== rules.players ||
          v.some((x) => typeof x !== 'number' || !Number.isInteger(x) || x < f.min || x > f.max)
        ) {
          errors.push(`${f.label}は人数分の整数（${f.min}〜${f.max}）にしてください`);
        }
      }
    }
  }
  if (rules.players === 3 && rules.redFives.m !== 0)
    errors.push('三人麻雀に五萬はないため、赤五萬は0枚にしてください');
  if (rules.schemaVersion !== 1) errors.push('対応していない形式です');
  if (rules.rinshanCount !== (rules.players === 3 ? 8 : 4)) errors.push('嶺上牌の枚数が人数と合いません');
  if ((rules.players === 3) !== (rules.sanma !== null)) errors.push('三人麻雀の設定が人数と合いません');
  const t = rules.timeLimit;
  if (t !== null) {
    const ok = (v: number, min: number, max: number) => Number.isInteger(v) && v >= min && v <= max;
    if (!ok(t.perTurnSec, TIME_LIMIT.perTurn.min, TIME_LIMIT.perTurn.max))
      errors.push(`1手の持ち時間は ${TIME_LIMIT.perTurn.min}〜${TIME_LIMIT.perTurn.max} 秒にしてください`);
    if (!ok(t.bankSec, TIME_LIMIT.bank.min, TIME_LIMIT.bank.max))
      errors.push(`追加の持ち時間は ${TIME_LIMIT.bank.min}〜${TIME_LIMIT.bank.max} 秒にしてください`);
  }
  if (rules.openRiichi) errors.push('オープン立直には対応していません');
  return errors;
}
