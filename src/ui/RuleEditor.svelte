<script lang="ts">
  import { fieldsFor, getPath, setPath, TIME_LIMIT, type RuleField } from '../rules/fields';
  import { exportRulesJson, importRulesJson, PRESETS } from '../rules/io';
  import type { RuleConfig } from '../rules/types';

  interface Props {
    rules: RuleConfig;
    onChange: (r: RuleConfig) => void;
    onClose: () => void;
  }
  let { rules, onChange, onClose }: Props = $props();

  const sections = $derived(fieldsFor(rules.players));
  const presets = $derived(PRESETS.filter((p) => p.rules.players === rules.players));
  let importText = $state('');
  let importErrors = $state<string[]>([]);
  let notice = $state('');

  function set(path: string, value: unknown) {
    onChange(setPath(rules, path, value));
  }
  function applyPreset(id: string) {
    const p = PRESETS.find((x) => x.id === id);
    if (p) {
      onChange({ ...structuredClone(p.rules), length: rules.length });
      notice = `「${p.name}」にしました`;
    }
  }
  function intValue(f: RuleField & { kind: 'int' }): number {
    return getPath(rules, f.path) as number;
  }
  function setInt(f: RuleField & { kind: 'int' }, raw: string) {
    const v = Math.round(Number(raw) / f.step) * f.step;
    if (Number.isFinite(v)) set(f.path, Math.min(f.max, Math.max(f.min, v)));
  }
  function setUma(i: number, raw: string) {
    const v = Math.trunc(Number(raw));
    if (!Number.isFinite(v)) return;
    const uma = [...rules.uma];
    uma[i] = Math.min(100, Math.max(-100, v));
    set('uma', uma);
  }

  function download() {
    const blob = new Blob([exportRulesJson(rules)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rules-${rules.players}p.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(exportRulesJson(rules));
      notice = 'JSON をコピーしました';
    } catch {
      notice = 'コピーできませんでした。下の欄に書き出したので選択してコピーしてください';
      importText = exportRulesJson(rules);
    }
  }
  function load(text: string) {
    const res = importRulesJson(text);
    if (res.rules === null) {
      importErrors = res.errors;
      notice = '';
      return;
    }
    if (res.rules.players !== rules.players) {
      importErrors = [
        `${res.rules.players}人用のルールです。タイトル画面で人数を切り替えてから読み込んでください`,
      ];
      return;
    }
    importErrors = [];
    onChange(res.rules);
    notice = 'ルールを読み込みました';
  }
  async function onFile(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 64 * 1024) {
      importErrors = ['ファイルが大きすぎます（64KB まで）'];
      return;
    }
    load(await file.text());
  }
</script>

