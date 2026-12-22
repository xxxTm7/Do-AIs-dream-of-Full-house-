/**
 * 今のデザイン。設定（display.theme）が random のときは、ページを開くたびに 1 回だけ選び、開いている間は変えない。
 */
import { display } from '../display.svelte';
import { registerThemeFonts } from '../fonts';
import { resolveTheme, THEMES, type ThemeAssets, type ThemeChoice, type ThemeId } from './themes';

let draw = $state(Math.random());

export function activeTheme(): ThemeId {
  return resolveTheme(display.theme, draw);
}

export function themeAssets(): ThemeAssets {
  return THEMES[activeTheme()];
}

/** 設定の画面から選ぶ。ランダムを選び直すたびに引き直す */
export function chooseTheme(choice: ThemeChoice): void {
  if (choice === 'random') draw = Math.random();
  display.theme = choice;
}

/** <html data-theme> を今のデザインに合わせ続ける。最初の描画の前に main.ts から 1 回呼ぶ */
export function startTheme(): void {
  const apply = () => {
    const id = activeTheme();
    document.documentElement.dataset['theme'] = id;
    registerThemeFonts(id);
  };
  apply();
  $effect.root(() => {
    $effect(apply);
  });
}
