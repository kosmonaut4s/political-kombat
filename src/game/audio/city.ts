import { bed, murmur } from './ambience';
import { type Bench, render, type Room, seamless, sweep, VOWELS } from './synth';

/** The open city at night in the rain. Which of them are heard where is decided in src/world/sound. */
export type CityId = 'wind' | 'rain' | 'leaves' | 'traffic' | 'crowd' | 'water' | 'neon' | 'stall' | 'rotor' | 'car' | 'siren' | 'tram' | 'station' | 'pigeons' | 'boom' | 'crackle';

interface Recipe {
  /** of a loop without the overlap for its seam */
  seconds: number;
  variants: number;
  /** average level of a loop, highest level of everything else */
  level: number;
  /** samples per second: a file is half as large and a dark sound loses nothing */
  rate: 22050 | 32000;
  /** played round and round. All of them are mono: whoever wants two sides takes the same loop half a round later for the other ear. */
  loop?: true;
  room?: Room;
  build(b: Bench, dur: number): void;
}

const OVERLAP = 1;

/** Very short noises scattered over a sound: drops, sparks, fat that spits. `late`: above 1 most of them come early. */
function taps(b: Bench, dur: number, o: { count: number; gain: number; low: number; high: number; long: number; q: number; from?: number; late?: number; wet?: number }) {
  const r = b.rng, to = b.bus(0, o.wet ?? 0), from = o.from ?? 0;
  for (let i = 0; i < o.count; i++) {
    const t = r.next() ** (o.late ?? 1), len = o.long * r.range(0.35, 1);
    b.noise({ at: from + t * (dur - from - o.long - 0.02), dur: len, gain: o.gain * r.range(0.2, 1) * (o.late ? 1 - t * 0.7 : 1), bp: Math.exp(r.range(Math.log(o.low), Math.log(o.high))), q: o.q, attack: 0.0006, to });
  }
}

/** A drop that falls into water drags a little air along, and that bubble sings: short, and higher at its end. */
function bubbles(b: Bench, dur: number, o: { count: number; gain: number; low: number; high: number; wet: number }) {
  const r = b.rng, to = b.bus(0, o.wet);
  for (let i = 0; i < o.count; i++) { const f = r.range(o.low, o.high), len = 26 / f + 0.012; b.tone({ at: r.range(0, dur - len - 0.02), f: sweep(f, f * r.range(1.25, 1.7), len), dur: len, gain: o.gain * r.range(0.2, 1), shape: 'swell', attack: len * 0.2, to }); }
}

