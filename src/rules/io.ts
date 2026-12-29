import { STANDARD_3P, STANDARD_4P } from './presets';
import type { RuleConfig } from './types';
import { checkRules, isPlainObject, overlay } from './validate';

export const RULES_FILE_FORMAT = 'daidfh-rules';
/** 読み込む JSON の上限 */
export const MAX_RULES_JSON_BYTES = 64 * 1024;

export interface RulePreset {
  id: string;
  name: string;
  rules: Readonly<RuleConfig>;
}

/** 画面に出すプリセット。名前に他社サービス名は使わない */
export const PRESETS: readonly RulePreset[] = [
  { id: 'standard-4p', name: '標準ルール（四人）', rules: STANDARD_4P },
  { id: 'standard-3p', name: '標準ルール（三人）', rules: STANDARD_3P },
  {
    id: 'plain-4p',
    name: '赤なし・一発裏なし（四人）',
    rules: Object.freeze<RuleConfig>({
      ...structuredClone(STANDARD_4P),
      redFives: { m: 0, p: 0, s: 0 },
      ippatsu: false,
      uraDora: false,
      kanUra: false,
    }),
  },
];

export function exportRulesJson(rules: RuleConfig): string {
  return JSON.stringify({ format: RULES_FILE_FORMAT, version: 1, rules }, null, 2);
}

/** ルールの JSON を読む。ルール本体だけの JSON も受け付ける */
export function importRulesJson(
  text: string,
): { rules: RuleConfig; errors: [] } | { rules: null; errors: string[] } {
  if (new TextEncoder().encode(text).length > MAX_RULES_JSON_BYTES) {
    return { rules: null, errors: ['ファイルが大きすぎます（64KB まで）'] };
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { rules: null, errors: ['JSON として読めません'] };
  }
  if (isPlainObject(data) && data['format'] === RULES_FILE_FORMAT) {
    if (data['version'] !== 1) return { rules: null, errors: ['対応していない版のファイルです'] };
    return checkRules(fillMissing(data['rules']));
  }
  return checkRules(data);
}

/** ルールの項目が増える前の版で書き出したファイルも読めるよう、足りない項目を標準の値で補う */
function fillMissing(rules: unknown): unknown {
  if (!isPlainObject(rules)) return rules;
  return overlay(rules['players'] === 3 ? STANDARD_3P : STANDARD_4P, rules);
}
