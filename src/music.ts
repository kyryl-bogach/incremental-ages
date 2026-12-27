// The songs of the lands and of the last battle, in 6/8. They are synthesized, like the rest of the sound.
// All of them have D as their home note, so one song can fade into another without a clash.

/** The music changes with the place: a land, the last battle, or the menus. */
export type Mood = 'valley' | 'steppe' | 'north' | 'desert' | 'horde' | 'boss' | 'menu';

/** Eighth notes in a bar, for all the songs. */
export const BAR = 6;

/**
 * Letters are notes from middle C. A comma lowers an octave, an apostrophe raises one, `_` before the letter is a flat,
 * `^` is a sharp, `z` is a rest, and the number is the length.
 */
export const PHRASES = {
  a: { chords: 'D C D A F C C D', tune: "d2 e f2 g | e2 d c3 | d2 f a2 g | a5 z | c'2 b a2 g | g2 e c2 e | f e d e2 c | d5 z" },
  b: { chords: 'F C G D F G A D', tune: "a2 c' c'2 d' | c'2 b g3 | b2 a g2 b | a5 z | a2 c' d'2 c' | b2 g d2 g | a g e c2 e | d5 z" },
  c: { chords: 'D G C A F C D D', tune: "d'3 a2 c' | b2 a g3 | c'2 d' e'3 | a6 | f2 g a3 | g2 e c3 | d2 e f2 e | d5 z" },

  ride: { chords: 'D5 C5 C5 D5 G5 F5 C5 D5', tune: "d'6 | c' d' c' a3 | g2 a c'3 | a6 | g3 d'2 c' | a2 g f3 | c d f g2 f | d5 z" },
  gallop: { chords: 'D5 D5 C5 C5 D5 G5 F5 D5', tune: "a2 a a2 c' | d'2 c' a3 | g2 g g2 a | c'2 a g3 | a2 c' d'2 f' | g'3 f'2 d' | c' a g a2 c' | d'5 z" },
  sky: { chords: 'D5 C5 F5 D5 C5 F5 D5 D5', tune: "f'6 | d'3 c'3 | a6 | z6 | g3 a3 | c'3 a2 g | f2 g a3 | d6" },

  snow: { chords: 'D Bb C D F D C D', tune: "d3 a3 | _b2 a f3 | g3 f2 e | d6 | f3 c'3 | a2 g f3 | e2 f g2 e | d5 z" },
  fjord: { chords: 'D F Gm A F Gm C D', tune: "a3 d'3 | c'2 _b a3 | _b3 g3 | a6 | f2 g a3 | g2 f d3 | e3 c3 | d6" },
  elders: { chords: 'D Bb C D D Gm C D', tune: 'a,3 d3 | f6 | e3 d2 c | d6 | z6 | g3 d3 | e3 c3 | d6' },

  bazaar: { chords: 'DM DM DM DM Gm Gm Cm DM', tune: "d ^f g a3 | _b a g a3 | g ^f _e ^f3 | _e ^f _e d3 | a _b c' d'3 | c' _b a _b2 a | g a g _e ^f _e | d5 z" },
  dunes: { chords: 'DM DM Gm DM Gm DM Cm DM', tune: "d'3 _e' d' c' | d'6 | c'2 d' _b2 c' | a6 | _b a g _b a g | a g ^f a g ^f | g ^f _e g ^f _e | d5 z" },
  mirage: { chords: 'DM DM Eb DM DM Gm DM DM', tune: 'a6 | g3 ^f3 | _e2 ^f g3 | ^f6 | z6 | _b3 g2 a | ^f2 _e ^f3 | d6' },

  ash: { chords: 'D D Cm D D Eb Cm D', tune: 'd3 d _e d | f3 f _e d | c2 d _e3 | d6 | a3 a _b a | g2 f _e3 | _e2 d c3 | d5 z' },
  tents: { chords: 'D Bb Gm D Bb Eb Cm D', tune: "d'6 | _b3 f3 | g6 | a6 | f3 _b3 | g3 _e3 | _e3 c3 | d6" },
  embers: { chords: 'D Bb D Gm D Eb D D', tune: 'd2 f a3 | _b2 a f3 | z6 | g2 f d3 | z6 | _e2 g _b3 | a2 g f3 | d6' },

  charge: { chords: 'D D F AM Gm C AM D', tune: "d2 d f2 g | a3 d'3 | c'2 _b a2 g | a5 z | _b2 a g2 f | g2 e c3 | a2 g e2 ^c | d5 z" },
  duel: { chords: 'D C Bb AM Gm F Gm AM', tune: "d'3 f'3 | e'2 d' c'3 | d'2 c' _b3 | a6 | _b3 d'3 | c'2 _b a3 | g2 a _b2 g | a5 z" },
  siege: { chords: 'D Gm D AM D C Bb AM', tune: "d d d f3 | d d d g3 | d d d a3 | _b a g a3 | d' d' d' a3 | c' c' c' g3 | _b _b _b f3 | a g e ^c3" },
  prayer: { chords: 'D F Bb AM Bb C D AM', tune: "d'6 | c'6 | _b6 | a6 | _b3 d'3 | c'3 e'3 | d'6 | ^c'6" },
};

