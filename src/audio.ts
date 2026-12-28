import { drum, Music, type Mood } from './music.ts';
import { ENEMY, STORM, type EnemyKind } from './sim/data.ts';
import type { GameEvent } from './sim/game.ts';

export type { Mood };

// All the sound is synthesized, so there are no audio files.

let ctx: AudioContext | null = null;
let master: GainNode;
/** The sounds of the game. The echo is only for the large ones. */
let fx: GainNode;
let echo: GainNode;
let muted = false;
let song: GainNode;
/** Makes the music quiet under a large sound. */
let under: GainNode;
let songOn = true;
let music: Music | null = null;
let mood: Mood = 'menu';
const VOLUME = 0.4, SONG_VOLUME = 0.35;

/** Browsers allow sound only after the first key or click. */
export function unlockAudio(): void {
  if (ctx) { void ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : VOLUME;
  const limit = ctx.createDynamicsCompressor();
  limit.threshold.value = -16;
  limit.knee.value = 14;
  limit.ratio.value = 14;
  limit.attack.value = 0.002;
  limit.release.value = 0.18;
  // The compressor lets the first milliseconds of a hit pass. This curve rounds them, so the mix never clips.
  const round = ctx.createWaveShaper();
  round.curve = Float32Array.from({ length: 2049 }, (_, i) => { const x = i / 1024 - 1, a = Math.abs(x); return a < 0.6 ? x : Math.sign(x) * (0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36)); });
  master.connect(limit).connect(round).connect(ctx.destination);
  fx = ctx.createGain();
  fx.connect(master);
  echo = ctx.createGain();
  song = ctx.createGain();
  song.gain.value = songOn ? SONG_VOLUME : 0;
  under = ctx.createGain();
  song.connect(under).connect(master);
  music = new Music(ctx, song, mood);
  const room = ctx.createConvolver();
  // An echo takes time to prepare. The first tap already prepares one, so this one waits.
  setTimeout(() => { room.buffer = music!.wet.buffer; }, 400);
  echo.connect(room).connect(master);
  const play = () => { if (songOn && !muted) music!.schedule(ctx!.currentTime + 1.5); };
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
  if (ctx) master.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, 0.02);
}

/** The music changes with the place. */
export function setMood(next: Mood): void {
  mood = next;
  music?.setMood(next);
  if (next !== 'boss') wind(false);
  conquered = false;
}

let quietUntil = 0;
/** The music goes down to `level` for some seconds. */
function duck(level: number, seconds: number): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime, { gain } = under;
  // A small duck does not cut a longer one.
  if (t + seconds < quietUntil) return;
  quietUntil = t + seconds;
  gain.cancelScheduledValues(t);
  gain.setTargetAtTime(level, t, 0.08);
  gain.setTargetAtTime(1, quietUntil, 0.5);
}

// ---- Instruments ----

/** When each voice ends. */
let ends: number[] = [];

/** One voice with its volume shape. `far` is how much of it goes to the echo. */
function voice(source: AudioScheduledSourceNode, t: number, length: number, volume: number, attack: number, far: number, through?: AudioNode): void {
  const gain = ctx!.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
  (through ? source.connect(through) : source).connect(gain).connect(fx);
  if (far > 0) {
    const send = ctx!.createGain();
    send.gain.value = far;
    gain.connect(send).connect(echo);
  }
  source.start(t);
  source.stop(t + length + 0.02);
  ends.push(t + length);
}

function tone(freq: number, length: number, volume: number, type: OscillatorType = 'triangle', delay = 0, slide = 1, attack = 0.008, far = 0): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
  voice(osc, t, length, volume, attack, far);
}

