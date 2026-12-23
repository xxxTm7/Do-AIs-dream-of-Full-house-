/**
 * 3 つのデザイン（三元牌の白・發・中）の、CSS で書けない部分: 立体の卓の色・牌の裏の画像・タイトルの背景動画。
 * CSS の色と書体は theme.css の :root[data-theme]、書体の登録は fonts.ts
 */
import backHaku from '../../assets/tiles/back/haku.svg?url';
import backHatsu from '../../assets/tiles/back/hatsu.svg?url';
import backChun from '../../assets/tiles/back/chun.svg?url';
import waveHaku from '../../assets/title/wave-haku.mp4';
import waveHatsu from '../../assets/title/wave-hatsu.mp4';
import waveChun from '../../assets/title/wave-chun.mp4';
import stillHaku from '../../assets/title/wave-haku.jpg';
import stillHatsu from '../../assets/title/wave-hatsu.jpg';
import stillChun from '../../assets/title/wave-chun.jpg';

export const THEME_IDS = ['haku', 'hatsu', 'chun'] as const;
export type ThemeId = (typeof THEME_IDS)[number];
/** 設定で選ぶ値。random は開くたびに 3 つから選ぶ */
export type ThemeChoice = 'random' | ThemeId;
export const THEME_CHOICES: readonly ThemeChoice[] = ['random', ...THEME_IDS];

/** 立体の卓（gl/scene.ts）の色と光 */
export interface TablePalette {
  /** 羅紗の地。glow は中央の明るさ、edge は周辺の暗さ */
  felt: string;
  glow: number;
  edge: number;
  rim: string;
  rimRoughness: number;
  body: string;
  /** 卓が背景に落とす影の濃さ（0〜1）。地が明るく卓の縁と近い色のデザインだけに付ける */
  shadow?: number;
  /** 羅紗に落ちる牌の影に重ねる濃さ（0〜1） */
  tileShadow: number;
  /** 中央の台 */
  console: string;
  tileBack: string;
  ambient: number;
  sun: number;
}

export interface ThemeAssets {
  /** 牌の裏の画像 */
  back: string;
  wave: string;
  still: string;
  table: TablePalette;
}

export const THEMES: Record<ThemeId, ThemeAssets> = {
  haku: {
    back: backHaku,
    wave: waveHaku,
    still: stillHaku,
    table: {
      felt: '#a3b0b7',
      glow: 0.1,
      edge: 0.1,
      rim: '#f3f6f7',
      rimRoughness: 0.5,
      body: '#c9d0d4',
      shadow: 0.72,
      tileShadow: 0.2,
      console: '#101416',
      tileBack: '#ff4413',
      ambient: 1,
      sun: 1.6,
    },
  },
  hatsu: {
    back: backHatsu,
    wave: waveHatsu,
    still: stillHatsu,
    table: {
      felt: '#356c54',
      glow: 0.1,
      edge: 0.3,
      rim: '#0a1512',
      rimRoughness: 0.25,
      body: '#060d0b',
      tileShadow: 0.24,
      console: '#061510',
      tileBack: '#e8a012',
      ambient: 0.8,
      sun: 1.45,
    },
  },
  chun: {
    back: backChun,
    wave: waveChun,
    still: stillChun,
    table: {
      felt: '#1d1719',
      glow: 0.07,
      edge: 0.3,
      rim: '#0c090a',
      rimRoughness: 0.35,
      body: '#080606',
      tileShadow: 0.5,
      console: '#080606',
      tileBack: '#c13c3b',
      ambient: 0.85,
      sun: 1.45,
    },
  },
};

/** 選んだ値から実際のデザインを決める。random なら draw（0 以上 1 未満）で 3 つから等しい確率で選ぶ */
export function resolveTheme(choice: ThemeChoice, draw: number): ThemeId {
  if (choice !== 'random') return choice;
  return THEME_IDS[Math.min(THEME_IDS.length - 1, Math.floor(draw * THEME_IDS.length))]!;
}
