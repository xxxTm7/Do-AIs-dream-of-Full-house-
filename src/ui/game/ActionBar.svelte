<script lang="ts">
  import type { PlayerAction } from '../../engine/actions';
  import { kindOf, type TileId } from '../../engine/tile';
  import type { PlayerView } from '../../engine/view';
  import Tile from '../table/Tile.svelte';

  interface Props {
    view: PlayerView;
    legal: PlayerAction[];
    riichiMode: boolean;
    onAction: (a: PlayerAction) => void;
    onRiichi: (on: boolean) => void;
  }
  let { view, legal, riichiMode, onAction, onRiichi }: Props = $props();
  const red = $derived(view.rules.redFives);

  type Group = { label: string; key: string; options: PlayerAction[] };
  const LABELS: Partial<Record<PlayerAction['type'], string>> = {
    tsumo: 'ツモ',
    ron: 'ロン',
    pon: 'ポン',
    chi: 'チー',
    minkan: 'カン',
    ankan: 'カン',
    kakan: 'カン',
    kita: '北抜き',
    kyuushu: '九種九牌',
    yame: 'アガリやめ',
    continue: '続行',
    pass: 'パス',
  };
  const ORDER = [
    'ron',
    'tsumo',
    'riichi',
    'kan',
    'pon',
    'chi',
    'kita',
    'kyuushu',
    'yame',
    'continue',
    'pass',
  ];

  const groups = $derived.by(() => {
    // 計算の途中でだけ使う一時的な Map なので、リアクティブにする必要はない
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const map = new Map<string, Group>();
    for (const a of legal) {
      if (a.type === 'discard') {
        if (a.riichi && !map.has('riichi')) map.set('riichi', { label: '立直', key: 'riichi', options: [] });
        continue;
      }
      const key = a.type === 'minkan' || a.type === 'ankan' || a.type === 'kakan' ? 'kan' : a.type;
      const g = map.get(key) ?? { label: LABELS[a.type] ?? a.type, key, options: [] };
      g.options.push(a);
      map.set(key, g);
    }
    return ORDER.flatMap((k) => (map.has(k) ? [map.get(k)!] : []));
  });

  let choosing = $state<Group | null>(null);
  $effect(() => {
    void legal;
    choosing = null;
  });

  function press(g: Group) {
    if (g.key === 'riichi') {
      onRiichi(!riichiMode);
      return;
    }
    if (g.options.length === 1) onAction(g.options[0]!);
    else choosing = g;
  }

  /** 選択肢の牌（ポン・チーで使う手牌、槓の種類） */
  function optionTiles(a: PlayerAction): TileId[] {
    if (a.type === 'pon' || a.type === 'chi') return [...a.tiles];
    if (a.type === 'kakan') return [a.tile];
    if (a.type === 'ankan') {
      const tiles = [
        ...(view.round?.myHand ?? []),
        ...(view.round?.myDrawn != null ? [view.round.myDrawn] : []),
      ];
      return tiles.filter((t) => kindOf(t) === a.kind).slice(0, 1);
    }
    if (a.type === 'minkan' && view.pending.kind === 'claim') return [view.pending.tile];
    return [];
  }
</script>

{#if groups.length > 0}
  <div class="bar" role="toolbar" aria-label="行動">
    {#if choosing}
      {#each choosing.options as a, i (i)}
        <button class="btn opt" onclick={() => onAction(a)}>
          <span class="txt">
            {#each optionTiles(a) as t (t)}<Tile tile={t} {red} />{/each}
          </span>
        </button>
      {/each}
      <button class="btn btn-quiet act" onclick={() => (choosing = null)}>
        <span class="txt">戻る</span>
      </button>
    {:else}
      {#each groups as g (g.key)}
        <button
          class="btn act"
          class:btn-primary={g.key === 'ron' || g.key === 'tsumo'}
          class:btn-quiet={g.key === 'pass' || g.key === 'continue'}
          class:active={g.key === 'riichi' && riichiMode}
          aria-pressed={g.key === 'riichi' ? riichiMode : undefined}
          onclick={() => press(g)}
        >
          <span class="txt">{g.key === 'riichi' && riichiMode ? '立直をやめる' : g.label}</span>
        </button>
      {/each}
    {/if}
  </div>
{/if}

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 10px;
    padding: 6px 16px;
  }
  /*
   * 行動のボタン: 右に傾けた平行四辺形（作成者の指定）。枠ごと傾け、文字だけ戻す。
   * 塗りは強調の色、和了は和了の画面と同じ色で大きく、パスは地の色
   */
  .act,
  .opt {
    --skew: -14deg;
    min-width: 150px;
    min-height: 58px;
    padding: 0 26px;
    background: var(--accent);
    box-shadow: none;
    color: var(--accent-ink);
    font-family: var(--font-display);
    font-size: 22px;
    font-weight: 900;
    letter-spacing: 0.04em;
    transform: skewX(var(--skew));
  }
  .txt {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    transform: skewX(calc(var(--skew) * -1));
  }
  @media (hover: hover) {
    .act:hover:not(:disabled),
    .opt:hover:not(:disabled) {
      background-color: color-mix(in srgb, var(--accent) 84%, var(--accent-ink));
    }
  }
  .act.btn-primary {
    min-width: 180px;
    background: var(--win);
    color: var(--win-ink);
    font-size: 28px;
    outline: 2px solid var(--win-ink);
    outline-offset: -5px;
  }
  @media (hover: hover) {
    .act.btn-primary:hover:not(:disabled) {
      background-color: color-mix(in srgb, var(--win) 88%, var(--win-ink));
    }
  }
  .act.btn-quiet {
    background: var(--paper-3);
    box-shadow: inset 0 0 0 1px var(--rule-2);
    color: var(--ink);
  }
  @media (hover: hover) {
    .act.btn-quiet:hover:not(:disabled) {
      background-color: var(--paper-2);
    }
  }
  .act:focus-visible,
  .opt:focus-visible {
    outline: var(--rule-heavy) solid var(--focus);
    outline-offset: 3px;
  }
  .opt {
    --tile-w: 28px;
    min-width: 0;
    padding: 6px 18px;
  }
  /* 立直の打牌を選んでいる間は塗りを外す */
  .act.active {
    background: var(--paper-3);
    box-shadow: inset 0 0 0 2px var(--ink);
    color: var(--ink);
  }
  @media (max-height: 500px), (max-width: 760px) {
    .act {
      min-width: 112px;
      min-height: 48px;
      padding: 0 18px;
      font-size: 18px;
    }
    .act.btn-primary {
      min-width: 130px;
      font-size: 22px;
    }
  }
</style>