/** Four strings for each chord, from low to high, as MIDI notes. A plain letter is the chord of the Dorian mode, 5 is an open fifth, M is major. */
export const CHORDS: Record<string, number[]> = {
  D: [50, 57, 62, 65], C: [48, 55, 60, 64], A: [45, 52, 57, 60], F: [41, 53, 57, 60], G: [43, 50, 55, 59],
  D5: [50, 57, 62, 69], C5: [48, 55, 60, 67], G5: [43, 50, 55, 62], F5: [41, 48, 53, 60],
  DM: [50, 57, 62, 66], AM: [45, 52, 57, 61], Bb: [46, 53, 58, 62], Eb: [51, 55, 58, 63], Gm: [43, 50, 55, 58], Cm: [48, 51, 55, 60],
};

/** `soft` is the tone of the attack (less is softer), `hold` and `fade` are seconds, `up` moves the melody in semitones. */
const PLUCKED = {
  lute: { soft: 0.35, hold: 0.9, fade: 0.4, up: 12, volume: 0.42, again: false },
  lyre: { soft: 0.2, hold: 1.3, fade: 0.5, up: 0, volume: 0.62, again: false },
  /** The player strikes a long note again, more softly. */
  oud: { soft: 0.6, hold: 0.45, fade: 0.25, up: 0, volume: 0.5, again: true },
  /** The short low strings of the last battle. */
  bass: { soft: 0.5, hold: 0.16, fade: 0.12, up: 0, volume: 0.5, again: false },
};
/** `harmonics` make the tone. `slide` is where the pitch starts, in cents. `vibrato` is a rate and a depth in cents. */
const SUNG = {
  recorder: { harmonics: [1, 0.12, 0.05], volume: 0.13, attack: 0.09, slide: 0, vibrato: [4.6, 7], up: 0, wet: 0.6 },
  ney: { harmonics: [1, 0.3, 0.16, 0.05], volume: 0.11, attack: 0.14, slide: -60, vibrato: [5, 14], up: 0, wet: 0.8 },
  fiddle: { harmonics: [0.8, 0.6, 0.5, 0.3, 0.28, 0.14, 0.1, 0.06], volume: 0.06, attack: 0.1, slide: -90, vibrato: [5.4, 12], up: 0, wet: 0.6 },
  horn: { harmonics: [0.7, 0.8, 0.6, 0.42, 0.25, 0.14, 0.07], volume: 0.06, attack: 0.05, slide: -30, vibrato: [4.5, 4], up: -12, wet: 0.7 },
  choir: { harmonics: [0.8, 0.5, 0.5, 0.25, 0.08, 0.04], volume: 0.055, attack: 0.28, slide: -20, vibrato: [4.9, 11], up: 0, wet: 1 },
  hum: { harmonics: [0.8, 0.6, 0.4, 0.12, 0.04], volume: 0.1, attack: 0.4, slide: -30, vibrato: [4, 6], up: -12, wet: 0.9 },
};
type Plucked = keyof typeof PLUCKED;
type Sung = keyof typeof SUNG;
type Voice = Plucked | Sung;

