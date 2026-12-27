import { Music } from './music.ts';
import { ENEMY } from './sim/data.ts';
import type { GameEvent } from './sim/game.ts';

// All the sound is synthesized, so there are no audio files.

let ctx: AudioContext | null = null;
let master: GainNode;
let muted = false;
let song: GainNode;
let songOn = true;
const SONG_VOLUME = 0.35;
const last = new Map<string, number>();

/** Browsers allow sound only after the first key or click. */
export function unlockAudio(): void {
  if (ctx) { void ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  const limit = ctx.createDynamicsCompressor();
  master.connect(limit).connect(ctx.destination);
  song = ctx.createGain();
  song.gain.value = songOn ? SONG_VOLUME : 0;
  song.connect(master);
  const music = new Music(ctx, song);
  const play = () => { if (songOn && !muted) music.schedule(ctx!.currentTime + 1.5); };
  play();
  setInterval(play, 500);
  // A hidden page is silent, and it does not use the battery.
  document.addEventListener('visibilitychange', () => { void (document.hidden ? ctx!.suspend() : ctx!.resume()); });
}

export function setMusic(on: boolean): void {
  songOn = on;
  if (ctx) song.gain.setTargetAtTime(on ? SONG_VOLUME : 0, ctx.currentTime, 0.2);
}

export function setMuted(value: boolean): void {
  muted = value;
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.02);
}

function tone(freq: number, length: number, volume: number, type: OscillatorType = 'triangle', delay = 0, slide = 1): void {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + length + 0.02);
}

let noiseBuffer: AudioBuffer | null = null;
function noise(length: number, volume: number, cutoff: number, delay = 0): void {
  if (!ctx) return;
  if (!noiseBuffer) {
    noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = cutoff;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  src.connect(filter).connect(gain).connect(master);
  src.start(t, Math.random() * 0.5, length);
}

const chord = (notes: number[], volume: number, gap = 0.07, length = 0.5) => notes.forEach((n, i) => tone(n, length, volume, 'triangle', i * gap));

/** The same sound does not repeat faster than `gap`, so a big battle stays clear. */
function limited(key: string, gap: number, play: () => void): void {
  const now = performance.now() / 1000;
  if (now - (last.get(key) ?? -1) < gap) return;
  last.set(key, now);
  play();
}

const SCALE = [523, 587, 659, 784, 880];
let step = 0;

export function playClick(ok: boolean): void { if (ok) tone(420, 0.06, 0.12, 'square', 0, 1.3); else tone(150, 0.12, 0.14, 'square', 0, 0.8); }

export function playEvent(e: GameEvent): void {
  switch (e.type) {
    case 'deliver': limited('deliver', 0.11, () => tone(SCALE[step++ % 5] * (e.resource === 'gold' ? 2 : e.resource === 'wood' ? 0.5 : 1), 0.12, 0.05)); break;
    case 'loot': limited('loot', 0.05, () => { tone(1175, 0.08, 0.07, 'square'); tone(1568, 0.16, 0.07, 'square', 0.06); }); break;
    case 'arrow': limited('arrow', 0.07, () => noise(0.07, 0.07, 4200)); break;
    case 'hit': limited('hit', 0.12, () => noise(0.12, 0.16, 700)); break;
    case 'death': limited(`death-${e.who}`, 0.06, () => {
      if (!(e.who in ENEMY)) tone(330, 0.28, 0.13, 'sawtooth', 0, 0.4);
      else if (e.who === 'raider') { noise(0.14, 0.26, 1100); tone(240, 0.12, 0.13, 'square', 0, 0.5); }
      else { noise(0.6, 0.6, 500); tone(90, 0.5, 0.4, 'sine', 0, 0.4); }
    }); break;
    case 'built': noise(0.08, 0.3, 900); noise(0.08, 0.3, 1200, 0.11); tone(392, 0.2, 0.12, 'triangle', 0.2); break;
    case 'destroyed': noise(0.7, 0.55, 420); break;
    case 'trained': limited('trained', 0.06, () => { tone(e.who === 'villager' ? 440 : 294, 0.09, 0.14); tone(e.who === 'villager' ? 660 : 440, 0.14, 0.14, 'triangle', 0.07); }); break;
    case 'tcHit': limited('tcHit', 0.12, () => { noise(0.25, 0.5, 380); tone(75, 0.25, 0.35, 'sine', 0, 0.6); }); break;
    case 'upgrade': chord([523, 784, 1047], 0.13, 0.06, 0.25); break;
    case 'age': chord([262, 330, 392, 523, 659, 784], 0.2, 0.09, 0.9); break;
    case 'decree': chord([392, 494, 587, 784], 0.16, 0.07, 0.6); break;
    case 'rally': tone(294, 0.16, 0.2, 'sawtooth'); tone(440, 0.32, 0.2, 'sawtooth', 0.13); break;
    case 'chest': tone(1319, 0.12, 0.07); tone(1760, 0.2, 0.07, 'triangle', 0.09); break;
    case 'frenzy': chord([440, 554, 659, 880, 1109], 0.15, 0.05, 0.4); break;
    case 'bell': tone(660, 0.9, 0.22, 'sine'); tone(1320, 0.6, 0.08, 'sine'); tone(660, 0.9, 0.2, 'sine', 0.32); break;
    case 'wave': tone(110, 0.7, 0.28, 'sawtooth', 0, 1.06); tone(165, 0.7, 0.2, 'sawtooth', 0.1, 1.06); break;
    case 'cleared': chord([392, 523, 659], 0.15, 0.08, 0.35); break;
    case 'phoenix': noise(1, 0.6, 2400); chord([330, 494, 659, 988], 0.22, 0.08, 1); break;
    case 'over': tone(196, 0.5, 0.25, 'sawtooth'); tone(156, 0.6, 0.25, 'sawtooth', 0.35); tone(131, 1.2, 0.28, 'sawtooth', 0.75); break;
  }
}

export function playBuy(level: number): void { chord([392, 494, 587, 784].map((n) => n * 1.06 ** (level * 2)), 0.15, 0.05, 0.4); }
export function playFeat(): void { chord([784, 988, 1175, 1568], 0.12, 0.06, 0.35); }
export function playVictory(): void { chord([262, 392, 523, 659, 784, 1047, 1319], 0.24, 0.13, 1.3); }
/** The music changes with the place: a land, the last battle, or the menus. */
export type Mood = 'valley' | 'steppe' | 'north' | 'desert' | 'horde' | 'boss' | 'menu';
export function setMood(mood: Mood): void { void mood; }
export function playEra(): void { playVictory(); }