export const CITY: Record<CityId, Recipe> = {
  // ------------------------------------------------ all over the city
  wind: {
    seconds: 7, variants: 1, level: 0.02, rate: 22050, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.6, low: 190, high: 560, q: 1.5, step: 1.5 });
      bed(b, dur, { colour: 'brown', gain: 0.5, low: 60, high: 130, q: 0.7 });
      bed(b, dur, { colour: 'pink', gain: 0.07, low: 760, high: 1150, q: 9, step: 1.1 });
    },
  },
  rain: {
    seconds: 6, variants: 1, level: 0.02, rate: 32000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'white', gain: 0.2, low: 7000, high: 11000, hp: 1500 });
      bed(b, dur, { colour: 'pink', gain: 0.2, low: 900, high: 1900, q: 0.6 });
      taps(b, dur, { count: 240, gain: 0.5, low: 1700, high: 7500, long: 0.016, q: 2.4 });
      bubbles(b, dur, { count: 26, gain: 0.12, low: 850, high: 2300, wet: 0 });
    },
  },
  // heavier drops that fall from leaf to leaf, softer and lower than on stone
  leaves: {
    seconds: 5, variants: 1, level: 0.02, rate: 22050, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.4, low: 800, high: 1700, q: 0.7, step: 0.9 });
      taps(b, dur, { count: 380, gain: 0.8, low: 480, high: 3200, long: 0.026, q: 1.3 });
    },
  },
  traffic: {
    seconds: 8, variants: 1, level: 0.02, rate: 22050, loop: true, room: 'space', build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'brown', gain: 0.8, low: 75, high: 170, q: 0.6 });
      bed(b, dur, { colour: 'pink', gain: 0.24, low: 260, high: 540, q: 0.9, step: 2 });
      // a few that one can tell apart
      for (let i = 0; i < 5; i++) {
        const len = r.range(2.4, 3.6), at = 0.2 + (i / 5) * (dur - 4) + r.range(0, 0.3), f = r.range(96, 150);
        b.noise({ colour: 'pink', at, dur: len, gain: 0.34, shape: 'swell', bp: [[0, 330], [len / 2, 620], [len, 300]], q: 1.2, wet: 0.3 });
        b.tone({ type: 'sawtooth', at, f: [[0, f * 1.04], [len * 0.42, f * 1.03], [len * 0.58, f * 0.97], [len, f * 0.96]], dur: len, gain: 0.07, shape: 'swell', lp: 480, wet: 0.3 });
      }
    },
  },

  // ------------------------------------------------ what is near
  crowd: { seconds: 8, variants: 1, level: 0.03, rate: 22050, loop: true, room: 'hall', build(b, dur) { murmur(b, dur, { voices: 13, gain: 1, wet: 0.3, top: 1900 }); } },
  water: {
    seconds: 6, variants: 1, level: 0.025, rate: 22050, loop: true, build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'pink', gain: 0.2, low: 380, high: 800, q: 0.8, step: 0.7 });
      // small waves that slap against the wall of the quay
      for (let t = 0.05; t < dur - 0.9; t += r.range(0.4, 0.95)) { const f = r.range(0.8, 1.25); b.noise({ colour: 'pink', at: t, dur: r.range(0.4, 0.8), attack: 0.11, gain: r.range(0.3, 0.8), shape: 'swell', bp: [[0, 420 * f], [0.14, 980 * f], [0.4, 380 * f]], q: 1.2, wet: 0.2 }); }
      bubbles(b, dur, { count: 60, gain: 0.3, low: 300, high: 950, wet: 0.25 });
    },
  },
  neon: {
    seconds: 5, variants: 1, level: 0.03, rate: 22050, loop: true, build(b, dur) {
      // a quarter of a wave more than fits into the loop: where its end lies over its beginning both add up to the same loudness
      for (const [f, gain] of [[100, 0.42], [200, 0.4], [300, 0.3], [400, 0.22], [600, 0.17], [800, 0.1], [1200, 0.07], [1900, 0.035]] as const) b.tone({ f: f + 0.05, dur, gain, shape: 'hold', attack: 0.01 });
      // loose contacts
      for (let i = 0; i < 6; i++) b.noise({ at: b.rng.range(0.1, dur - 0.4), dur: b.rng.range(0.05, 0.2), gain: 0.3, hp: 2400, shape: 'hold', attack: 0.004, release: 0.02, am: [100, 1] });
      taps(b, dur, { count: 34, gain: 0.7, low: 2200, high: 7500, long: 0.01, q: 1.6 });
    },
  },
  // something fries on a hot plate
  stall: {
    seconds: 3, variants: 1, level: 0.03, rate: 32000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'white', gain: 0.2, low: 7000, high: 12000, hp: 2600, step: 0.3 });
      bed(b, dur, { colour: 'pink', gain: 0.1, low: 900, high: 1700, q: 0.8, step: 0.5 });
      taps(b, dur, { count: 170, gain: 0.7, low: 2200, high: 9500, long: 0.009, q: 2 });
    },
  },
  // far up: of the blades only the beat is left
  rotor: {
    seconds: 3, variants: 1, level: 0.03, rate: 22050, loop: true, build(b, dur) {
      b.noise({ colour: 'brown', dur, gain: 0.8, shape: 'hold', attack: 0.01, lp: 260, am: [11, 1] });
      b.noise({ colour: 'pink', dur, gain: 0.5, shape: 'hold', attack: 0.01, bp: 560, q: 0.8, am: [11, 0.9] });
      b.tone({ f: 610 + 1 / 12, dur, gain: 0.04, shape: 'hold', attack: 0.01 });
    },
  },

  // ------------------------------------------------ now and then
  // it is beside the listener after PASS seconds; what comes sounds higher than what goes
  car: {
    seconds: 2.7, variants: 2, level: 0.5, rate: 22050, build(b, dur) {
      const f = b.rng.range(0.84, 1.2), end = dur - 0.1, by = PASS;
      b.noise({ colour: 'pink', dur: end, gain: 0.9, shape: 'swell', attack: by, bp: [[0, 400 * f], [by - 0.15, 920 * f], [by + 0.25, 640 * f], [end, 290 * f]], q: 1.1, wet: 0.12 });
      for (const [k, gain] of [[1, 0.3], [1.5, 0.17], [2.01, 0.14], [3.02, 0.07]] as const) b.tone({ type: 'sawtooth', f: [[0, 176 * k * f], [by - 0.3, 174 * k * f], [by + 0.3, 158 * k * f], [end, 156 * k * f]], dur: end, gain, shape: 'swell', attack: by, lp: [[0, 600], [by, 2400], [end, 480]], vib: [6, 8], wet: 0.12 });
      // the wet road behind it
      b.noise({ at: 0.5, dur: end - 0.5, gain: 0.26, shape: 'swell', attack: by - 0.3, hp: 2600 });
      b.tone({ f: [[0, 76 * f], [by, 72 * f], [end, 62 * f]], dur: end, gain: 0.3, shape: 'swell', attack: by });
    },
  },
  // two notes a fourth apart, from behind many houses
  siren: {
    seconds: 6.4, variants: 1, level: 0.3, rate: 22050, room: 'space', build(b) {
      for (let i = 0; i < 6; i++) b.tone({ type: 'sawtooth', at: i * 0.72, f: (i % 2 ? 582 : 436) * (1.012 - i * 0.004), dur: 0.72, gain: 0.3 * Math.sin((Math.PI * (i + 0.6)) / 6.2), shape: 'hold', attack: 0.02, release: 0.05, lp: 1250, wet: 0.6 });
    },
  },
  tram: {
    seconds: 2.2, variants: 1, level: 0.35, rate: 22050, room: 'hall', build(b) {
      for (const at of [0, 0.27]) { b.metal({ f: 1240, ratios: [1, 2.02, 2.74, 3.9, 5.1], at, dur: 1.4, gain: 0.34, attack: 0.002, wet: 0.35 }); b.noise({ at, dur: 0.012, gain: 0.3, bp: 3400, q: 1.5, wet: 0.3 }); }
    },
  },
  // three notes and then somebody who says something important. The loudspeaker has neither bass nor treble, and the hall takes the rest.
  station: {
    seconds: 6, variants: 1, level: 0.4, rate: 22050, room: 'hall', build(b) {
      const r = b.rng, box = b.ctx.createBiquadFilter(), lid = b.ctx.createBiquadFilter(), vowels = Object.values(VOWELS);
      box.type = 'highpass'; box.frequency.value = 480; lid.type = 'lowpass'; lid.frequency.value = 2500;
      b.mix(box.connect(lid), 0, 0.6);
      [587.33, 783.99, 659.25].forEach((f, i) => { for (const [k, gain] of [[1, 0.5], [2, 0.16]] as const) b.tone({ f: f * k, at: i * 0.32, dur: 0.95, gain, attack: 0.012, to: box }); });
      let at = 1.5;
      for (const words of [9, 7]) {
        for (let i = 0; i < words; i++) {
          const len = r.range(0.12, 0.2), f = 214 * (1.12 - (0.28 * i) / words) * r.range(0.95, 1.06);
          b.vocal({ f: [[0, f], [len * 0.4, f * 1.05], [len, f * 0.95]], at, dur: len + 0.03, gain: 0.8, shape: 'swell', attack: 0.04, from: r.pick(vowels), into: r.pick(vowels), tract: 1.15, to: box });
          if (r.chance(0.6)) b.noise({ at: at + len - 0.03, dur: 0.06, gain: 0.3, shape: 'swell', bp: r.range(1600, 2400), q: 1, to: box });
          at += len + (r.chance(0.25) ? 0.09 : 0.015);
        }
        at += 0.3;
      }
    },
  },
  // four of them; their wings clap against each other when they start
  pigeons: {
    seconds: 1.2, variants: 2, level: 0.35, rate: 32000, build(b) {
      const r = b.rng;
      for (let bird = 0; bird < 4; bird++) {
        const f = r.range(0.85, 1.2);
        for (let n = 0, at = r.range(0, 0.2), gap = r.range(0.056, 0.068); n < 11; n++, at += gap, gap *= 1.05) {
          const gain = (1 - n / 12) * r.range(0.6, 1);
          b.noise({ colour: 'pink', at, dur: 0.05, gain, shape: 'swell', bp: sweep(1600 * f, 640 * f, 0.045), q: 0.9, wet: 0.06 });
          if (n < 4) b.noise({ at, dur: 0.008, gain: gain * 0.6, bp: 2600 * f, q: 1.2, wet: 0.1 });
        }
      }
    },
  },

  // ------------------------------------------------ fireworks
  // small loudspeakers have no use for the thud, they get its body; the houses send it back, duller each time
  boom: {
    seconds: 2.8, variants: 2, level: 0.9, rate: 22050, room: 'space', build(b) {
      const f = b.rng.range(0.88, 1.12);
      b.tone({ f: [[0, 122 * f], [0.06, 64 * f], [0.7, 36 * f]], dur: 0.85, gain: 0.8, attack: 0.004, drive: 2 });
      b.noise({ dur: 0.5, gain: 1.1, lp: sweep(1700 * f, 180, 0.34), hp: 60, attack: 0.003, drive: 1.6, wet: 0.25 });
      for (const [at, gain, lp] of [[0.23, 0.42, 720], [0.47, 0.26, 480], [0.83, 0.16, 340]] as const) { b.noise({ colour: 'pink', at: at * f, dur: 0.5, gain, lp: sweep(lp, 120, 0.36), attack: 0.016, wet: 0.4 }); b.tone({ at: at * f, f: sweep(74 * f, 40, 0.3), dur: 0.4, gain: gain * 0.7, attack: 0.012 }); }
      b.noise({ colour: 'brown', at: 0.08, dur: 2, gain: 0.26, lp: sweep(460, 100, 1.6), attack: 0.12, wet: 0.3 });
    },
  },
  crackle: { seconds: 1.9, variants: 1, level: 0.45, rate: 32000, room: 'hall', build(b, dur) { taps(b, dur - 0.3, { count: 170, gain: 1, low: 1500, high: 8500, long: 0.011, q: 1.5, late: 1.6, wet: 0.16 }); } },
};
/** Seconds after which a car is beside the listener. */
export const PASS = 1.15;

export const CITY_IDS = Object.keys(CITY) as CityId[];

export async function renderCity(id: CityId, variant: number): Promise<AudioBuffer> {
  const { seconds, level, loop, room, rate, build } = CITY[id], dur = seconds + (loop ? OVERLAP : 0), seed = CITY_IDS.indexOf(id) * 89 + variant * 17 + 5;
  const raw = await render(dur, (b) => build(b, dur), { room, rate, seed, ...(loop ? { rms: level, trim: false } : { peak: level }) });
  return loop ? seamless(raw, OVERLAP) : raw;
}