/** The low voices under a song. Two tones take turns, so the drone moves. */
const DRONES = {
  soft: [[1]],
  deep: [[0.8, 0.5, 0.3, 0.12], [0.8, 0.35, 0.4, 0.2]],
  /** One low voice that sings two notes: the strong harmonic moves between A and D.
   *  The fifth harmonic is F sharp, so it is almost silent: the melodies use F. */
  throat: [[0.6, 0.5, 0.4, 0.3, 0.02, 0.55, 0.2, 0.08], [0.6, 0.5, 0.4, 0.3, 0.02, 0.2, 0.3, 0.5, 0.12]],
};

/** What each letter of a drum pattern plays, and how loud. */
const DRUMS: Record<string, [drum: 'big' | 'frame' | 'rim' | 'hoof', volume: number]> = {
  O: ['big', 1], o: ['big', 0.45], D: ['frame', 1], d: ['frame', 0.5], T: ['rim', 0.5], t: ['rim', 0.22], H: ['hoof', 1], h: ['hoof', 0.5],
};

interface Part { phrase: keyof typeof PHRASES; voices: Voice[]; drums: string; strum: string }
interface Song {
  /** The length of one eighth note, in seconds. */
  beat: number;
  /** Makes all the songs feel equally loud. */
  volume: number;
  strings: Plucked; strumVolume: number; drumVolume: number;
  drone: { notes: number[]; tone: keyof typeof DRONES; volume: number; bars: number };
  parts: Part[];
  /** The last bar of a part with drums. */
  fill?: string;
  /** After the last part, the song continues from this one. */
  loop?: number;
}

/** In a strum, a digit is a string of the chord and a dot is silence. */
const part = (phrase: Part['phrase'], voices: string, drums = '', strum = '012321'): Part => ({ phrase, voices: voices.split(' ').filter(Boolean) as Voice[], drums, strum });

