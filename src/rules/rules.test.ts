import { describe, expect, it } from 'vitest';
import { fieldsFor, getPath, rangeErrors, setPath } from './fields';
import { exportRulesJson, importRulesJson, PRESETS } from './io';
import { STANDARD_3P, STANDARD_4P } from './presets';

describe('ルール設定', () => {
  it('すべてのプリセットが範囲内で、名前に他社サービス名を含まない', () => {
    for (const p of PRESETS) {
      expect(rangeErrors(p.rules), p.id).toEqual([]);
      expect(p.name).not.toMatch(/雀魂|天鳳|Mahjong Soul|Tenhou|MJ|麻雀格闘倶楽部|じゃんたま/i);
    }
  });

  it('画面の全項目が RuleConfig に存在する', () => {
    for (const rules of [STANDARD_4P, STANDARD_3P]) {
      for (const s of fieldsFor(rules.players)) {
        for (const f of s.fields) expect(getPath(rules, f.path), f.path).not.toBeUndefined();
      }
    }
  });

  it('JSON に書き出して読み戻すと同じになる', () => {
    const r = setPath(STANDARD_4P, 'minHan', 2);
    const back = importRulesJson(exportRulesJson(r));
    expect(back.rules).toEqual(r);
    // 本体だけの JSON も読める
    expect(importRulesJson(JSON.stringify(STANDARD_3P)).rules).toEqual(STANDARD_3P);
  });

  it('範囲外・刻み違い・形違いは理由付きで拒否する', () => {
    const bad = (over: object) => importRulesJson(JSON.stringify({ ...STANDARD_4P, ...over }));
    expect(bad({ minHan: 9 }).errors[0]).toContain('翻縛り');
    expect(bad({ honbaPoints: 250 }).errors[0]).toContain('積み棒');
    expect(bad({ uma: [10, -10] }).errors[0]).toContain('ウマ');
    expect(bad({ timeLimit: { perTurnSec: 1, bankSec: 10 } }).errors[0]).toContain('持ち時間');
    expect(bad({ hacked: true }).errors[0]).toContain('項目');
    expect(bad({ openRiichi: true }).errors[0]).toContain('オープン立直');
    expect(
      importRulesJson(JSON.stringify({ ...STANDARD_3P, redFives: { m: 1, p: 1, s: 1 } })).errors,
    ).toContain('三人麻雀に五萬はないため、赤五萬は0枚にしてください');
    expect(importRulesJson('{oops').errors[0]).toContain('JSON');
    expect(importRulesJson(' '.repeat(70_000)).errors[0]).toContain('大きすぎ');
    expect(
      importRulesJson(JSON.stringify({ format: 'daidfh-rules', version: 2, rules: STANDARD_4P })).errors[0],
    ).toContain('版');
  });

  it('項目が増える前の版で書き出したファイルは、足りない項目を標準の値で補って読む', () => {
    const r = setPath(setPath(STANDARD_3P, 'minHan', 2), 'sanma.tsumoLoss', false);
    const file = JSON.parse(exportRulesJson(r)) as { rules: Record<string, unknown> };
    delete file.rules['kuitan'];
    file.rules['sanma'] = { tsumoLoss: false };
    expect(importRulesJson(JSON.stringify(file)).rules).toEqual(r);
  });

  it('setPath は元のルールを変更しない', () => {
    const r = setPath(STANDARD_4P, 'pao.daisangen', false);
    expect(r.pao.daisangen).toBe(false);
    expect(STANDARD_4P.pao.daisangen).toBe(true);
    expect(() => setPath(STANDARD_4P, 'nope.x', 1)).toThrow();
  });
});
