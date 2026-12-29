import { describe, expect, it } from 'vitest';
import { THEME_IDS } from '../theme/themes';
import { OPENING, titleHand, titleHands } from './title-hands';

const HONORS = ['ton', 'nan', 'sha', 'pei', 'haku', 'hatsu', 'chun'];

describe('タイトルに並べる役満', () => {
  it('最初の手は、デザインごとに決めた役満になる', () => {
    expect(THEME_IDS.map((id) => titleHand(OPENING[id]).name)).toEqual(['大三元', '緑一色', '国士無双']);
    for (const id of THEME_IDS) {
      const { hand, winning } = OPENING[id];
      expect(new Set([...hand, winning]).size).toBe(14);
    }
  });

  it('流し続ける手は、どれも 14 枚で役の名前があり、手前に字牌が来る', () => {
    const hands = titleHands(titleHand(OPENING.haku));
    for (let i = 0; i < 60; i++) {
      const { faces, name } = hands.next().value;
      expect(faces).toHaveLength(14);
      expect(name).not.toBe('');
      const honors = faces.slice(0, 13).map((f) => HONORS.some((h) => f.startsWith(h)));
      expect(honors).toEqual([...honors].sort((a, b) => Number(b) - Number(a)));
    }
  });

  it('最初の手とも、直前の手とも違う役になる', () => {
    for (const id of THEME_IDS) {
      let last = titleHand(OPENING[id]);
      const hands = titleHands(last);
      for (let i = 0; i < 60; i++) {
        const next = hands.next().value;
        expect(next.name).not.toBe(last.name);
        last = next;
      }
    }
  });
});