export const SONGS: Record<Mood, Song> = {
  valley: {
    beat: 0.37, volume: 1, strings: 'lute', strumVolume: 1, drumVolume: 0, drone: { notes: [50, 57], tone: 'soft', volume: 0.045, bars: 1 },
    parts: [part('a', ''), part('a', 'recorder'), part('b', 'recorder'), part('a', 'lute'), part('c', 'recorder'), part('b', ''), part('b', 'lute'), part('c', 'lute'), part('a', 'recorder')],
  },
  menu: {
    beat: 0.45, volume: 1.2, strings: 'lyre', strumVolume: 0.6, drumVolume: 0, drone: { notes: [50, 57], tone: 'soft', volume: 0.05, bars: 1 },
    parts: [
      part('a', 'lyre', '', '0..2..'), part('b', 'lyre', '', '0..23.'), part('c', 'recorder', '', '0.123.'), part('a', '', '', '0.1232'),
      part('b', 'recorder', '', '0..23.'), part('a', 'lyre', '', '0..2..'), part('c', 'lyre', '', '0..2..'),
    ],
  },
  steppe: {
    beat: 0.24, volume: 1.1, strings: 'lute', strumVolume: 0.8, drumVolume: 0.3, drone: { notes: [50, 57], tone: 'deep', volume: 0.03, bars: 2 },
    parts: [
      part('ride', 'fiddle', '', '0..1..'), part('gallop', 'fiddle', 'H.hh.h', '0.21.2'), part('sky', '', 'H.hh.h', '0.21.2'), part('sky', 'recorder', 'h..h..', '0..2..'),
      part('ride', 'lute', 'H.hh.h', '0.21.2'), part('gallop', 'fiddle', 'H.hh.h', '0.21.2'), part('ride', '', '', '0..1.3'), part('sky', 'fiddle', '', '0.....'), part('ride', 'fiddle', 'H.hh.h', '0.21.2'),
    ],
  },
  north: {
    beat: 0.48, volume: 1.45, strings: 'lyre', strumVolume: 0.7, drumVolume: 0, drone: { notes: [38, 45], tone: 'deep', volume: 0.05, bars: 2 },
    parts: [
      part('snow', 'lyre', '', '0.....'), part('fjord', 'lyre', '', '0..1..'), part('elders', 'hum', '', '0...2.'), part('snow', '', '', '0..2.3'),
      part('snow', 'recorder', '', '0..1..'), part('elders', 'hum lyre', '', '0.....'), part('fjord', 'recorder', '', '0..2..'),
    ],
  },
  desert: {
    beat: 0.27, volume: 1.2, strings: 'oud', strumVolume: 0.65, drumVolume: 0.3, drone: { notes: [50, 57], tone: 'deep', volume: 0.03, bars: 2 },
    parts: [
      part('bazaar', 'oud', '', '0.....'), part('dunes', 'oud', 'D.tdt.', '0..1..'), part('mirage', 'ney', 'D..d..', '0.1.2.'), part('bazaar', '', 'D.TdT.', '0.12.1'),
      part('bazaar', 'ney', 'D.tdt.', '0..1..'), part('dunes', 'oud', 'D.TdT.', '0..1..'), part('mirage', 'ney', '', '0.....'), part('dunes', '', 'D.TdT.', '0.12.1'),
    ],
    fill: 'D.TdTT',
  },
  horde: {
    beat: 0.34, volume: 1.35, strings: 'lyre', strumVolume: 0.6, drumVolume: 0.4, drone: { notes: [38], tone: 'throat', volume: 0.09, bars: 2 },
    parts: [
      part('ash', 'fiddle', 'O.....', '0.....'), part('tents', 'horn', 'O..o..', '0..1..'), part('ash', '', 'O..o.o', '0..0.1'), part('embers', 'lyre', 'o.....', ''),
      part('ash', 'fiddle hum', 'O..o..', '0..0..'), part('embers', 'lyre', '', '0.....'), part('tents', 'hum', 'O..o.o', '0..1..'),
    ],
  },
  boss: {
    beat: 0.17, volume: 1.05, strings: 'bass', strumVolume: 1, drumVolume: 0.55, drone: { notes: [38], tone: 'throat', volume: 0.06, bars: 4 },
    parts: [
      part('siege', '', 'O..O..', '0..0..'), part('siege', 'horn', 'O..O.o', '0.00.0'), part('charge', 'horn', 'O.oO.o', '0.10.1'), part('duel', 'fiddle', 'O.oO.o', '0.10.1'),
      part('siege', 'lute', 'O..o..', '0..1..'), part('charge', 'horn fiddle', 'O.oOto', '001021'), part('prayer', 'choir', 'O.....', '0..1..'), part('duel', 'horn', 'OtoOto', '001021'),
      part('siege', 'horn lute', 'OtoOto', '012012'), part('charge', 'fiddle', 'O.oO.o', '0.10.1'), part('prayer', 'choir horn', 'O..o..', '012321'), part('duel', 'fiddle choir', 'OtoOto', '012012'),
      part('charge', 'horn lute', 'OtoOTo', '012321'), part('siege', '', 'OooOoo', '0..0..'), part('prayer', 'choir', '', '0.....'), part('charge', 'horn choir', 'OtoOTo', '012321'),
    ],
    fill: 'OoOoOO', loop: 4,
  },
};

const SCALE: Record<string, number> = { c: 60, d: 62, e: 64, f: 65, g: 67, a: 69, b: 71 };

export interface Note { midi: number; at: number; length: number }

