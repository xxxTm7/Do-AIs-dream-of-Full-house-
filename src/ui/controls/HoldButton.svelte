<!--
  長押しで確定するボタン（ui-moments の Hold to Confirm を参考に書き直したもの）。
  取り消せない操作に使う。押している間だけ左から面が満ち、離すと戻る。満ちきると確定する。
  キーボードでは Space / Enter を押し続ける。
-->
<script lang="ts">
  interface Props {
    label: string;
    /** 押してすぐ離したときに出す案内 */
    hint?: string;
    /** 確定までの長さ（ms） */
    duration?: number;
    primary?: boolean;
    onConfirm: () => void;
  }
  let { label, hint = '長押しで実行します', duration = 1100, primary = false, onConfirm }: Props = $props();

  let holding = $state(false);
  let done = $state(false);
  let showHint = $state(false);
  let started = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let hintTimer: ReturnType<typeof setTimeout> | undefined;

  function start() {
    if (holding || done) return;
    holding = true;
    started = performance.now();
    timer = setTimeout(finish, duration);
  }
  function release() {
    if (!holding) return;
    holding = false;
    clearTimeout(timer);
    if (performance.now() - started < 240) {
      showHint = true;
      clearTimeout(hintTimer);
      hintTimer = setTimeout(() => (showHint = false), 1600);
    }
  }
  function finish() {
    holding = false;
    done = true;
    navigator.vibrate?.(12);
    // 印が描かれるのを見せてから確定する
    setTimeout(onConfirm, 260);
  }
  $effect(() => () => {
    clearTimeout(timer);
    clearTimeout(hintTimer);
  });
</script>

<div class="wrap">
  <button
    type="button"
    class="btn hold"
    style:--hold-ms={`${duration}ms`}
    class:btn-primary={primary}
    data-holding={holding || undefined}
    data-done={done || undefined}
    aria-describedby="hold-hint"
    onpointerdown={(e) => {
      if (e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      start();
    }}
    onpointerup={release}
    onpointercancel={release}
    onlostpointercapture={release}
    onkeydown={(e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return;
      e.preventDefault();
      if (!e.repeat) start();
    }}
    onkeyup={(e) => {
      if (e.key === ' ' || e.key === 'Enter') release();
    }}
    onblur={release}
    oncontextmenu={(e) => e.preventDefault()}
  >
    <span class="fill" aria-hidden="true"></span>
    <span class="label">{label}</span>
    <svg class="check" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
  </button>
  <p id="hold-hint" class="hint" class:show={showHint}>{hint}</p>
</div>

<style>
  .wrap {
    position: relative;
    display: grid;
  }
  .hold {
    position: relative;
    overflow: hidden;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .hold[data-holding] {
    scale: 0.965;
  }
  .fill {
    position: absolute;
    inset: 0;
    background: oklch(100% 0 0 / 0.16);
    transform-origin: left center;
    scale: 0 1;
    transition: scale 0.45s var(--spring);
  }
  .btn-primary .fill {
    background: oklch(21% 0.07 263 / 0.16);
  }
  [data-holding] .fill {
    scale: 1 1;
    transition: scale var(--hold-ms, 1100ms) cubic-bezier(0.45, 0, 0.6, 1);
  }
  [data-done] .fill {
    scale: 1 1;
  }
  .label {
    position: relative;
    white-space: nowrap;
    transition:
      opacity 0.2s,
      filter 0.2s;
  }
  [data-done] .label {
    opacity: 0;
    filter: blur(3px);
  }
  .check {
    position: absolute;
    width: 22px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.4;
    stroke-linecap: round;
    stroke-linejoin: round;
    stroke-dasharray: 24;
    stroke-dashoffset: 24;
    transition: stroke-dashoffset 0.4s var(--ease-out) 0.1s;
  }
  [data-done] .check {
    stroke-dashoffset: 0;
  }
  .hint {
    position: absolute;
    top: calc(100% + 6px);
    left: 50%;
    translate: -50% 0;
    margin: 0;
    font-size: 12px;
    color: var(--muted);
    white-space: nowrap;
    opacity: 0;
    transition: opacity 0.25s;
    pointer-events: none;
  }
  .hint.show {
    opacity: 1;
  }
</style>