let noiseBuffer: AudioBuffer | null = null;
function hiss(): AudioBufferSourceNode {
  if (!noiseBuffer) {
    noiseBuffer = ctx!.createBuffer(1, ctx!.sampleRate * 2, ctx!.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  const source = ctx!.createBufferSource();
  source.buffer = noiseBuffer;
  source.loop = true;
  // The same noise sounds different at another speed.
  source.playbackRate.value = 0.8 + Math.random() * 0.4;
  return source;
}

function noise(length: number, volume: number, cutoff: number, delay = 0, attack = 0.002, type: BiquadFilterType = 'lowpass', slide = 1, far = 0): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.setValueAtTime(cutoff, t);
  filter.frequency.exponentialRampToValueAtTime(cutoff * slide, t + length);
  voice(hiss(), t, length, volume, attack, far, filter);
}

const drums = new Map<string, AudioBuffer>();
/** A real drum skin. `speed` changes its size. */
function beat(kind: Parameters<typeof drum>[1], volume: number, delay = 0, speed = 1, far = 0.2): void {
  if (!ctx || muted) return;
  let buffer = drums.get(kind);
  if (!buffer) drums.set(kind, buffer = drum(ctx, kind));
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = speed;
  voice(source, ctx.currentTime + delay, buffer.duration / speed, volume, 0.002, far);
}

/** A cast bell: its tones are not in tune with each other, and the high ones end first. */
const PARTIALS = [[0.5, 0.45, 1], [1, 1, 0.8], [1.19, 0.4, 0.6], [2, 0.5, 0.45], [2.74, 0.22, 0.3], [4.1, 0.12, 0.18]];
function bell(freq: number, length: number, volume: number, delay = 0, far = 0.5): void {
  for (const [ratio, part, last] of PARTIALS) tone(freq * ratio, length * last, volume * part, 'sine', delay, 1, 0.006, far);
}

/** A brass horn. The filter opens with the breath. */
function horn(freq: number, length: number, volume: number, delay = 0, slide = 1, far = 0.4): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), attack = Math.min(0.12, length * 0.25);
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq * 0.97, t);
  osc.frequency.exponentialRampToValueAtTime(freq, t + attack);
  osc.frequency.exponentialRampToValueAtTime(freq * slide, t + length);
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(freq * 1.5, t);
  filter.frequency.exponentialRampToValueAtTime(freq * 6, t + attack * 1.6);
  filter.frequency.exponentialRampToValueAtTime(freq * 2, t + length);
  voice(osc, t, length, volume, attack, far, filter);
}

/** An animal: a tone that shakes, through a narrow throat. */
function cry(from: number, to: number, length: number, volume: number, shake: number, delay = 0, far = 0.3): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay, osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), lfo = ctx.createOscillator(), depth = ctx.createGain();
  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(from * 0.7, t);
  osc.frequency.exponentialRampToValueAtTime(from, t + length * 0.18);
  osc.frequency.exponentialRampToValueAtTime(to, t + length);
  lfo.frequency.value = shake;
  depth.gain.value = 70;
  lfo.connect(depth).connect(osc.detune);
  filter.type = 'bandpass';
  filter.frequency.value = from * 2.2;
  filter.Q.value = 0.9;
  lfo.start(t);
  lfo.stop(t + length);
  voice(osc, t, length, volume, length * 0.15, far, filter);
}

const chord = (notes: number[], volume: number, gap = 0.07, length = 0.5, delay = 0, far = 0) => notes.forEach((n, i) => tone(n, length, volume, 'triangle', delay + i * gap, 1, 0.008, far));
/** Voices that sing one long chord. Two tones a little out of tune sound like many people. */
const choir = (notes: number[], length: number, volume: number, delay = 0) => { for (const n of notes) for (const drift of [0.997, 1.003]) tone(n * drift, length, volume, 'triangle', delay, 1, length * 0.4, 0.8); };
const roll = (seconds: number, volume: number, delay = 0) => { for (let at = 0, gap = 0.13; at < seconds; at += gap, gap = Math.max(0.055, gap * 0.93)) beat('big', volume * (0.25 + 0.75 * at / seconds), delay + at, 1.25, 0.1); };
const coins = (count: number, volume: number, delay = 0) => { for (let i = 0; i < count; i++) tone(PENTATONIC[(i * 2 + step) % 5] * 4, 0.12, volume, 'sine', delay + i * 0.055 + Math.random() * 0.02); };

let gust: { gain: GainNode; stop: (at: number) => void } | null = null;
/** The wind ends alone, because a run can close in the middle of a storm. */
function wind(on: boolean): void {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (gust) {
    gust.gain.gain.setTargetAtTime(0, t, 0.3);
    gust.stop(t + 2);
    gust = null;
  }
  if (!on || muted) return;
  const source = hiss(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), level = ctx.createGain(), howl = ctx.createOscillator(), depth = ctx.createGain(), end = t + STORM.time + 1;
  filter.type = 'bandpass';
  filter.frequency.value = 520;
  filter.Q.value = 1.4;
  howl.frequency.value = 0.31;
  depth.gain.value = 260;
  howl.connect(depth).connect(filter.frequency);
  level.gain.setValueAtTime(0, t);
  level.gain.linearRampToValueAtTime(0.32, t + 1.6);
  level.gain.setValueAtTime(0.32, end - 2);
  level.gain.linearRampToValueAtTime(0, end);
  source.connect(filter).connect(level).connect(gain).connect(fx);
  for (const s of [source, howl]) { s.start(t); s.stop(end); }
  gust = { gain, stop: (at) => { for (const s of [source, howl]) s.stop(Math.min(at, end)); } };
}

