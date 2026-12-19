import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import svelteConfig from './svelte.config.js';

export default tseslint.config(
  { ignores: ['dist/', 'node_modules/', '.wrangler/', 'vendor/', '.cache/', 'public/miai/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  ...svelte.configs.recommended,
  {
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: {
      // noUncheckedIndexedAccess 下で、長さ34の枚数配列などを走査する箇所は `!` が最も素直な書き方になるため許可する
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },
  {
    files: ['**/*.svelte', '**/*.svelte.ts'],
    languageOptions: {
      parserOptions: { parser: tseslint.parser, extraFileExtensions: ['.svelte'], svelteConfig },
    },
  },
  {
    // engine は決定的でなければならない: Math.random・時刻・DOM を禁止
    files: ['src/engine/**/*.ts', 'src/rules/**/*.ts', 'src/ai/**/*.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'engine では rng.ts のシード付き乱数を使う' },
        { object: 'Date', property: 'now', message: 'engine は時刻に依存しない' },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'document', message: 'engine は DOM に依存しない' },
        { name: 'window', message: 'engine は DOM に依存しない' },
        { name: 'localStorage', message: '保存は storage/ で行う' },
      ],
    },
  },
  {
    // AI が参照してよいのは PlayerView と合法手だけ。GameState を扱うモジュールの import を禁止する
    files: ['src/ai/**/*.ts'],
    ignores: ['src/ai/**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex:
                '(^|/)engine/(reducer|legal|analysis|game|paifu|invariants|settlement|progression|index|testing/.*)$',
              message: 'AI は GameState を扱うモジュールを使わない（PlayerView だけを見る）',
            },
            { regex: '(^|/)(runner|ui|storage)/', message: 'AI は runner・UI・保存に依存しない' },
          ],
        },
      ],
    },
  },
);