/** Reads one bar. A rest has no note. */
export function parseBar(text: string): { notes: Note[]; length: number } {
  const notes: Note[] = [];
  let at = 0;
  for (const [, sign, letter, octave, count] of text.matchAll(/([_^]?)([a-gz])([',]?)(\d?)/g)) {
    const length = Number(count || 1);
    if (letter !== 'z') notes.push({ midi: SCALE[letter] + (sign === '^' ? 1 : sign === '_' ? -1 : 0) + (octave === '\'' ? 12 : octave === ',' ? -12 : 0), at, length });
    at += length;
  }
  return { notes, length: at };
}

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
const isPlucked = (voice: Voice): voice is Plucked => voice in PLUCKED;

/** The echo of a stone hall. */
function hall(ctx: BaseAudioContext): AudioBuffer {
  const { sampleRate } = ctx, buffer = ctx.createBuffer(2, sampleRate * 2, sampleRate), fade = Math.exp(-1 / sampleRate / 0.45);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    let soft = 0, level = 1;
    for (let i = 0; i < data.length; i++, level *= fade) data[i] = soft += ((Math.random() * 2 - 1) * level - soft) * 0.3;
  }
  return buffer;
}

/** Pitch at the start and at the end, how fast it falls, how fast the sound ends, and how much noise the hit has. */
const SKINS = {
  big: { high: 120, low: 56, fall: 26, end: 5.5, noise: 0.5, length: 0.9 },
  frame: { high: 170, low: 98, fall: 38, end: 10, noise: 0.35, length: 0.5 },
  rim: { high: 900, low: 620, fall: 60, end: 42, noise: 1.6, length: 0.14 },
  hoof: { high: 240, low: 120, fall: 60, end: 32, noise: 0.5, length: 0.18 },
};

/** A drum is one short buffer, so a hit costs two nodes. */
export function drum(ctx: BaseAudioContext, kind: keyof typeof SKINS): AudioBuffer {
  const { high, low, fall, end, noise, length } = SKINS[kind], rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, rate * length, rate), data = buffer.getChannelData(0);
  let phase = 0, soft = 0, peak = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / rate;
    phase += 2 * Math.PI * (low + (high - low) * Math.exp(-t * fall)) / rate;
    soft += (Math.random() * 2 - 1 - soft) * 0.25;
    // The second tone lets a phone play a drum that is too low for it.
    data[i] = Math.min(1, i / 60) * (Math.sin(phase) * Math.exp(-t * end) + 0.35 * Math.sin(phase * 2.3) * Math.exp(-t * end * 2) + noise * soft * Math.exp(-t * end * 4)) * Math.min(1, (length - t) * 20);
    peak = Math.max(peak, Math.abs(data[i]));
  }
  for (let i = 0; i < data.length; i++) data[i] /= peak;
  return buffer;
}

/** Seconds for one song to replace another. */
const FADE = 2;
/** No more notes than this sound at the same time. */
const MAX_VOICES = 40;

export class Music {
  readonly ctx: BaseAudioContext;
  readonly dry: AudioNode;
  readonly wet: ConvolverNode;
  private readonly drums = new Map<string, AudioBuffer>();
  private readonly waves = new Map<number[], PeriodicWave>();
  private ends: number[] = [];
  private mood: Mood;
  private player: Player;
  private leaving: Player[] = [];

  constructor(ctx: BaseAudioContext, out: AudioNode, mood: Mood = 'valley') {
    this.ctx = ctx;
    this.dry = out;
    this.wet = ctx.createConvolver();
    this.wet.buffer = hall(ctx);
    this.wet.connect(out);
    this.mood = mood;
    this.player = new Player(this, SONGS[mood], ctx.currentTime + 0.1, 0.1);
  }

  /** Adds the bars that start before `until`. Call it often with a time that is a little ahead of the clock. */
  schedule(until: number): void {
    this.clean();
    for (const p of this.leaving) p.schedule(until);
    this.player.schedule(until);
  }

  /** The new song starts on the next bar line of the old one, and the two songs cross. */
  setMood(mood: Mood): void {
    if (mood === this.mood) return;
    this.mood = mood;
    const now = this.ctx.currentTime, old = this.player, at = old.barLine(now + 0.05);
    this.player = new Player(this, SONGS[mood], at, FADE);
    if (old.start > now) old.close();
    else { old.leave(at); this.leaving.push(old); }
    this.clean();
  }

  /** Reserves a voice. If too many notes sound, the new note is lost. */
  take(at: number, end: number): boolean {
    this.ends = this.ends.filter((e) => e > at);
    return this.ends.length < MAX_VOICES && this.ends.push(end) > 0;
  }