// ---- Events ----

/** Small sounds wait while this many voices sound. Large sounds always play. */
const CROWD = 26;
const last = new Map<string, number>(), heat = new Map<string, number>();

/** The same sound does not repeat faster than `gap`. In a long battle it also comes less often and more softly. */
function limited(key: string, gap: number, play: (soft: number) => void): void {
  if (!ctx || muted) return;
  const now = ctx.currentTime, since = now - (last.get(key) ?? -9), h = (heat.get(key) ?? 0) * Math.exp(-since / 2);
  if (since < gap * (1 + h * 0.12)) return;
  ends = ends.filter((e) => e > now);
  if (ends.length >= CROWD) return;
  last.set(key, now);
  heat.set(key, h + 1);
  play(1 / (1 + h * 0.07));
}

const PENTATONIC = [523, 587, 659, 784, 880];
/** The home of all the songs. The large sounds use it too. */
const D = 146.83;
let step = 0;
/** The boss falls in the event just before the end, and then the end is a victory. */
let conquered = false;

function die(who: EnemyKind, soft: number): void {
  switch (who) {
    case 'raider': case 'outrider': noise(0.14, 0.24 * soft, 1100); tone(230 + Math.random() * 30, 0.12, 0.11 * soft, 'triangle', 0, 0.5); break;
    case 'bowrider': noise(0.14, 0.2 * soft, 900); cry(950, 520, 0.38, 0.09 * soft, 17); break;
    case 'berserker': noise(0.2, 0.26 * soft, 700); cry(260, 120, 0.4, 0.2 * soft, 26); break;
    case 'elephant': cry(480, 210, 0.9, 0.24, 13); beat('big', 0.5, 0.55, 0.8); noise(0.5, 0.3, 400, 0.55); break;
    case 'ram': case 'warlord': noise(0.6, 0.55, 500); tone(90, 0.5, 0.4, 'sine', 0, 0.4); break;
    default:
      conquered = true;
      horn(D, 1.6, 0.3, 0, 0.5);
      beat('big', 0.9, 0, 0.8, 0.5);
      beat('big', 0.7, 0.35, 0.7, 0.5);
      noise(1.4, 0.45, 600, 0, 0.002, 'lowpass', 0.3, 0.4);
  }
}

/** The new enemies call when they come into the map. Give it the kinds that just arrived. */
export function playArrival(kinds: Iterable<EnemyKind>): void {
  for (const kind of new Set(kinds)) {
    if (kind === 'elephant') limited('elephant', 4, () => { cry(560, 420, 0.75, 0.24, 11, 0.5, 0.6); cry(640, 380, 0.9, 0.2, 13, 1.15, 0.6); });
    if (kind === 'bowrider') limited('bowrider', 4, () => { [0, 0.13, 0.36, 0.49, 0.72, 0.85].forEach((at, i) => beat('hoof', 0.16 + i * 0.03, 0.3 + at)); for (let i = 0; i < 3; i++) noise(0.22, 0.12, 2400, 1.2 + i * 0.09, 0.05, 'bandpass', 0.6, 0.3); });
    if (kind === 'berserker') limited('berserker', 4, () => { for (const [freq, at] of [[210, 0.4], [250, 0.5], [185, 0.6]]) cry(freq, freq * 0.75, 0.8, 0.14, 23, at, 0.6); });
  }
}

export function playClick(ok: boolean): void { if (ok) tone(420, 0.07, 0.12, 'triangle', 0, 1.3); else tone(165, 0.13, 0.17, 'triangle', 0, 0.8); }

