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
  /** 羅紗の地。glow は明かりの当たる所の明るさ、edge は周辺の暗さ、nap は毛並みのむらの強さ */
  felt: string;
  glow: number;
  edge: number;
  nap: number;
  /** 牌や縁が羅紗に接する所の陰の濃さ（0〜1） */
  contact: number;
  /** 縁の漆と、その下の胴 */
  rim: string;
  rimRoughness: number;
  body: string;
  /** 縁と中央の台に埋める細い線の色と、金属の度合い（0〜1） */
  inlay: string;
  inlayMetal: number;
  /** 卓が背景に落とす影の濃さ（0〜1）。地が明るく卓の縁と近い色のデザインだけに付ける */
  shadow?: number;
  /** 中央の台 */
  console: string;
  tileBack: string;
  /** 明かりの色と強さ、影の中の明るさ（白い面での明るさ。0〜1） */
  lamp: string;
  key: number;
  fill: number;
  /** 映り込みの強さ、映る部屋の明るさ、寝かせた面（漆の縁・硝子の台・牌の面）に映る明かりの強さ */
  env: number;
  room: number;
  sheen: number;
  /** 漆の縁・硝子の台・細い線の映り込みの強さ */
  gloss: number;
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
      felt: '#94a2a9',
      glow: 0.16,
      edge: 0.2,
      nap: 0.09,
      contact: 0.42,
      rim: '#eef2f3',
      rimRoughness: 0.4,
      body: '#c3cbcf',
      inlay: '#ff4413',
      inlayMetal: 0,
      shadow: 0.72,
      console: '#0b0e10',
      tileBack: '#f23f10',
      lamp: '#fffaf3',
      key: 0.74,
      fill: 0.2,
      env: 0.62,
      room: 0.3,
      sheen: 0.7,
      gloss: 0.7,
    },
  },
  hatsu: {
    back: backHatsu,
    wave: waveHatsu,
    still: stillHatsu,
    table: {
      felt: '#2c604a',
      glow: 0.12,
      edge: 0.5,
      nap: 0.16,
      contact: 0.62,
      rim: '#0a1512',
      rimRoughness: 0.3,
      body: '#060d0b',
      inlay: '#e8b03a',
      inlayMetal: 1,
      console: '#04100c',
      tileBack: '#e8a012',
      lamp: '#fff7ea',
      key: 0.82,
      fill: 0.11,
      env: 0.75,
      room: 0.035,
      sheen: 0.55,
      gloss: 2.6,
    },
  },
  chun: {
    back: backChun,
    wave: waveChun,
    still: stillChun,
    table: {
      felt: '#1b1517',
      glow: 0.1,
      edge: 0.5,
      nap: 0.2,
      contact: 0.7,
      rim: '#0c090a',
      rimRoughness: 0.32,
      body: '#080606',
      inlay: '#d9a48c',
      inlayMetal: 1,
      console: '#070505',
      tileBack: '#c13c3b',
      lamp: '#fff8f0',
      key: 0.82,
      fill: 0.12,
      env: 0.75,
      room: 0.035,
      sheen: 0.55,
      gloss: 2.6,
    },
  },
};

/** 選んだ値から実際のデザインを決める。random なら draw（0 以上 1 未満）で 3 つから等しい確率で選ぶ */
export function resolveTheme(choice: ThemeChoice, draw: number): ThemeId {
  if (choice !== 'random') return choice;
  return THEME_IDS[Math.min(THEME_IDS.length - 1, Math.floor(draw * THEME_IDS.length))]!;
}
