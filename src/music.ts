// A slow tune in the Dorian mode, in 6/8: a lute, a recorder, and a low drone. It is synthesized, like the rest of the sound.

/** The length of one eighth note, in seconds. */
const BEAT = 0.37;
export const BAR = 6;

/** Letters are notes from middle C. A comma lowers an octave, an apostrophe raises one, `z` is a rest, and the number is the length. */
export const PHRASES = {
  a: { chords: 'D C D A F C C D', tune: 'd2 e f2 g | e2 d c3 | d2 f a2 g | a5 z | c\'2 b a2 g | g2 e c2 e | f e d e2 c | d5 z' },
  b: { chords: 'F C G D F G A D', tune: 'a2 c\' c\'2 d\' | c\'2 b g3 | b2 a g2 b | a5 z | a2 c\' d\'2 c\' | b2 g d2 g | a g e c2 e | d5 z' },
};

type Voice = 'none' | 'lute' | 'recorder';
const SONG: [phrase: keyof typeof PHRASES, voice: Voice][] = [
  ['a', 'none'], ['a', 'recorder'], ['b', 'recorder'], ['a', 'lute'], ['b', 'none'], ['b', 'lute'], ['a', 'recorder'],
];

/** Four strings for each chord, from low to high, as MIDI notes. */
const CHORDS: Record<string, number[]> = {
  D: [50, 57, 62, 65], C: [48, 55, 60, 64], A: [45, 52, 57, 60], F: [41, 53, 57, 60], G: [43, 50, 55, 59],
};
const ARPEGGIO = [0, 1, 2, 3, 2, 1];
const SCALE: Record<string, number> = { c: 60, d: 62, e: 64, f: 65, g: 67, a: 69, b: 71 };

export interface Note { midi: number; at: number; length: number }

/** Reads one bar. A rest has no note. */
export function parseBar(text: string): { notes: Note[]; length: number } {
  const notes: Note[] = [];
  let at = 0;
  for (const [, letter, octave, count] of text.matchAll(/([a-gz])([',]?)(\d?)/g)) {
    const length = Number(count || 1);
    if (letter !== 'z') notes.push({ midi: SCALE[letter] + (octave === '\'' ? 12 : octave === ',' ? -12 : 0), at, length });
    at += length;
  }
  return { notes, length: at };
}

const BARS = SONG.flatMap(([name, voice]) => {
  const chords = PHRASES[name].chords.split(' ');
  return PHRASES[name].tune.split('|').map((text, i) => ({ chord: CHORDS[chords[i]], notes: parseBar(text).notes, voice }));
});
export const SONG_LENGTH = BARS.length * BAR * BEAT;

const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

export class Music {
  private readonly ctx: BaseAudioContext;
  private readonly dry: GainNode;
  private readonly wet: ConvolverNode;
  private readonly strings = new Map<number, AudioBuffer>();
  private bar = 0;
  private next = 0;

  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.dry = ctx.createGain();
    this.wet = ctx.createConvolver();
    this.wet.buffer = this.hall();
    this.dry.connect(out);
    this.wet.connect(out);
  }

  /** Adds the bars that start before `until`. Call it often with a time that is a little ahead of the clock. */
  schedule(until: number): void {
    // After a long stop, continue from now. Do not play the lost bars together.
    this.next = Math.max(this.next, this.ctx.currentTime + 0.1);
    for (; this.next < until; this.next += BAR * BEAT) this.play(BARS[this.bar++ % BARS.length], this.next);
  }

  private play(bar: (typeof BARS)[number], at: number): void {
    ARPEGGIO.forEach((string, i) => this.pluck(bar.chord[string], at + i * BEAT, i === 0 ? 0.5 : i === 3 ? 0.34 : 0.26));
    this.drone(at, BAR * BEAT);
    for (const n of bar.notes) {
      const start = at + n.at * BEAT;
      if (bar.voice === 'lute') this.pluck(n.midi + 12, start, 0.42);
      if (bar.voice === 'recorder') this.blow(n.midi, start, n.length * BEAT);
    }
  }

  /** A plucked string, by the Karplus-Strong method. */
  private pluck(midi: number, at: number, volume: number): void {
    const { ctx } = this, rate = ctx.sampleRate, period = Math.round(rate / hertz(midi));
    let buffer = this.strings.get(midi);
    if (!buffer) {
      buffer = ctx.createBuffer(1, rate * 2.5, rate);
      const data = buffer.getChannelData(0);
      let soft = 0;
      for (let i = 0; i <= period; i++) data[i] = soft += (Math.random() * 2 - 1 - soft) * 0.35;
      const mean = data.subarray(0, period + 1).reduce((a, b) => a + b, 0) / (period + 1);
      for (let i = 0; i <= period; i++) data[i] -= mean;
      for (let i = period + 1; i < data.length; i++) data[i] = 0.4985 * (data[i - period] + data[i - period - 1]);
      this.strings.set(midi, buffer);
    }
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    // The string has a whole number of samples. This corrects its pitch.
    source.playbackRate.value = hertz(midi) * (period + 0.5) / rate;
    const start = at + Math.random() * 0.012;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.setTargetAtTime(0, start + 0.9, 0.4);
    this.send(source.connect(gain), 0.35);
    source.start(start);
    source.stop(start + 2.4);
  }

  private blow(midi: number, at: number, length: number): void {
    const { ctx } = this, gain = ctx.createGain(), vibrato = ctx.createOscillator(), depth = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(0.13, at + 0.09);
    gain.gain.setTargetAtTime(0, at + length - 0.08, 0.07);
    vibrato.frequency.value = 4.6;
    depth.gain.setValueAtTime(0, at);
    depth.gain.linearRampToValueAtTime(7, at + Math.max(0.4, length));
    vibrato.connect(depth);
    const end = at + length + 0.4;
    for (const [harmonic, volume] of [[1, 1], [2, 0.12], [3, 0.05]]) {
      const osc = ctx.createOscillator(), level = ctx.createGain();
      osc.frequency.value = hertz(midi) * harmonic;
      level.gain.value = volume;
      depth.connect(osc.detune);
      osc.connect(level).connect(gain);
      osc.start(at);
      osc.stop(end);
    }
    vibrato.start(at);
    vibrato.stop(end);
    this.send(gain, 0.6);
  }

  /** D and A stay under all the chords. */
  private drone(at: number, length: number): void {
    const { ctx } = this;
    for (const midi of [50, 57]) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.frequency.value = hertz(midi);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.045, at + length * 0.5);
      gain.gain.linearRampToValueAtTime(0, at + length * 1.5);
      osc.connect(gain);
      this.send(gain, 0.3);
      osc.start(at);
      osc.stop(at + length * 1.5);
    }
  }

  private send(from: AudioNode, wet: number): void {
    const gain = this.ctx.createGain();
    gain.gain.value = wet;
    from.connect(this.dry);
    from.connect(gain).connect(this.wet);
  }

  /** The echo of a stone hall. */
  private hall(): AudioBuffer {
    const { sampleRate } = this.ctx, buffer = this.ctx.createBuffer(2, sampleRate * 2, sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = buffer.getChannelData(c);
      let soft = 0;
      for (let i = 0; i < data.length; i++) data[i] = soft += ((Math.random() * 2 - 1) * Math.exp(-i / sampleRate / 0.45) - soft) * 0.3;
    }
    return buffer;
  }
}