export function playEvent(e: GameEvent): void {
  switch (e.type) {
    case 'deliver': limited('deliver', 0.11, (soft) => tone(PENTATONIC[step++ % 5] * (e.resource === 'gold' ? 2 : e.resource === 'wood' ? 0.5 : 1), 0.12, 0.05 * soft)); break;
    case 'loot': limited('loot', 0.07, (soft) => { const n = PENTATONIC[step++ * 3 % 5] * 2; tone(n, 0.09, 0.06 * soft); tone(n * 1.5, 0.18, 0.05 * soft, 'sine', 0.05); }); break;
    case 'arrow': limited('arrow', 0.07, (soft) => noise(0.08, 0.06 * soft, 3000 + Math.random() * 1600, 0, 0.004, 'lowpass', 0.6)); break;
    case 'hit': limited('hit', 0.12, (soft) => noise(0.12, 0.15 * soft, 600 + Math.random() * 250)); break;
    case 'death':
      if (!(e.who in ENEMY)) {
        if (e.who === 'king') { duck(0.4, 1.6); [220, 174.6, D].forEach((n, i) => horn(n, i === 2 ? 1.2 : 0.4, 0.17, i * 0.32)); bell(D, 2.4, 0.13, 0.64); }
        else limited('death-ours', 0.08, (soft) => tone(330, 0.28, 0.12 * soft, 'triangle', 0, 0.4));
      } else if (ENEMY[e.who as EnemyKind].boss) die(e.who as EnemyKind, 1);
      else limited(`death-${e.who}`, 0.08, (soft) => die(e.who as EnemyKind, soft));
      break;
    case 'built': noise(0.08, 0.3, 900); noise(0.08, 0.3, 1200, 0.11); tone(392, 0.2, 0.12, 'triangle', 0.2); break;
    case 'destroyed': limited('destroyed', 0.2, () => noise(0.7, 0.5, 420)); break;
    case 'trained':
      if (e.who === 'king') { duck(0.4, 1.4); for (const [n, at, length] of [[2, 0, 0.16], [2, 0.18, 0.16], [3, 0.36, 0.95]]) for (const part of [1, 1.26]) horn(D * n * part, length, 0.1, at); break; }
      limited('trained', 0.09, (soft) => { tone(e.who === 'villager' ? 440 : 294, 0.09, 0.13 * soft); tone(e.who === 'villager' ? 660 : 440, 0.14, 0.13 * soft, 'triangle', 0.07); });
      break;
    case 'tcHit': limited('tcHit', 0.16, (soft) => { noise(0.25, 0.42 * soft, 380); tone(75, 0.25, 0.32 * soft, 'sine', 0, 0.6); }); break;
    case 'upgrade': chord([523, 784, 1047], 0.13, 0.06, 0.25); break;
    case 'age': duck(0.35, 1.4); chord([262, 330, 392, 523, 659, 784], 0.17, 0.09, 1, 0, 0.3); bell(262, 2, 0.1, 0.5); break;
    case 'decree': chord([392, 494, 587, 784], 0.16, 0.07, 0.6); break;
    case 'rally': horn(294, 0.18, 0.2); horn(440, 0.4, 0.2, 0.14); break;
    case 'chest': tone(1319, 0.12, 0.07); tone(1760, 0.2, 0.07, 'triangle', 0.09); break;
    case 'frenzy': chord([440, 554, 659, 880, 1109], 0.13, 0.05, 0.4); break;
    case 'bell': duck(0.5, 0.9); for (const at of [0, 0.32]) bell(660, 1, 0.16, at, 0.3); break;
    case 'wave': duck(0.6, 0.6); horn(110, 0.8, 0.26, 0, 1.06); horn(165, 0.8, 0.18, 0.1, 1.06); break;
    case 'cleared': chord([392, 523, 659], 0.14, 0.08, 0.35); break;
    case 'phoenix': duck(0.2, 1.6); noise(1.2, 0.5, 700, 0, 0.3, 'lowpass', 4, 0.4); chord([330, 494, 659, 988], 0.2, 0.08, 1, 0.1, 0.4); break;
    case 'storm': wind(e.on); break;
    // A crossbow as large as a cart: the string, the flight, and the hit.
    case 'bolt': limited('bolt', 0.5, () => { tone(190, 0.11, 0.2, 'sawtooth', 0, 0.45); noise(0.05, 0.22, 2600); noise(0.2, 0.07, 1500, 0.04, 0.05, 'bandpass', 0.5); beat('big', 0.34, 0.2, 1.15, 0.1); noise(0.12, 0.2, 800, 0.2); }); break;
    // Bells on a mule, its steps, and coins.
    case 'caravan':
      [0, 0.17, 0.4, 0.57, 0.8].forEach((at, i) => { tone(2093 * [1, 1.12, 1, 1.12, 1.26][i], 0.22, 0.035, 'sine', at); tone(2093 * 2.4, 0.08, 0.012, 'sine', at); });
      [0.05, 0.25, 0.45, 0.65].forEach((at) => beat('hoof', 0.09, at, 1.2, 0));
      coins(4, 0.03, 0.95);
      break;
    case 'wonder':
      if (e.what === 'start') {
        noise(0.7, 0.26, 260, 0, 0.12, 'lowpass', 1.6, 0.2);
        [0.45, 0.72, 0.99, 1.4, 1.67].forEach((at, i) => { noise(0.05, 0.24, 1800, at); tone([1180, 1320, 1180, 1320, 1480][i], 0.28, 0.06, 'sine', at, 1, 0.003, 0.4); tone([1180, 1320, 1180, 1320, 1480][i] * 2.7, 0.1, 0.03, 'sine', at, 1, 0.003, 0.4); });
      } else {
        // Each stage stands one step higher on the scale: D, F sharp, A, and D again.
        const home = D * [1, 1.26, 1.5, 2][e.stage - 1];
        duck(0.25, 2.6);
        beat('big', 0.5, 0, 0.9, 0.5);
        bell(home, 4, 0.24);
        chord([1, 1.5, 2, 2.5, 3, 4].map((n) => home * n), 0.085, 0.11, 1.8, 0.15, 0.5);
        choir([home, home * 1.5, home * 2], 3, 0.045, 0.1);
      }
      break;
    // Horns behind the hills.
    case 'answer': duck(0.4, 2.2); horn(D, 1.1, 0.13, 0.5, 1, 1.6); horn(D * 1.5, 1.5, 0.12, 1.2, 0.98, 1.6); horn(D * 0.75, 1.5, 0.12, 1.3, 1, 1.6); break;
    case 'boss':
      duck(0.25, 2.4);
      horn(D / 2, 2.6, 0.34, 0.1, 1, 0.6); horn(D * 0.75, 2.4, 0.22, 0.3, 1, 0.6); horn(D, 1.9, 0.18, 0.8, 1.06, 0.6);
      roll(1.9, 0.55, 0.4);
      beat('big', 1, 2.35, 0.8, 0.6);
      break;
    case 'bossCalls': duck(0.5, 1.4); horn(D, 0.3, 0.24); horn(D * 1.5, 0.9, 0.24, 0.28, 1.04); beat('big', 0.6, 0); beat('big', 0.7, 0.28); break;
    // A drum roll that climbs until the blow lands. The Rally answers it.
    case 'bossAims': duck(0.35, 2.2); roll(2, 0.5); horn(D / 2, 2, 0.24, 0, 1.5, 0.5); break;
    case 'bossStrikes':
      duck(0.3, 1);
      if (e.skill === 'volley') for (let i = 0; i < 9; i++) noise(0.12, 0.12, 2400 + i * 130, i * 0.035, 0.004, 'lowpass', 0.5);
      if (e.skill === 'stampede') for (let i = 0; i < 8; i++) beat('hoof', 0.4, i * 0.05, 0.8, 0.1);
      noise(0.7, 0.6, 300); beat('big', 1, 0, 0.7, 0.4); tone(58, 0.6, 0.4, 'sine', 0, 0.5);
      break;
    case 'bossBroken': duck(0.2, 1.4); noise(0.09, 0.4, 3200); beat('big', 0.8, 0, 1.2, 0.3); [2, 2.52, 3, 4].forEach((n, i) => horn(D * n, i === 3 ? 0.9 : 0.16, 0.13, i * 0.09)); bell(D * 2, 2, 0.16, 0.27); break;
    case 'union': duck(0.25, 2.4); chord([1, 1.26, 1.5, 2, 2.52, 3, 4].map((n) => D * 2 * n), 0.12, 0.08, 1.6, 0, 0.5); bell(D * 2, 3, 0.18, 0.5); choir([D, D * 1.5, D * 2], 2.4, 0.05, 0.3); break;
    case 'glory':
      if (e.n === 0) { horn(196, 0.3, 0.14, 0, 0.9); horn(147, 0.6, 0.14, 0.22, 0.9); }
      // The melody climbs with the glory.
      else [0, 1, 2].forEach((i) => tone(PENTATONIC[(e.n + i) % 5] * (e.n > 4 ? 4 : 2), 0.3, 0.09, 'triangle', 0.35 + i * 0.08));
      break;
    case 'risen': limited('risen', 0.2, (soft) => chord([587, 880, 1175], 0.07 * soft, 0.04, 0.4)); break;
    case 'bossRises':
      duck(0.15, 2.6);
      noise(1.5, 0.4, 200, 0, 1.3, 'lowpass', 9, 0.4); horn(D / 2, 1.6, 0.26, 0, 2, 0.5); roll(1.4, 0.5);
      beat('big', 1, 1.5, 0.75, 0.7); bell(D, 3, 0.2, 1.5); for (const n of [1, 1.19, 1.5]) horn(D * n, 1.7, 0.13, 1.5, 1, 0.6);
      break;
    case 'over':
      wind(false);
      if (!conquered) { duck(0.1, 3); horn(196, 0.55, 0.22); horn(155.6, 0.65, 0.22, 0.38); horn(130.8, 1.7, 0.24, 0.8, 0.96); bell(130.8, 3, 0.14, 0.8); }
      conquered = false;
      break;
  }
}