  drum(kind: keyof typeof SKINS): AudioBuffer {
    let buffer = this.drums.get(kind);
    if (!buffer) this.drums.set(kind, buffer = drum(this.ctx, kind));
    return buffer;
  }

  wave(harmonics: number[]): PeriodicWave {
    let wave = this.waves.get(harmonics);
    if (!wave) {
      const sines = new Float32Array([0, ...harmonics]);
      this.waves.set(harmonics, wave = this.ctx.createPeriodicWave(new Float32Array(sines.length), sines, { disableNormalization: true }));
    }
    return wave;
  }

  private clean(): void {
    this.leaving = this.leaving.filter((p) => !p.gone || p.close());
  }
}

/** Plays one song from its first bar. It keeps its strings, so their memory goes away with the song. */
class Player {
  readonly start: number;
  private readonly music: Music;
  private readonly song: Song;
  private readonly dry: GainNode;
  private readonly wet: GainNode;
  private readonly channels = new Map<number, GainNode>();
  private readonly strings = new Map<string, AudioBuffer>();
  private readonly length: number;
  private part = 0;
  private bar = 0;
  private count = 0;
  private next: number;
  private end = Infinity;

  constructor(music: Music, song: Song, start: number, fade: number) {
    const { ctx } = music;
    this.music = music;
    this.song = song;
    this.start = this.next = start;
    this.length = BAR * song.beat;
    this.dry = ctx.createGain();
    this.wet = ctx.createGain();
    this.dry.connect(music.dry);
    this.wet.connect(music.wet);
    for (const { gain } of [this.dry, this.wet]) {
      gain.value = 0;
      gain.setValueAtTime(0, start);
      gain.setTargetAtTime(song.volume, start, fade / 4);
    }
  }

  /** The first bar line after `from`. */
  barLine(from: number): number {
    if (this.next < from) return from;
    return this.next - Math.floor((this.next - from) / this.length) * this.length;
  }

  leave(at: number): void {
    this.end = at + FADE;
    for (const { gain } of [this.dry, this.wet]) gain.setTargetAtTime(0, at, FADE / 5);
  }

  /** The last notes and their echo also ended. */
  get gone(): boolean { return this.music.ctx.currentTime > this.end + 1; }

  close(): false {
    this.dry.disconnect();
    this.wet.disconnect();
    return false;
  }

  schedule(until: number): void {
    // After a long stop, continue from now. Do not play the lost bars together.
    const now = this.music.ctx.currentTime;
    if (this.next < now) this.next = now + 0.1;
    for (; this.next < Math.min(until, this.end); this.next += this.length) this.play(this.next);
  }

  private play(at: number): void {
    const { song } = this, { beat, drone } = song, { phrase, voices, drums, strum } = song.parts[this.part];
    const { chords, tune } = PHRASES[phrase], texts = tune.split('|');
    const chord = CHORDS[chords.split(' ')[this.bar]], last = this.bar === texts.length - 1;
    for (let i = 0; i < BAR; i++) {
      const string = strum[i], hit = DRUMS[(drums && last && song.fill || drums)[i]];
      if (string >= '0') this.pluck(song.strings, chord[Number(string)], at + i * beat, (i === 0 ? 0.5 : i === 3 ? 0.34 : 0.26) * song.strumVolume);
      if (hit) this.beat(hit[0], at + i * beat, hit[1] * song.drumVolume);
    }
    if (this.count % drone.bars === 0) this.drone(at, this.length * drone.bars, this.count / drone.bars);
    for (const { midi, at: start, length } of parseBar(texts[this.bar]).notes) {
      for (const voice of voices) {
        const when = at + start * beat;
        if (!isPlucked(voice)) { this.sing(voice, midi, when, length * beat); continue; }
        const { up, volume, again } = PLUCKED[voice];
        this.pluck(voice, midi + up, when, volume);
        if (again && length >= 3) for (let i = 2; i < length; i++) this.pluck(voice, midi + up, when + i * beat, volume * 0.35);
      }
    }
    this.count++;
    if (!last) { this.bar++; return; }
    this.bar = 0;
    if (++this.part === song.parts.length) this.part = song.loop ?? 0;
  }

