import { type Bench, noiseBuffer, type Path, type Vowel, VOWELS } from './synth';

/** What makes one throat different from another. Made up from how large and how old a figure looks; no real voice has been measured or copied. */
export interface Throat {
  /** scales the resonances: 0.8 a giant, 1 a man, 1.17 a woman, 1.3 somebody tiny */
  tract: number;
  /** 0 young to 1 old: the pitch trembles more and more air gets past */
  age: number;
  /** 0 clear to 1 hoarse */
  rough: number;
}

const OPEN: readonly Vowel[] = Object.values(VOWELS), LIPS: Vowel = [260, 850, 2200];
/** Hertz: the fourth and fifth resonance, which hardly move, and how wide each of the five is; and how loud they are. */
const UPPER = [3400, 4400] as const, WIDTHS = [85, 105, 150, 220, 320] as const, SHARE = [1, 0.95, 0.75, 0.5, 0.3] as const;

const waves = new WeakMap<BaseAudioContext, PeriodicWave>();
/** The vocal cords open slowly and close fast: weaker overtones than a sawtooth and their phases apart, so that nothing buzzes. */
function cords(ctx: BaseAudioContext): PeriodicWave {
  let w = waves.get(ctx);
  if (!w) {
    const n = 72, re = new Float32Array(n), im = new Float32Array(n);
    for (let k = 1; k < n; k++) { const a = k ** -1.35, turn = 0.021 * k * k + (k % 2) * 0.5; re[k] = a * Math.cos(turn); im[k] = a * Math.sin(turn); }
    waves.set(ctx, w = ctx.createPeriodicWave(re, im));
  }
  return w;
}

/** A looped noise that begins anywhere. */
function hiss(b: Bench, colour: 'white' | 'brown', at: number, end: number): AudioBufferSourceNode {
  const s = b.ctx.createBufferSource(); s.buffer = noiseBuffer(colour); s.loop = true; s.start(at, b.rng.range(0, 1.4)); s.stop(end); return s;
}
function filter(b: Bench, type: BiquadFilterType, f: number, q = 0): BiquadFilterNode { const n = b.ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; return n; }
function amp(b: Bench, gain: number): GainNode { const g = b.ctx.createGain(); g.gain.value = gain; return g; }

/** Cords that never hold a pitch quite still. */
function source(b: Bench, at: number, end: number, who: Throat): { osc: OscillatorNode; out: GainNode } {
  const osc = b.ctx.createOscillator(), out = amp(b, 1), drift = hiss(b, 'brown', at, end).connect(filter(b, 'lowpass', 9)), shake = b.ctx.createOscillator();
  osc.setPeriodicWave(cords(b.ctx)); drift.connect(amp(b, 130 + 190 * who.age)).connect(osc.detune); drift.connect(amp(b, 0.7)).connect(out.gain);
  shake.frequency.value = b.rng.range(4.6, 5.8); shake.connect(amp(b, 6 + 26 * who.age)).connect(osc.detune); shake.start(at); shake.stop(end);
  osc.connect(out); osc.start(at); osc.stop(end);
  return { osc, out };
}

export interface Call {
  at?: number; dur: number; gain: number;
  f: Path; who: Throat;
  from: Vowel; into?: Vowel;
  attack?: number;
  /** air before the tone, and air at its end, 0 to 1 */
  breath?: number; puff?: number;
  /** how much it growls */
  growl?: number;
  /** the lips are closed first */
  lips?: boolean;
  pan?: number; wet?: number;
}

/** One syllable that is called out. */
export function call(b: Bench, o: Call): void {
  const { ctx } = b, { who, dur, from, into = from } = o, at = o.at ?? 0, end = at + dur + 0.02, a = Math.min(o.attack ?? 0.035, dur * 0.4), air = 0.05 + 0.1 * who.age + 0.08 * who.rough;
  const { osc, out } = source(b, at, end, who), sum = amp(b, 1), env = ctx.createGain(), curve = new Float32Array(65);
  b.path(osc.frequency, o.f, at);
  let tone: AudioNode = out;
  if (o.growl) {
    // every second beat of the cords is weaker
    const half = ctx.createOscillator(), rough = amp(b, 1 - o.growl / 3); b.path(half.frequency, o.f, at, 0.5); half.connect(amp(b, o.growl / 3)).connect(rough.gain); half.start(at); half.stop(end); tone = out.connect(rough);
  }
  // the chest
  tone.connect(filter(b, 'lowpass', 240)).connect(amp(b, 0.05)).connect(sum);
  const wind = hiss(b, 'white', at, end).connect(amp(b, air));
  WIDTHS.forEach((wide, i) => {
    const goal = (v: Vowel) => (v[i] ?? UPPER[i - 3]) * who.tract, f = filter(b, 'bandpass', goal(from), goal(from) / (wide * (1 + 0.35 * who.age)));
    f.frequency.setValueAtTime(o.lips ? (LIPS[i] ?? UPPER[i - 3]) * who.tract : goal(from), at);
    if (o.lips) f.frequency.linearRampToValueAtTime(goal(from), at + 0.055);
    f.frequency.linearRampToValueAtTime(goal(into), at + dur * 0.8);
    tone.connect(f); if (i) wind.connect(f);
    // neighbours turned round: between two resonances nothing is wiped out
    f.connect(amp(b, SHARE[i] * (i % 2 ? -1 : 1))).connect(sum);
  });
  for (let i = 0; i <= 64; i++) { const t = (i / 64) * dur, up = Math.min(1, t / a), down = Math.min(1, (dur - t) / (dur * 0.38)); curve[i] = o.gain * 9 * Math.sin((up * Math.PI) / 2) ** 2 * (1 - (0.3 * t) / dur) * Math.sin((down * Math.PI) / 2) ** 2; }
  env.gain.value = 0; env.gain.setValueCurveAtTime(curve, at, dur);
  b.mix(sum.connect(env), o.pan, o.wet);
  const tract = (v: Vowel, n: number) => v[n] * who.tract;
  if (o.breath) b.noise({ at: Math.max(0, at - 0.03), dur: Math.min(0.13, dur * 0.6), attack: 0.03, gain: o.gain * o.breath * 0.3, shape: 'swell', bp: tract(from, 1) * 1.15, q: 1.1, pan: o.pan, wet: o.wet });
  if (o.puff) b.noise({ colour: 'pink', at: at + dur * 0.62, dur: dur * 0.38 + 0.1, attack: 0.05, gain: o.gain * o.puff * 0.32, shape: 'swell', bp: [[0, tract(into, 1) * 1.3], [0.2, tract(into, 0) * 1.4]], q: 0.9, pan: o.pan, wet: o.wet });
}