/** Each level starts one step higher and then comes back, so a tree with many levels never becomes sharp. */
/** The castle takes its first hit after a calm moment. */
export function playAlarm(): void { duck(0.4, 1); for (const at of [0, 0.22, 0.44]) tone(392, 0.2, 0.16, 'sawtooth', at, 1.12); }
export function playBuy(level: number): void { const k = level % 5; chord([0, 2, 4].map((n) => PENTATONIC[(k + n) % 5] * (k + n > 4 ? 1.5 : 0.75)), 0.12, 0.055, 0.35); tone(PENTATONIC[k] * 3, 0.4, 0.025, 'sine', 0.15); }
export function playFeat(): void { chord([784, 988, 1175, 1568], 0.12, 0.06, 0.35); }

const LOW = D / 2;
/** Notes over the low D, in semitones. */
const above = (semitones: number) => LOW * 2 ** (semitones / 12);

/** Trumpets in two parts, drums, and a last chord with a bell. */
export function playVictory(): void {
  duck(0.06, 4);
  const calls: [at: number, length: number, high: number, low: number][] = [
    [0, 0.14, 31, 26], [0.16, 0.14, 31, 26], [0.32, 0.14, 31, 26], [0.48, 0.42, 36, 28], [0.96, 0.2, 31, 26], [1.2, 0.2, 33, 28], [1.44, 0.42, 36, 31],
    [1.92, 0.2, 38, 33], [2.16, 0.2, 36, 31], [2.4, 2, 40, 36],
  ];
  // The fanfare is in D, and D is 24 over the low D.
  for (const [at, length, high, low] of calls) { horn(above(high), length, 0.12, at, 1, 0.5); horn(above(low), length, 0.09, at, 1, 0.5); }
  for (const n of [12, 19, 24]) horn(above(n), 2, 0.1, 2.4, 1, 0.5);
  for (const at of [0, 0.48, 0.96, 1.44]) beat('big', 0.5, at, 1.1, 0.4);
  roll(0.45, 0.45, 1.92);
  beat('big', 0.9, 2.4, 0.9, 0.5);
  noise(1.8, 0.12, 6000, 2.4, 0.004, 'highpass', 1, 0.4);
  bell(above(24), 3, 0.13, 2.4);
}

/** The world starts again: a low bell, voices, a scale that climbs, and a great chord at the top. */
export function playEra(): void {
  duck(0.04, 6);
  bell(D, 4.5, 0.2);
  bell(D * 1.5, 3, 0.09, 1.2);
  choir([12, 19, 24].map(above), 4.6, 0.05);
  choir([24, 28, 31, 36].map(above), 4, 0.038, 2.2);
  [24, 26, 28, 31, 33, 36, 38, 40, 43, 45, 48].forEach((n, i) => { const at = 0.9 + i * 0.27; tone(above(n), 0.9, 0.05 + i * 0.004, 'triangle', at, 1, 0.01, 0.7); tone(above(n + 12), 0.6, 0.02, 'sine', at + 0.02, 1, 0.01, 0.8); });
  noise(1.8, 0.09, 1200, 2.2, 1.7, 'bandpass', 4, 0.5);
  beat('big', 0.8, 4, 0.75, 0.8);
  bell(D * 2, 3.4, 0.15, 4);
  for (const n of [12, 19, 24, 28]) horn(above(n), 2.4, 0.07, 4, 1, 0.8);
}