<main class="editor">
  <header>
    <h1>ルール（{rules.players === 4 ? '四人' : '三人'}麻雀）</h1>
    <button class="close" onclick={onClose}>完了</button>
  </header>

  <section>
    <h2>プリセット</h2>
    <div class="row wrap">
      {#each presets as p (p.id)}
        <button class="chip" onclick={() => applyPreset(p.id)}>{p.name}</button>
      {/each}
    </div>
  </section>

  {#each sections as s (s.title)}
    <section>
      <h2>{s.title}</h2>
      {#each s.fields as f (f.path + f.label)}
        <div class="field">
          {#if f.kind === 'bool'}
            <label class="row">
              <span class="label">
                {f.label}{#if f.help}<small>{f.help}</small>{/if}
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={getPath(rules, f.path) === true}
                onchange={(e) => set(f.path, e.currentTarget.checked)}
              />
            </label>
          {:else if f.kind === 'int'}
            <label class="row">
              <span class="label">
                {f.label}{#if f.help}<small>{f.help}</small>{/if}
              </span>
              <span class="num">
                <input
                  type="number"
                  inputmode="numeric"
                  min={f.min}
                  max={f.max}
                  step={f.step}
                  value={intValue(f)}
                  onchange={(e) => setInt(f, e.currentTarget.value)}
                />
                {#if f.unit}<span class="unit">{f.unit}</span>{/if}
              </span>
            </label>
          {:else if f.kind === 'select'}
            <label class="row">
              <span class="label">{f.label}</span>
              <select value={getPath(rules, f.path)} onchange={(e) => set(f.path, e.currentTarget.value)}>
                {#each f.options as o (o.value)}<option value={o.value}>{o.label}</option>{/each}
              </select>
            </label>
          {:else}
            <div class="row column">
              <span class="label">{f.label}</span>
              <span class="uma">
                {#each rules.uma as u, i (i)}
                  <input
                    type="number"
                    inputmode="numeric"
                    aria-label="{i + 1}位のウマ"
                    min={f.min}
                    max={f.max}
                    value={u}
                    onchange={(e) => setUma(i, e.currentTarget.value)}
                  />
                {/each}
              </span>
            </div>
          {/if}
        </div>
      {/each}
    </section>
  {/each}

  <section>
    <h2>持ち時間</h2>
    <div class="field">
      <label class="row">
        <span class="label">
          持ち時間あり<small>あなたの手番だけに適用。切れるとツモ切り・パスになる</small>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={rules.timeLimit !== null}
          onchange={(e) => set('timeLimit', e.currentTarget.checked ? { perTurnSec: 5, bankSec: 20 } : null)}
        />
      </label>
    </div>
    {#if rules.timeLimit}
      {@const t = rules.timeLimit}
      <div class="field">
        <label class="row">
          <span class="label">1手の持ち時間</span>
          <span class="num">
            <input
              type="number"
              inputmode="numeric"
              min={TIME_LIMIT.perTurn.min}
              max={TIME_LIMIT.perTurn.max}
              value={t.perTurnSec}
              onchange={(e) =>
                set('timeLimit', {
                  ...t,
                  perTurnSec: Math.min(
                    TIME_LIMIT.perTurn.max,
                    Math.max(TIME_LIMIT.perTurn.min, Math.trunc(Number(e.currentTarget.value) || 0)),
                  ),
                })}
            /><span class="unit">秒</span>
          </span>
        </label>
      </div>
      <div class="field">
        <label class="row">
          <span class="label">追加の持ち時間<small>局をまたいで減っていく</small></span>
          <span class="num">
            <input
              type="number"
              inputmode="numeric"
              min={TIME_LIMIT.bank.min}
              max={TIME_LIMIT.bank.max}
              value={t.bankSec}
              onchange={(e) =>
                set('timeLimit', {
                  ...t,
                  bankSec: Math.min(
                    TIME_LIMIT.bank.max,
                    Math.max(TIME_LIMIT.bank.min, Math.trunc(Number(e.currentTarget.value) || 0)),
                  ),
                })}
            /><span class="unit">秒</span>
          </span>
        </label>
      </div>
    {/if}
  </section>

  <section>
    <h2>JSON で保存・読み込み</h2>
    <div class="row wrap">
      <button class="chip" onclick={download}>ファイルに保存</button>
      <button class="chip" onclick={copy}>JSON をコピー</button>
      <label class="chip file">
        ファイルを読み込む
        <input type="file" accept="application/json,.json" onchange={onFile} />
      </label>
    </div>
    <textarea
      bind:value={importText}
      rows="4"
      placeholder="ここに JSON を貼り付けて「貼り付けた JSON を読み込む」"></textarea>
    <button class="chip" disabled={importText.trim() === ''} onclick={() => load(importText)}>
      貼り付けた JSON を読み込む
    </button>
    {#if importErrors.length > 0}
      <ul class="errors" role="alert">
        {#each importErrors as e (e)}<li>{e}</li>{/each}
      </ul>
    {/if}
    {#if notice}<p class="notice" role="status">{notice}</p>{/if}
  </section>
</main>

<style>
  .editor {
    max-width: 640px;
    margin: 0 auto;
    padding: max(16px, env(safe-area-inset-top)) 16px 48px;
  }
  header {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 0;
    background: var(--table-deep);
  }
  h1 {
    margin: 0;
    font-size: 20px;
  }
  h2 {
    margin: 0 0 6px;
    font-size: 15px;
    color: var(--text-dim);
    font-weight: 400;
  }
  section {
    margin-top: 18px;
    padding: 12px 14px;
    border-radius: 12px;
    background: var(--table);
    box-shadow: inset 0 0 0 1px var(--table-line);
  }
  .field + .field {
    border-top: 1px solid var(--table-line);
  }
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 48px;
  }
  .column {
    flex-direction: column;
    align-items: stretch;
    gap: 6px;
    padding: 8px 0;
  }
  .wrap {
    flex-wrap: wrap;
    justify-content: flex-start;
    gap: 8px;
  }
  .label {
    display: grid;
  }
  small {
    font-size: 12px;
    color: var(--text-dim);
  }
  input[type='checkbox'] {
    width: 22px;
    height: 22px;
    flex: none;
    accent-color: var(--accent);
  }
  input[type='number'],
  select,
  textarea {
    min-height: 40px;
    padding: 0 8px;
    border-radius: 8px;
    border: 1px solid rgb(255 255 255 / 0.2);
    background: var(--table-deep);
    color: var(--text);
    font: inherit;
  }
  input[type='number'] {
    width: 6.5em;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .uma input {
    flex: 1;
    min-width: 0;
    width: auto;
  }
  .uma {
    display: flex;
    gap: 6px;
  }
  .num {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .unit {
    color: var(--text-dim);
    font-size: 13px;
  }
  textarea {
    width: 100%;
    margin: 10px 0 8px;
    padding: 8px;
    font-family: ui-monospace, monospace;
    font-size: 13px;
  }
  .chip,
  .close {
    min-height: 44px;
    padding: 0 14px;
    border-radius: 10px;
    border: 1px solid rgb(255 255 255 / 0.2);
    background: var(--table-deep);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
  }
  .close {
    background: var(--accent);
    color: var(--table-deep);
    border: 0;
    font-weight: 700;
  }
  .chip:disabled {
    opacity: 0.5;
    cursor: default;
  }
  .file input {
    position: absolute;
    width: 1px;
    height: 1px;
    opacity: 0;
  }
  .file:focus-within {
    outline: 2px solid var(--accent);
  }
  .errors {
    margin: 8px 0 0;
    padding-left: 18px;
    color: var(--danger);
  }
  .notice {
    margin: 8px 0 0;
    color: var(--accent);
  }
</style>
