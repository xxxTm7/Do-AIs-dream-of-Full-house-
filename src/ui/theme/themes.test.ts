import { describe, expect, it } from 'vitest';
import { resolveTheme, THEME_CHOICES, THEME_IDS } from './themes';

describe('resolveTheme', () => {
  it('選んだデザインはそのまま使う', () => {
    for (const id of THEME_IDS) expect(resolveTheme(id, 0.99)).toBe(id);
  });
  it('ランダムは 3 つを等しい幅で割り当て、端の値でも外れない', () => {
    expect(resolveTheme('random', 0)).toBe('haku');
    expect(resolveTheme('random', 0.34)).toBe('hatsu');
    expect(resolveTheme('random', 0.67)).toBe('chun');
    expect(resolveTheme('random', 0.999999)).toBe('chun');
    const n = { haku: 0, hatsu: 0, chun: 0 };
    for (let i = 0; i < 300; i++) n[resolveTheme('random', i / 300)]++;
    expect(n).toEqual({ haku: 100, hatsu: 100, chun: 100 });
  });
  it('設定の選択肢はランダムが先頭', () => {
    expect(THEME_CHOICES).toEqual(['random', 'haku', 'hatsu', 'chun']);
  });
});