  /** A plucked string, by the Karplus-Strong method. */
  private pluck(kind: Plucked, midi: number, at: number, volume: number): void {
    const { ctx } = this.music, { soft, hold, fade } = PLUCKED[kind], rate = ctx.sampleRate, period = Math.round(rate / hertz(midi));
    const start = at + Math.random() * 0.012, length = hold + fade * 3.75;
    if (!this.music.take(start, start + length)) return;
    const key = `${kind} ${midi}`;
    let buffer = this.strings.get(key);
    if (!buffer) {
      buffer = ctx.createBuffer(1, rate * (length + 0.1), rate);
      const data = buffer.getChannelData(0);
      let level = 0;
      for (let i = 0; i <= period; i++) data[i] = level += (Math.random() * 2 - 1 - level) * soft;
      const mean = data.subarray(0, period + 1).reduce((a, b) => a + b, 0) / (period + 1);
      for (let i = 0; i <= period; i++) data[i] -= mean;
      for (let i = period + 1; i < data.length; i++) data[i] = 0.4985 * (data[i - period] + data[i - period - 1]);
      this.strings.set(key, buffer);
    }
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    // The string has a whole number of samples. This corrects its pitch.
    source.playbackRate.value = hertz(midi) * (period + 0.5) / rate;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.setTargetAtTime(0, start + hold, fade);
    source.connect(gain).connect(this.channel(0.35));
    source.start(start);
    source.stop(start + length);
  }

  private beat(kind: keyof typeof SKINS, at: number, volume: number): void {
    const { ctx } = this.music, source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = this.music.drum(kind);
    if (!this.music.take(at, at + source.buffer.duration)) return;
    // A hand never hits twice in the same way.
    source.playbackRate.value = 0.97 + Math.random() * 0.06;
    gain.gain.value = volume * (0.85 + Math.random() * 0.15);
    source.connect(gain).connect(this.channel(0.25));
    source.start(at);
  }

  private sing(kind: Sung, midi: number, at: number, length: number): void {
    const { ctx } = this.music, { harmonics, volume, attack, slide, vibrato: [speed, cents], up, wet } = SUNG[kind], end = at + length + 0.4;
    if (!this.music.take(at, end)) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain(), vibrato = ctx.createOscillator(), depth = ctx.createGain();
    const rise = Math.min(attack, length * 0.5);
    osc.setPeriodicWave(this.music.wave(harmonics));
    osc.frequency.value = hertz(midi + up);
    osc.detune.setValueAtTime(slide, at);
    osc.detune.linearRampToValueAtTime(0, at + rise);
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + rise);
    gain.gain.setTargetAtTime(0, at + Math.max(rise, length - 0.08), 0.07);
    vibrato.frequency.value = speed;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(cents, at + Math.max(0.4, length));
    vibrato.connect(depth).connect(osc.detune);
    osc.connect(gain).connect(this.channel(wet));
    for (const o of [osc, vibrato]) { o.start(at); o.stop(end); }
  }

  /** The home notes stay under all the chords. */
  private drone(at: number, length: number, turn: number): void {
    const { ctx } = this.music, { notes, tone, volume } = this.song.drone, tones = DRONES[tone];
    for (const midi of notes) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.setPeriodicWave(this.music.wave(tones[turn % tones.length]));
      osc.frequency.value = hertz(midi);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(volume, at + length * 0.5);
      gain.gain.linearRampToValueAtTime(0, at + length * 1.5);
      osc.connect(gain).connect(this.channel(0.3));
      osc.start(at);
      osc.stop(at + length * 1.5);
    }
  }

  /** All the notes with the same echo share one channel. */
  private channel(wet: number): GainNode {
    let channel = this.channels.get(wet);
    if (!channel) {
      const send = this.music.ctx.createGain();
      channel = this.music.ctx.createGain();
      send.gain.value = wet;
      channel.connect(this.dry);
      channel.connect(send).connect(this.wet);
      this.channels.set(wet, channel);
    }
    return channel;
  }
}
