import { display } from './display.svelte';

/**
 * 効果音。音源ファイルは使わず Web Audio で合成する（既存ゲームの音を流用しない）。
 * ブラウザの自動再生制限のため、最初の操作の後に AudioContext を作る。
 */
let ctx: AudioContext | null = null;

export function unlockAudio(): void {
  if (ctx || typeof AudioContext === 'undefined') return;
  try {
    ctx = new AudioContext();
  } catch {
    ctx = null;
  }
}

function out(gain: number): { ac: AudioContext; node: GainNode } | null {
  if (!display.sound || display.volume <= 0 || !ctx) return null;
  if (ctx.state === 'suspended') void ctx.resume();
  const node = ctx.createGain();
  node.gain.value = gain * display.volume;
  node.connect(ctx.destination);
  return { ac: ctx, node };
}

/** 牌を置く音: 短いノイズを帯域フィルタに通した、乾いた「コッ」 */
export function playTile(): void {
  const o = out(0.5);
  if (!o) return;
  const { ac, node } = o;
  const len = Math.floor(ac.sampleRate * 0.05);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800;
  bp.Q.value = 1.4;
  src.connect(bp).connect(node);
  src.start();
}

function tone(freq: number, start: number, dur: number, gain: number, type: OscillatorType = 'sine'): void {
  const o = out(gain);
  if (!o) return;
  const { ac, node } = o;
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  node.gain.setValueAtTime(0, t0);
  node.gain.linearRampToValueAtTime(gain * display.volume, t0 + 0.015);
  node.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(node);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

/** 鳴き: 短い2音 */
export function playCall(): void {
  tone(660, 0, 0.18, 0.18, 'triangle');
  tone(880, 0.07, 0.22, 0.14, 'triangle');
}

/** 立直: 澄んだ単音に5度上を重ねる */
export function playRiichi(): void {
  tone(784, 0, 0.9, 0.16);
  tone(1176, 0.02, 0.7, 0.07);
}

/** 和了: 長三和音の分散 */
export function playWin(yakuman = false): void {
  const notes = yakuman ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
  notes.forEach((f, i) => tone(f, i * 0.08, yakuman ? 1.6 : 1.1, 0.13));
}
