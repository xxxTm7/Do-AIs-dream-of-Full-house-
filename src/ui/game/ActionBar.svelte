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
          {#each optionTiles(a) as t (t)}<Tile tile={t} {red} />{/each}
        </button>
      {/each}
      <button class="btn btn-quiet act" onclick={() => (choosing = null)}>戻る</button>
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
          {g.key === 'riichi' && riichiMode ? '立直をやめる' : g.label}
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
    gap: 8px;
    padding: 6px 12px;
  }
  /* 卓の上に重なるので、細線のボタンにも一段暗い地を敷く */
  .act,
  .opt {
    min-width: 88px;
    background: var(--paper-3);
    font-size: 16px;
  }
  .act.btn-primary {
    background: var(--accent);
  }
  .opt {
    --tile-w: 28px;
    gap: 2px;
    padding: 6px 10px;
  }
  /* 立直の打牌を選んでいる間は太い線 */
  .active {
    border-width: var(--rule-heavy);
    border-color: var(--ink);
  }
</style>