export interface Talk { hz: number; who: Throat; gain: number; from: number; to: number; /** seconds of silence between two sentences */ rest?: readonly [number, number]; /** nothing above this many hertz: how far away they are */ top?: number; pan?: number; wet?: number }

/** Somebody talks, and nobody understands a word: syllables by chance, with the melody of a sentence. */
export function talk(b: Bench, o: Talk): void {
  const { ctx, rng: r } = b, { who, hz, gain, from, to, rest = [0.35, 2.2] } = o, end = to + 0.1, { osc, out } = source(b, 0, end, who), env = ctx.createGain(), sum = amp(b, 7), lid = filter(b, 'lowpass', o.top ?? 7000), teeth = ctx.createGain();
  const bands = WIDTHS.slice(0, o.top ? 3 : 5).map((wide, i) => { const f = filter(b, 'bandpass', (LIPS[i] ?? UPPER[i - 3]) * who.tract, ((OPEN[0][i] ?? UPPER[i - 3]) * who.tract) / (wide * 1.4)); out.connect(f); f.connect(amp(b, SHARE[i] * (i % 2 ? -1 : 1))).connect(sum); return f; });
  out.connect(filter(b, 'lowpass', 240)).connect(amp(b, 0.05)).connect(sum);
  env.gain.value = 0; teeth.gain.value = 0;
  if (!o.top) hiss(b, 'white', 0, end).connect(filter(b, 'bandpass', 4300 * who.tract, 1.3)).connect(teeth).connect(lid);
  let t = from;
  while (t < to - 0.5) {
    const n = 4 + r.int(7), asks = r.chance(0.25);
    for (let i = 0; i < n && t < to - 0.35; i++) {
      const last = i === n - 1, strong = i % 3 === 1 || last, len = (strong ? r.range(0.16, 0.25) : r.range(0.09, 0.15)) * (1 + who.age * 0.2), v = r.pick(OPEN), melody = 1.14 - (0.26 * i) / n + (strong ? 0.09 : 0) + (last && asks ? 0.3 : 0);
      osc.frequency.setTargetAtTime(hz * melody * r.range(0.95, 1.05), t, 0.035);
      if (last && !asks) osc.frequency.setTargetAtTime(hz * 0.8, t + len * 0.4, 0.05);
      // tongue and lips close, and open again for the next vowel
      bands.forEach((f, k) => { if (k < 3) { if (r.chance(0.6)) f.frequency.setTargetAtTime(LIPS[k] * who.tract * r.range(0.95, 1.4), t, 0.012); f.frequency.setTargetAtTime(v[k] * who.tract * r.range(0.93, 1.07), t + 0.03, 0.028); } });
      env.gain.setTargetAtTime(gain * (strong ? r.range(0.8, 1) : r.range(0.45, 0.7)), t + 0.02, 0.018);
      env.gain.setTargetAtTime(gain * r.range(0.04, 0.3), t + len * 0.74, 0.02);
      if (!o.top && r.chance(0.35)) { teeth.gain.setTargetAtTime(gain * r.range(0.02, 0.06), t - 0.01 + len * 0.8, 0.012); teeth.gain.setTargetAtTime(0, t + len * 0.8 + 0.05, 0.015); }
      t += len;
    }
    env.gain.setTargetAtTime(0, t, 0.035); t += r.range(rest[0], rest[1]);
  }
  sum.connect(env).connect(lid); b.mix(lid, o.pan, o.wet);
}

/** Somebody out of a crowd: a pitch and a throat that belong together. */
export function anybody(b: Bench): { hz: number; who: Throat } {
  const r = b.rng, woman = r.chance(0.48), t = r.next();
  return { hz: woman ? 172 + 70 * t : 92 + 48 * t, who: { tract: (woman ? 1.1 : 0.92) + 0.12 * t, age: r.next() * 0.9, rough: r.next() * 0.5 } };
}
