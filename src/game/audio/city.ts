import { bed, fit, murmur } from './ambience';
import { call, talk, type Throat } from './speech';
import { type Bench, render, type Room, seamless, sweep, type Tone, VOWELS } from './synth';

/** The open city at night in the rain. Which of them are heard where is decided in src/world/sound. */
export type CityId =
  | 'wind' | 'draught' | 'rain' | 'leaves' | 'roof' | 'traffic' | 'crowd' | 'water' | 'crickets' | 'neon' | 'vent' | 'stall' | 'rotor'
  | 'moto' | 'bike' | 'scooter' | 'tyres' | 'taxi' | 'rails' | 'boat' | 'patrol' | 'start' | 'brake'
  | 'car' | 'bus' | 'flyer' | 'sbahn' | 'siren' | 'tram' | 'station' | 'clock' | 'pigeons' | 'beep' | 'sayM' | 'sayF' | 'laughM' | 'laughF' | 'boom' | 'crackle'
  | 'holo' | 'factory' | 'throng' | 'grid' | 'advert' | 'clank' | 'hall' | 'metro' | 'steps' | 'whine' | 'doors' | 'warn' | 'horn' | 'squeal'
  | 'cobble' | 'plate' | 'turf' | 'glide' | 'fountain'
  | 'drone' | 'swarm' | 'brush' | 'servo' | 'snap';

interface Recipe {
  /** of a loop without the overlap for its seam */
  seconds: number;
  variants: number;
  /** average level of a loop, highest level of everything else */
  level: number;
  /** samples per second: a file is half as large and a dark sound loses nothing */
  rate: 16000 | 22050 | 32000;
  /** played round and round. All of them are mono: whoever wants two sides takes the same loop half a round later for the other ear. */
  loop?: true;
  room?: Room;
  build(b: Bench, dur: number, variant: number): void;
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

/** Notes that go on for the whole loop. */
function hum(b: Bench, dur: number, notes: readonly (readonly [f: number, gain: number])[], o: Partial<Tone> = {}) { for (const [f, gain] of notes) b.tone({ ...o, f: fit(f, dur - OVERLAP), dur, gain, shape: 'hold', attack: 0.01 }); }
/** A beat that fits into the loop as well. */
const beat = (f: number, dur: number) => Math.round(f * (dur - OVERLAP)) / (dur - OVERLAP);

/** Something drives past at `v` metres a second and `d` metres away, and is beside the listener after `by` seconds: its pitch as it is heard. */
function doppler(f: number, v: number, d: number, by: number, end: number): [number, number][] {
  return Array.from({ length: 17 }, (_, i) => { const t = (i / 16) * end, x = v * (t - by); return [t, (f * 340) / (340 + (v * x) / Math.hypot(x, d))]; });
}
/** Tyres on a wet road: the hiss of the water, and below it the roll of the rubber. */
function wet(b: Bench, o: { by: number; end: number; gain: number; f: number; late?: number }) {
  const { by, end, gain, f } = o;
  b.noise({ colour: 'pink', dur: end, gain, shape: 'swell', attack: by, bp: [[0, 420 * f], [by, 880 * f], [end, 360 * f]], q: 0.8, wet: 0.1 });
  b.noise({ at: 0.25, dur: end - 0.25, gain: gain * 0.42, shape: 'swell', attack: by - 0.15 + (o.late ?? 0), hp: 1500, lp: [[0, 2400], [by, 6200 * f], [end - 0.25, 2200]] });
}

const MAN: Throat = { tract: 1, age: 0.45, rough: 0.3 }, WOMAN: Throat = { tract: 1.15, age: 0.3, rough: 0.12 };
const chuckle = (b: Bench, hz: number, who: Throat) => {
  const r = b.rng, v = r.pick([VOWELS.a, VOWELS.e, VOWELS.o]);
  for (let i = 0, at = 0.05, n = 4 + r.int(3); i < n; i++) { const f = hz * (1.5 - i * 0.09) * r.range(0.96, 1.05); call(b, { f: [[0, f], [0.04, f * 1.1], [0.12, f * 0.86]], at, dur: 0.13, gain: 1 - i * 0.12, who, from: v, breath: 1, puff: 0.3, wet: 0.12 }); at += r.range(0.15, 0.19); }
};

export const CITY: Record<CityId, Recipe> = {
  // ------------------------------------------------ all over the city
  wind: {
    seconds: 10.3, variants: 1, level: 0.02, rate: 16000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'brown', gain: 0.55, low: 55, high: 115, q: 0.7, step: 2.4 });
      bed(b, dur, { colour: 'pink', gain: 0.34, low: 170, high: 360, q: 0.8, step: 1.9 });
      // gusts, each of them climbs and lets go
      for (const [at, len, top] of [[0.3, 3.4, 620], [3.1, 2.6, 460], [5.2, 4.1, 760], [8.4, 2.6, 540]] as const) b.noise({ colour: 'pink', at, dur: len, gain: 0.62, shape: 'swell', attack: len * 0.42, bp: [[0, 190], [len * 0.42, top], [len, 210]], q: 1.3 });
    },
  },
  // it finds the gaps between the houses and whistles in them, never on one note
  draught: {
    seconds: 8.3, variants: 1, level: 0.016, rate: 16000, loop: true, room: 'hall', build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.3, low: 210, high: 340, q: 1.5, step: 1.7 });
      // three gaps, three pipes, none of them holds its note
      for (const [f, q, gain] of [[340, 12, 0.5], [515, 16, 0.32], [830, 20, 0.16]] as const) b.noise({ colour: 'pink', dur, gain, shape: 'hold', attack: 0.01, bp: Array.from({ length: 9 }, (_, i): [number, number] => [(i * dur) / 8, f * b.rng.range(0.86, 1.2)]), q, am: [beat(b.rng.range(0.2, 0.6), dur), 0.7], wet: 0.25 });
    },
  },
  // on stone: soft, with drops that one can tell apart
  rain: {
    seconds: 7.7, variants: 1, level: 0.017, rate: 32000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.17, low: 2800, high: 5400, hp: 1100, step: 0.8 });
      bed(b, dur, { colour: 'pink', gain: 0.16, low: 480, high: 1150, q: 0.7, step: 1.1 });
      // stone, a puddle, and now and then the sheet metal of a sign
      taps(b, dur, { count: 260, gain: 0.42, low: 1500, high: 6800, long: 0.011, q: 1.7 });
      bubbles(b, dur, { count: 62, gain: 0.15, low: 480, high: 1500, wet: 0.08 });
      for (let i = 0; i < 16; i++) b.metal({ f: b.rng.range(780, 1700), ratios: [1, 1.62, 2.41], at: b.rng.range(0.05, dur - 0.3), dur: b.rng.range(0.07, 0.16), gain: b.rng.range(0.02, 0.07), wet: 0.12 });
    },
  },
  // heavier drops that fall from leaf to leaf, softer and lower than on stone, and the leaves themselves
  leaves: {
    seconds: 5.9, variants: 1, level: 0.02, rate: 22050, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.34, low: 700, high: 1900, q: 0.6, step: 1.4 });
      taps(b, dur, { count: 300, gain: 0.75, low: 420, high: 2600, long: 0.028, q: 1.2 });
      for (let i = 0; i < 3; i++) b.noise({ colour: 'pink', at: 0.2 + i * 1.9, dur: b.rng.range(1.6, 2.4), gain: 0.32, shape: 'swell', bp: b.rng.range(1900, 2900), q: 0.7 });
    },
  },
  // from below, whoever stands under it
  roof: {
    seconds: 5.3, variants: 1, level: 0.017, rate: 16000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.3, low: 260, high: 480, q: 0.8 });
      taps(b, dur, { count: 260, gain: 0.9, low: 260, high: 1100, long: 0.034, q: 3, wet: 0.12 });
      // the gutter
      bubbles(b, dur, { count: 42, gain: 0.3, low: 420, high: 1150, wet: 0.2 });
    },
  },
  // a city hums: far tyres, transformers, and somewhere below the note its music is written in
  traffic: {
    seconds: 11.5, variants: 1, level: 0.019, rate: 16000, loop: true, room: 'space', build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'brown', gain: 0.7, low: 60, high: 140, q: 0.6, step: 1.9 });
      bed(b, dur, { colour: 'pink', gain: 0.17, low: 260, high: 540, q: 0.9, step: 2.2 });
      // substations: the note of the grid and what beats against it
      hum(b, dur, [[50, 0.09], [87.31, 0.05], [87.9, 0.045], [100, 0.05], [130.81, 0.024]]);
      // electric cars sing while they pull away, the tyres of the others only hiss
      for (const start of [0.1, 1.7, 3.2, 5.3, 6.9, 8.2]) {
        const len = r.range(2.3, 3.6), at = start + r.range(0, 0.3), f = r.range(150, 260), up = r.chance(0.5);
        b.noise({ colour: 'pink', at, dur: len, gain: r.range(0.16, 0.34), shape: 'swell', bp: [[0, 340], [len / 2, 760], [len, 300]], q: 0.9, wet: 0.45 });
        for (const k of [1, 2.51]) b.tone({ type: 'triangle', at, f: up ? sweep(f * k * 0.7, f * k * 1.25, len) : doppler(f * k, 15, 26, len / 2, len), dur: len, gain: 0.05 / k, shape: 'swell', wet: 0.55 });
      }
    },
  },

  // ------------------------------------------------ what is near
  crowd: {
    seconds: 10.1, variants: 1, level: 0.026, rate: 16000, loop: true, room: 'hall', build(b, dur) {
      murmur(b, dur, { voices: 9, gain: 1, wet: 0.18, top: 2100 }); murmur(b, dur, { voices: 9, gain: 0.5, wet: 0.6, top: 1200 });
      // shoes on wet slabs
      taps(b, dur, { count: 34, gain: 0.3, low: 240, high: 620, long: 0.05, q: 1.3, wet: 0.2 });
    },
  },
  // the Spree against the wall of its quay
  water: {
    seconds: 7.9, variants: 1, level: 0.022, rate: 22050, loop: true, build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'pink', gain: 0.16, low: 260, high: 560, q: 0.7, step: 1.1 });
      for (let t = 0.05; t < dur - 1.3; t += r.range(0.55, 1.35)) { const f = r.range(0.75, 1.2); b.noise({ colour: 'pink', at: t, dur: r.range(0.6, 1.2), attack: 0.2, gain: r.range(0.25, 0.7), shape: 'swell', bp: [[0, 300 * f], [0.2, 760 * f], [0.6, 280 * f]], q: 1.2, wet: 0.25 }); }
      bubbles(b, dur, { count: 80, gain: 0.34, low: 240, high: 900, wet: 0.3 });
    },
  },
  // seventeen shells of copper, each running over into the next one
  fountain: {
    seconds: 7.3, variants: 1, level: 0.03, rate: 32000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.4, low: 700, high: 1500, q: 0.5, step: 0.8 }); b.noise({ colour: 'pink', dur, gain: 0.22, shape: 'hold', attack: 0.01, bp: 3800, q: 0.6 });
      bubbles(b, dur, { count: 190, gain: 0.3, low: 420, high: 1700, wet: 0.2 }); taps(b, dur, { count: 260, gain: 0.16, low: 2200, high: 7200, long: 0.012, q: 2 });
    },
  },
  // three of them, each with a tempo of its own
  crickets: {
    seconds: 9.1, variants: 1, level: 0.017, rate: 22050, loop: true, room: 'hall', build(b, dur) {
      const r = b.rng;
      for (const [f, trill, gap, gain] of [[4150, 27, 0.62, 0.3], [4620, 31, 0.83, 0.2], [3880, 24, 1.07, 0.16]] as const) {
        const to = b.bus(0, 0.25);
        for (let t = r.range(0, 0.5); t < dur - 0.4; t += gap * r.range(0.92, 1.1)) if (r.chance(0.82)) b.tone({ at: t, f: f * r.range(0.995, 1.005), dur: r.range(0.13, 0.2), gain: gain * r.range(0.6, 1), shape: 'swell', am: [trill, 1], to });
      }
      bed(b, dur, { colour: 'pink', gain: 0.02, low: 900, high: 1800, q: 0.7 });
    },
  },
  neon: {
    seconds: 6.1, variants: 1, level: 0.022, rate: 16000, loop: true, build(b, dur) {
      const r = b.rng;
      hum(b, dur, [[100, 0.4], [200, 0.34], [300, 0.24], [500, 0.12], [700, 0.07], [1100, 0.03]]);
      b.noise({ dur, gain: 0.09, shape: 'hold', attack: 0.01, bp: 3100, q: 1.2, am: [beat(100, dur), 1] });
      // a tube that starts again and again: a tick, a buzz, and it holds
      for (const at of [0.7, 3.3, 4.9]) { let t = at; for (let i = 0; i < 4; i++) { b.noise({ at: t, dur: 0.006, gain: 0.5, bp: r.range(2200, 4400), q: 1.4, attack: 0.0004 }); b.tone({ type: 'sawtooth', at: t, f: 100, dur: 0.05 + i * 0.03, gain: 0.18, shape: 'hold', attack: 0.002, release: 0.01, hp: 700, lp: 4200 }); t += r.range(0.07, 0.16); } }
    },
  },
  // a fan over the door of a kitchen
  vent: {
    seconds: 4.3, variants: 1, level: 0.02, rate: 16000, loop: true, build(b, dur) {
      b.noise({ colour: 'pink', dur, gain: 0.5, shape: 'hold', attack: 0.01, bp: 420, q: 0.7, am: [beat(8, dur), 0.25] });
      b.noise({ colour: 'brown', dur, gain: 0.4, shape: 'hold', attack: 0.01, lp: 190 });
      hum(b, dur, [[98, 0.16], [147, 0.07], [294, 0.03]]);
    },
  },
  // something fries on a hot plate, and now and then somebody turns it over
  stall: {
    seconds: 4.7, variants: 1, level: 0.024, rate: 32000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.17, low: 4600, high: 8000, hp: 1800, step: 0.4 });
      bed(b, dur, { colour: 'pink', gain: 0.14, low: 700, high: 1400, q: 0.8, step: 0.5 });
      taps(b, dur, { count: 210, gain: 0.6, low: 1500, high: 6800, long: 0.01, q: 2 });
      for (const at of [1.1, 3.4]) { b.noise({ colour: 'pink', at, dur: 0.8, attack: 0.06, gain: 0.34, shape: 'swell', bp: [[0, 2600], [0.1, 4200], [0.8, 2400]], q: 0.7 }); b.metal({ f: 1900, ratios: [1, 1.47, 2.2], at: at - 0.07, dur: 0.16, gain: 0.05 }); }
    },
  },
  // a drone with four propellers, far above
  rotor: {
    seconds: 3.7, variants: 1, level: 0.022, rate: 16000, loop: true, build(b, dur) {
      hum(b, dur, [[171, 0.16], [176, 0.15], [183, 0.14], [189, 0.13]], { type: 'sawtooth', lp: 900 });
      b.noise({ colour: 'pink', dur, gain: 0.3, shape: 'hold', attack: 0.01, bp: 760, q: 0.7, am: [beat(6, dur), 0.5] });
    },
  },

  // ------------------------------------------------ what one rides, and what else has a motor: loops whose pitch follows the speed
  moto: {
    seconds: 3.1, variants: 1, level: 0.06, rate: 16000, loop: true, build(b, dur) {
      hum(b, dur, [[62, 0.4], [93, 0.24], [124, 0.24]], { type: 'sawtooth', lp: 620, am: [beat(31, dur), 0.35] });
      hum(b, dur, [[496, 0.07], [744, 0.05], [1240, 0.018]], { type: 'triangle' });
      b.noise({ colour: 'brown', dur, gain: 0.3, shape: 'hold', attack: 0.01, lp: 300, am: [beat(31, dur), 0.5] });
    },
  },
  // the motor in the hub, and the chain
  bike: {
    seconds: 2.9, variants: 1, level: 0.03, rate: 16000, loop: true, build(b, dur) {
      hum(b, dur, [[148, 0.34], [296, 0.16], [444, 0.06]], { type: 'triangle' });
      const to = b.bus(0, 0), n = Math.round((dur - OVERLAP) * 9);
      for (let i = 0; i * (dur - OVERLAP) < (dur - 0.03) * n; i++) b.noise({ at: (i / n) * (dur - OVERLAP), dur: 0.014, gain: i % 3 ? 0.12 : 0.26, bp: 2300, q: 2.4, attack: 0.001, to });
      b.noise({ colour: 'pink', dur, gain: 0.12, shape: 'hold', attack: 0.01, bp: 700, q: 0.7 });
    },
  },
  scooter: {
    seconds: 2.3, variants: 1, level: 0.03, rate: 16000, loop: true, build(b, dur) {
      hum(b, dur, [[262, 0.3], [393, 0.1], [786, 0.06]], { type: 'triangle' });
      b.noise({ colour: 'pink', dur, gain: 0.3, shape: 'hold', attack: 0.01, bp: 520, q: 1.1, am: [beat(17, dur), 0.4] });
    },
  },
  tyres: {
    seconds: 4.1, variants: 1, level: 0.03, rate: 22050, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.4, low: 520, high: 820, q: 0.8, step: 0.6 });
      bed(b, dur, { colour: 'pink', gain: 0.24, low: 3200, high: 5200, hp: 1500, step: 0.5 });
    },
  },
  // it hangs on four turbines
  taxi: {
    seconds: 3.7, variants: 1, level: 0.06, rate: 16000, loop: true, build(b, dur) {
      hum(b, dur, [[110, 0.22], [110.8, 0.2], [165, 0.16]], { type: 'sawtooth', lp: 700 });
      hum(b, dur, [[440, 0.09], [660, 0.07], [881, 0.03]]);
      b.noise({ colour: 'pink', dur, gain: 0.34, shape: 'hold', attack: 0.01, bp: 620, q: 0.6, am: [beat(4, dur), 0.2] });
    },
  },
  // the tram: steel on steel, two bogies over every joint
  rails: {
    seconds: 4.4, variants: 1, level: 0.085, rate: 16000, loop: true, build(b, dur) {
      b.noise({ colour: 'brown', dur, gain: 0.5, shape: 'hold', attack: 0.01, lp: 260 });
      bed(b, dur, { colour: 'pink', gain: 0.24, low: 480, high: 760, q: 1.4, step: 0.7 });
      hum(b, dur, [[131, 0.13], [262, 0.07], [524, 0.035]], { type: 'triangle' });
      for (const at of [0.5, 0.68, 2.7, 2.88]) { b.noise({ at, dur: 0.09, gain: 0.5, bp: 340, q: 1.3, attack: 0.003 }); b.tone({ at, f: sweep(120, 70, 0.05), dur: 0.12, gain: 0.4, attack: 0.003 }); }
    },
  },
  boat: {
    seconds: 5.7, variants: 1, level: 0.05, rate: 16000, loop: true, build(b, dur) {
      hum(b, dur, [[82, 0.3], [164, 0.13], [328, 0.05]], { type: 'triangle' });
      bed(b, dur, { colour: 'pink', gain: 0.4, low: 420, high: 900, q: 0.7, step: 0.6 });
      bubbles(b, dur, { count: 80, gain: 0.3, low: 260, high: 800, wet: 0 });
    },
  },
  patrol: {
    seconds: 4.9, variants: 1, level: 0.07, rate: 16000, loop: true, build(b, dur) {
      hum(b, dur, [[55, 0.5], [82.5, 0.3], [110, 0.2]], { type: 'sawtooth', lp: 420, am: [beat(18, dur), 0.5] });
      bed(b, dur, { colour: 'pink', gain: 0.5, low: 500, high: 1200, q: 0.6, step: 0.5 });
    },
  },
  start: { seconds: 1.1, variants: 1, level: 0.3, rate: 16000, build(b) { for (const [k, gain] of [[1, 0.4], [1.5, 0.26], [2, 0.16]] as const) b.tone({ type: 'triangle', f: [[0, 110 * k], [0.55, 293.66 * k], [0.95, 293.66 * k]], dur: 0.95, gain, shape: 'swell', attack: 0.5, wet: 0.12 }); b.tone({ f: 587.33, at: 0.5, dur: 0.4, gain: 0.2, fm: [2, 0.6, 0.08], wet: 0.2 }); } },
  brake: { seconds: 0.9, variants: 2, level: 0.26, rate: 22050, build(b) { const f = b.rng.range(0.92, 1.08); b.tone({ type: 'triangle', f: sweep(620 * f, 170 * f, 0.6), dur: 0.65, gain: 0.3, shape: 'swell', attack: 0.12 }); b.noise({ colour: 'pink', dur: 0.7, gain: 0.8, shape: 'swell', attack: 0.12, bp: sweep(1900 * f, 700 * f, 0.6), q: 1.1, wet: 0.08 }); } },

  // ------------------------------------------------ now and then
  // it is beside the listener after PASS seconds; what comes sounds higher than what goes
  car: {
    seconds: 3, variants: 5, level: 0.42, rate: 22050, build(b, dur) {
      const f = b.rng.range(0.78, 1.28), end = dur - 0.1, by = PASS, path = (hz: number) => doppler(hz * f, 15, 4.5, by, end);
      wet(b, { by, end, gain: 0.66, f: b.rng.range(0.85, 1.2), late: 0.14 });
      // spray that hits the kerb after it
      b.noise({ at: by + 0.05, dur: 0.7, gain: 0.26, shape: 'swell', attack: 0.12, hp: 2600, lp: 7600, wet: 0.08 });
      // the inverter: a stack of notes that is not quite a chord
      for (const [hz, gain] of [[147, 0.19], [221, 0.12], [663, 0.05], [1330, 0.02], [2105, 0.01]] as const) b.tone({ type: 'triangle', f: path(hz), dur: end, gain, shape: 'swell', attack: by, wet: 0.12 });
      b.tone({ f: path(66), dur: end, gain: 0.3, shape: 'swell', attack: by, drive: 1.4 });
    },
  },
  bus: {
    seconds: 4, variants: 2, level: 0.5, rate: 22050, build(b, dur) {
      const f = b.rng.range(0.9, 1.12), end = dur - 0.1, by = PASS, path = (hz: number) => doppler(hz * f, 10, 6, by, end);
      wet(b, { by, end, gain: 0.7, f: 0.72, late: 0.3 });
      for (const [hz, gain] of [[58, 0.34], [87, 0.22], [116, 0.16]] as const) b.tone({ type: 'sawtooth', f: path(hz), dur: end, gain, shape: 'swell', attack: by + 0.2, lp: 520, wet: 0.12 });
      for (const [hz, gain] of [[349, 0.08], [698, 0.03]] as const) b.tone({ type: 'triangle', f: path(hz), dur: end, gain, shape: 'swell', attack: by + 0.1, wet: 0.15 });
    },
  },
  // high above the street: no tyres, only air and a chord
  flyer: {
    seconds: 5.2, variants: 3, level: 0.26, rate: 16000, room: 'space', build(b) {
      const f = b.rng.range(0.8, 1.25), end = 4, by = 1.9, path = (hz: number) => doppler(hz * f, 26, 22, by, end);
      // four rotors that never agree
      for (const [hz, gain] of [[118, 0.2], [121.5, 0.19], [236, 0.1], [357, 0.06]] as const) b.tone({ type: 'sawtooth', f: path(hz), dur: end, gain, shape: 'swell', attack: by, lp: [[0, 420], [by, 1500], [end, 360]], wet: 0.4 });
      b.tone({ f: path(1180), dur: end, gain: 0.03, shape: 'swell', attack: by, wet: 0.4 });
      b.noise({ colour: 'pink', dur: end, gain: 0.42, shape: 'swell', attack: by, bp: [[0, 320], [by, 980 * f], [end, 260]], q: 0.8, am: [23 * f, 0.5], wet: 0.35 });
    },
  },
  // over the arches: it rolls over the joints, and when it leaves the station its motor climbs a stair of notes
  sbahn: {
    seconds: 9, variants: 1, level: 0.3, rate: 16000, room: 'space', build(b) {
      const r = b.rng, end = 7.6, f = r.range(0.95, 1.06), to = b.bus(0, 0.45);
      b.noise({ colour: 'brown', dur: end, gain: 0.5, shape: 'swell', attack: 3.4, lp: 240, wet: 0.35 });
      b.noise({ colour: 'pink', dur: end, gain: 0.4, shape: 'swell', attack: 3.4, bp: [[0, 260], [3.4, 520], [end, 240]], q: 0.9, wet: 0.35 });
      for (let t = 0.8, gap = 0.95; t < end - 0.8; t += gap, gap = Math.max(0.55, gap * 0.94)) for (const more of [0, 0.13]) { const g = Math.sin((Math.PI * t) / end) ** 2; b.noise({ at: t + more, dur: 0.12, gain: 0.55 * g, bp: 300, q: 1.2, attack: 0.006, to }); b.tone({ at: t + more, f: sweep(105, 62, 0.06), dur: 0.14, gain: 0.35 * g, attack: 0.006, to }); }
      ([[0.6, 220], [1.05, 261.63], [1.5, 293.66]] as const).forEach(([at, hz], i) => b.tone({ type: 'triangle', at, f: i < 2 ? hz * f : [[0, hz * f], [1, hz * f], [4, hz * f * 1.9]], dur: i < 2 ? 0.47 : 4, gain: 0.14, shape: 'hold', attack: 0.03, release: i < 2 ? 0.05 : 2.6, lp: 1500, wet: 0.4 }));
    },
  },
  // two notes a fourth apart, from behind so many houses that hardly more than the notes is left
  siren: {
    seconds: 10, variants: 2, level: 0.24, rate: 16000, room: 'space', build(b, _, variant) {
      const step = variant ? 0.62 : 0.74, n = Math.round(8.2 / step), pair = variant ? [466, 622] : [440, 587];
      // far behind the houses: what is left of it, and its echo from the other side of the river
      for (let i = 0; i < n; i++) { const g = Math.sin((Math.PI * (i + 0.6)) / (n + 0.2)) ** 2, f = pair[i % 2] * (1.02 - (i / n) * 0.045); for (const [late, gain, lp] of [[0, 0.26, 820], [0.31, 0.1, 480]] as const) b.tone({ type: 'sawtooth', at: i * step + late, f, dur: step + 0.02, gain: gain * g, shape: 'hold', attack: 0.04, release: 0.06, hp: 300, lp, wet: 0.85 }); }
    },
  },
  tram: {
    seconds: 2.2, variants: 1, level: 0.3, rate: 22050, room: 'hall', build(b) {
      for (const at of [0, 0.27]) { b.metal({ f: 1040, ratios: [1, 2.02, 2.74, 3.9], at, dur: 1.4, gain: 0.34, attack: 0.003, wet: 0.35 }); b.noise({ at, dur: 0.012, gain: 0.16, bp: 2600, q: 1.5, wet: 0.3 }); }
    },
  },
  // a gong before something important, and then nobody says it. The loudspeaker has neither bass nor treble, and the hall takes the rest.
  station: {
    seconds: 4.2, variants: 3, level: 0.32, rate: 22050, room: 'hall', build(b, _, variant) {
      const box = b.ctx.createBiquadFilter(), lid = b.ctx.createBiquadFilter(), notes = [[523.25, 698.46, 622.25], [698.46, 523.25, 466.16, 698.46], [466.16, 622.25, 932.33]][variant];
      box.type = 'highpass'; box.frequency.value = 420; lid.type = 'lowpass'; lid.frequency.value = 3000;
      b.mix(box.connect(lid), 0, 0.6);
      b.noise({ dur: 0.09, gain: 0.14, bp: 1500, q: 0.7, to: box });
      notes.forEach((f, i) => { const at = 0.12 + i * 0.36; b.tone({ f, at, dur: 1.6, gain: 0.42, fm: [2, 1.1, 0.25], attack: 0.008, to: box }); b.tone({ f: f * 3.01, at, dur: 0.5, gain: 0.06, attack: 0.004, to: box }); });
      b.noise({ at: 2.7, dur: 0.12, gain: 0.12, bp: 1100, q: 0.8, to: box });
    },
  },
  // the hour on Alexanderplatz: a tune of our own on small bells, and one large one after it
  clock: {
    seconds: 8.5, variants: 2, level: 0.34, rate: 16000, room: 'space', build(b, _, variant) {
      const tune = variant ? [587.33, 698.46, 880, 783.99, 698.46, 587.33] : [880, 698.46, 783.99, 587.33, 659.25, 440];
      tune.forEach((f, i) => { b.tone({ f, at: 0.02 + i * 0.52, dur: 2.2, gain: 0.3, fm: [3.01, 0.7, 0.5], attack: 0.004, wet: 0.5 }); b.tone({ f: f * 2.005, at: 0.02 + i * 0.52, dur: 1.1, gain: 0.07, attack: 0.004, wet: 0.5 }); });
      b.metal({ f: 146.83, ratios: [1, 2, 2.4, 3.01, 4.16], at: 3.55, dur: 4, gain: 0.34, attack: 0.008, wet: 0.45 });
    },
  },
  // one of the little helpers has seen somebody and is glad
  beep: {
    seconds: 1.1, variants: 5, level: 0.26, rate: 32000, build(b) {
      const r = b.rng, scale = [880, 987.77, 1174.66, 1318.51, 1479.98, 1760];
      for (let i = 0, at = 0.01, n = 2 + r.int(3), k = r.int(4); i < n; i++, k = Math.min(5, Math.max(0, k + r.pick([-2, 1, 2])))) { const len = r.range(0.07, 0.15), f = scale[k]; b.tone({ at, f: [[0, f * 0.94], [len * 0.4, f], [len, f * (i === n - 1 ? 1.14 : 1.01)]], dur: len + 0.05, gain: 0.5, shape: 'hold', attack: 0.012, release: 0.05, fm: [2, 0.35, 0.1], wet: 0.12 }); at += len + r.range(0.03, 0.08); }
    },
  },
  // scraps of what people say to each other, without a word in them
  sayM: { seconds: 2.4, variants: 4, level: 0.4, rate: 16000, build(b, dur) { talk(b, { hz: b.rng.range(98, 128), who: MAN, gain: 1, from: 0.05, to: dur - 0.2, rest: [3, 4], wet: 0.12 }); } },
  sayF: { seconds: 2.4, variants: 4, level: 0.4, rate: 16000, build(b, dur) { talk(b, { hz: b.rng.range(182, 226), who: WOMAN, gain: 1, from: 0.05, to: dur - 0.2, rest: [3, 4], wet: 0.12 }); } },
  laughM: { seconds: 1.6, variants: 2, level: 0.38, rate: 16000, build: (b) => chuckle(b, 122, MAN) },
  laughF: { seconds: 1.6, variants: 2, level: 0.38, rate: 16000, build: (b) => chuckle(b, 218, WOMAN) },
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
    seconds: 2.8, variants: 3, level: 0.86, rate: 22050, room: 'space', build(b) {
      const f = b.rng.range(0.86, 1.14);
      b.tone({ f: [[0, 150 * f], [0.05, 70 * f], [0.8, 33 * f]], dur: 0.95, gain: 0.7, attack: 0.002, drive: 2.4 });
      b.noise({ colour: 'pink', dur: 0.6, gain: 1.2, lp: sweep(2300 * f, 160, 0.4), hp: 55, attack: 0.002, drive: 1.8, wet: 0.25 });
      b.noise({ dur: 0.03, gain: 0.5, bp: 2100 * f, q: 0.8, attack: 0.0005, wet: 0.2 });
      // one street after the other sends it back
      for (const [at, gain, lp] of [[0.19, 0.4, 820], [0.41, 0.3, 560], [0.72, 0.2, 400], [1.14, 0.12, 280]] as const) b.noise({ colour: 'brown', at: at * f, dur: 0.6, gain: gain * 1.6, lp: sweep(lp, 110, 0.42), attack: 0.02, wet: 0.45 });
    },
  },
  crackle: { seconds: 1.9, variants: 1, level: 0.45, rate: 32000, room: 'hall', build(b, dur) { taps(b, dur - 0.3, { count: 170, gain: 1, low: 1500, high: 8500, long: 0.011, q: 1.5, late: 1.6, wet: 0.16 }); } },

  // ------------------------------------------------ the electric city
  // a wall of light: its power supply, and the picture that runs over it line by line
  holo: {
    seconds: 5.7, variants: 1, level: 0.02, rate: 22050, loop: true, build(b, dur) {
      hum(b, dur, [[60, 0.3], [120, 0.26], [240, 0.08]]);
      hum(b, dur, [[311.13, 0.05], [466.16, 0.04], [622.25, 0.025]], { am: [beat(0.7, dur), 0.8] });
      b.noise({ colour: 'pink', dur, gain: 0.22, shape: 'hold', attack: 0.01, bp: 2300, q: 2.2, am: [beat(12, dur), 0.85] });
      for (let i = 0; i < 5; i++) { const at = 0.2 + i * 1.2, f = b.rng.range(900, 1700); b.tone({ at, f: sweep(f, f * b.rng.pick([0.5, 1.5]), 0.22), dur: 0.26, gain: 0.06, shape: 'swell', fm: [1.5, 1.4, 0.2], wet: 0.1 }); }
    },
  },
  // behind the walls somebody still produces something: presses, compressed air, a conveyor
  factory: {
    seconds: 9.6, variants: 1, level: 0.02, rate: 16000, loop: true, room: 'space', build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'brown', gain: 0.5, low: 80, high: 150, q: 0.8, step: 1.6 });
      hum(b, dur, [[48.5, 0.1], [97, 0.07], [145.5, 0.03]], { type: 'triangle' });
      for (let i = 0; i < 8; i++) { const at = 0.12 + i * 1.2; b.tone({ at, f: sweep(96, 44, 0.1), dur: 0.34, gain: 0.42, attack: 0.004, drive: 1.6, wet: 0.5 }); b.noise({ colour: 'pink', at, dur: 0.16, gain: 0.4, bp: 420, q: 0.9, attack: 0.003, wet: 0.6 }); if (i % 4 === 2) b.noise({ at: at + 0.45, dur: 0.5, gain: 0.12, shape: 'swell', attack: 0.05, bp: 3600, q: 0.7, wet: 0.5 }); }
      for (const at of [1.9, 6.4]) b.metal({ f: r.range(310, 390), ratios: [1, 1.59, 2.31, 3.2], at, dur: 1.5, gain: 0.1, wet: 0.7 });
    },
  },
  // so many people and so far away that only the breath of them is left
  throng: { seconds: 11, variants: 1, level: 0.019, rate: 16000, loop: true, room: 'space', build(b, dur) { murmur(b, dur, { voices: 16, gain: 0.9, wet: 0.9, top: 820 }); bed(b, dur, { colour: 'pink', gain: 0.2, low: 380, high: 760, q: 1, step: 1.2 }); } },
  // cables below the pavement and boxes at the corner: they count, and nobody knows what
  grid: {
    seconds: 8.9, variants: 1, level: 0.015, rate: 22050, loop: true, room: 'hall', build(b, dur) {
      const r = b.rng;
      hum(b, dur, [[100, 0.12], [200, 0.07], [400, 0.03]]);
      b.noise({ colour: 'pink', dur, gain: 0.05, shape: 'hold', attack: 0.01, bp: 1700, q: 7 });
      for (let i = 0; i < 11; i++) { const f = r.pick([932.33, 1244.51, 1396.91, 1864.66]), step = r.pick([0.06, 0.09, 0.12]); let at = r.range(0.05, dur - 1.1); for (let k = 0, n = 3 + r.int(5); k < n; k++, at += step) if (r.chance(0.75)) b.tone({ at, f: f * (k % 3 === 2 ? 1.5 : 1), dur: 0.03, gain: r.range(0.05, 0.16), attack: 0.002, fm: [2.76, 0.8, 0.02], wet: 0.35 }); }
    },
  },
  // a wall of light wants something: three or four notes, a shine, and it is gone. No melody anybody owns.
  advert: {
    seconds: 3.1, variants: 5, level: 0.3, rate: 22050, room: 'hall', build(b, _, variant) {
      const tunes = [[0, 7, 12], [12, 10, 3, 7], [3, 7, 10, 15], [0, 3, 12, 10], [7, 12, 14]], tune = tunes[variant], step = [0.13, 0.1, 0.11, 0.16, 0.18][variant], ratio = [2, 3.01, 1, 1.41, 2.76][variant];
      tune.forEach((n, i) => { const f = 349.23 * 2 ** (n / 12), at = 0.05 + i * step, last = i === tune.length - 1; b.tone({ f, at, dur: last ? 1.6 : 0.3, gain: 0.34, fm: [ratio, 1.8, last ? 0.4 : 0.1], attack: 0.003, wet: 0.4 }); if (last) for (const k of [1.004, 1.5, 2]) b.tone({ type: 'triangle', f: f * k, at, dur: 1.5, gain: 0.1, shape: 'swell', attack: 0.12, wet: 0.5 }); });
      b.noise({ at: 0.05, dur: 1.4, gain: 0.12, shape: 'swell', attack: 0.5, bp: sweep(1400, 6200, 1.2), q: 1.4, wet: 0.4 });
    },
  },
  // a crane sets something down, or a gate falls shut, a few streets away
  clank: {
    seconds: 3.4, variants: 3, level: 0.3, rate: 16000, room: 'space', build(b, _, variant) {
      const f = [172, 236, 128][variant] * b.rng.range(0.95, 1.05);
      if (variant === 2) for (let i = 0; i < 9; i++) b.noise({ at: 0.02 + i * 0.07, dur: 0.03, gain: 0.2 + i * 0.02, bp: 900, q: 2, attack: 0.001, wet: 0.6 });
      const at = variant === 2 ? 0.7 : 0.03;
      b.metal({ f, ratios: [1, 1.52, 2.27, 2.94, 4.1], at, dur: 2.4, gain: 0.36, attack: 0.002, wet: 0.7 });
      b.tone({ at, f: sweep(110, 48, 0.12), dur: 0.5, gain: 0.4, attack: 0.003, wet: 0.5 }); b.noise({ colour: 'pink', at, dur: 0.2, gain: 0.5, bp: 620, q: 0.8, attack: 0.002, wet: 0.6 });
    },
  },
  // ------------------------------------------------ below the city
  // a large room that is never quite still: air in long shafts, and the lamps
  hall: {
    seconds: 7.7, variants: 1, level: 0.022, rate: 16000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'brown', gain: 0.6, low: 70, high: 150, q: 0.6, step: 1.9 });
      bed(b, dur, { colour: 'pink', gain: 0.16, low: 380, high: 700, q: 0.8, step: 1.4 });
      hum(b, dur, [[50, 0.16], [100, 0.12], [150, 0.03]]);
    },
  },
  // steel wheels on steel rails between walls, and the joints of the rails below both bogies
  metro: {
    seconds: 4.2, variants: 1, level: 0.085, rate: 16000, loop: true, build(b, dur) {
      b.noise({ colour: 'brown', dur, gain: 0.75, shape: 'hold', attack: 0.01, lp: 210 });
      bed(b, dur, { colour: 'pink', gain: 0.34, low: 300, high: 620, q: 1, step: 0.5 });
      bed(b, dur, { colour: 'pink', gain: 0.1, low: 1500, high: 2600, q: 0.7, step: 0.35 });
      for (let i = 0; i < 6; i++) for (const more of [0, 0.115]) { const at = 0.2 + i * 0.7 + more; b.noise({ at, dur: 0.1, gain: 0.42, bp: 280, q: 1.2, attack: 0.004 }); b.tone({ at, f: sweep(98, 54, 0.06), dur: 0.14, gain: 0.42, attack: 0.004 }); }
    },
  },
  // the moving stairs: a motor below the plates, the chain, and each step that lies down in the one above
  steps: {
    seconds: 4, variants: 1, level: 0.05, rate: 16000, loop: true, build(b, dur) {
      hum(b, dur, [[49, 0.3], [98, 0.22], [147, 0.09], [294, 0.04]]); bed(b, dur, { colour: 'pink', gain: 0.2, low: 420, high: 760, q: 0.9, step: 0.5 }); bed(b, dur, { colour: 'pink', gain: 0.05, low: 2100, high: 3200, q: 1.2, step: 0.25 });
      for (let i = 0; i < 10; i++) { const at = 0.1 + i * 0.4; b.noise({ at, dur: 0.05, gain: 0.2 + 0.06 * (i % 3), bp: 840, q: 2.2, attack: 0.003 }); b.tone({ at, f: sweep(150, 96, 0.04), dur: 0.07, gain: 0.16, attack: 0.003 }); b.noise({ at: at + 0.19, dur: 0.03, gain: 0.09, bp: 1700, q: 3, attack: 0.002 }); }
    },
  },
  // the motors: they sing higher the faster it goes
  whine: {
    seconds: 3.1, variants: 1, level: 0.05, rate: 22050, loop: true, build(b, dur) {
      hum(b, dur, [[220, 0.22], [440, 0.16], [661, 0.09], [1323, 0.035]], { type: 'triangle' }); hum(b, dur, [[223, 0.12], [446, 0.07]]);
      bed(b, dur, { colour: 'pink', gain: 0.05, low: 1200, high: 1900, q: 2, step: 0.4 });
    },
  },
  // air, two leaves that roll, and where they meet or stop
  doors: {
    seconds: 1.9, variants: 2, level: 0.3, rate: 22050, room: 'hall', build(b, _, variant) {
      const f = variant ? 0.94 : 1.04; b.noise({ dur: 0.34, gain: 0.34, shape: 'swell', attack: 0.03, hp: 1800, lp: 6500 * f, wet: 0.15 }); b.noise({ colour: 'pink', at: 0.12, dur: 1, gain: 0.3, shape: 'hold', attack: 0.08, bp: [[0, 340 * f], [0.5, 520 * f], [1, 300 * f]], q: 1.3, wet: 0.2 });
      for (const at of [1.08, 1.13]) { b.noise({ at, dur: 0.09, gain: 0.5, bp: 420 * f, q: 0.9, attack: 0.002, wet: 0.35 }); b.tone({ at, f: sweep(140 * f, 70, 0.05), dur: 0.16, gain: 0.4, attack: 0.002, wet: 0.3 }); }
    },
  },
  // before they shut: a motif of our own, three times
  warn: {
    seconds: 2.3, variants: 1, level: 0.26, rate: 22050, room: 'hall', build(b) {
      for (let i = 0; i < 3; i++) for (const [k, hz] of [[0, 1174.66], [1, 880], [2, 987.77]] as const) b.tone({ type: 'triangle', at: 0.02 + i * 0.6 + k * 0.13, f: hz, dur: 0.16, gain: 0.42, shape: 'hold', attack: 0.006, release: 0.05, lp: 4200, wet: 0.18 });
    },
  },
  // short and long, for whoever stands on the rails
  horn: {
    seconds: 1.9, variants: 1, level: 0.42, rate: 22050, room: 'hall', build(b) {
      for (const [at, dur] of [[0.01, 0.2], [0.32, 0.95]] as const) for (const [hz, gain] of [[311.13, 0.4], [370, 0.36], [466.16, 0.22]] as const) b.tone({ type: 'sawtooth', at, f: [[0, hz * 0.97], [0.05, hz]], dur, gain, shape: 'hold', attack: 0.02, release: 0.09, lp: 1900, wet: 0.4 });
    },
  },
  // the last metres before it stands
  squeal: {
    seconds: 3.4, variants: 2, level: 0.2, rate: 22050, room: 'hall', build(b, _, variant) {
      const f = variant ? 0.88 : 1; for (const [hz, gain] of [[2210, 0.2], [2950, 0.1], [4120, 0.05]] as const) b.tone({ f: [[0, hz * f * 1.03], [2, hz * f], [2.9, hz * f * 0.93]], dur: 2.9, gain, shape: 'swell', attack: 1.5, vib: [11, 14], wet: 0.4 });
      b.noise({ colour: 'pink', dur: 3, gain: 0.3, shape: 'swell', attack: 1.4, bp: [[0, 900], [3, 380]], q: 0.8, wet: 0.3 });
    },
  },
  // ------------------------------------------------ below the own feet
  // a shoe on old round stones, wet from the rain: the heel finds one of them, the tread slips off the next
  cobble: {
    seconds: 0.3, variants: 6, level: 0.2, rate: 32000, build(b) {
      const r = b.rng, k = r.range(0.88, 1.14), late = r.range(0.055, 0.09);
      b.tone({ type: 'triangle', f: sweep(240 * k, 110 * k, 0.02), dur: 0.06, gain: 0.9, attack: 0.0008 }); b.noise({ dur: 0.02, gain: 0.8, bp: sweep(1500 * k, 800 * k, 0.014), q: 1.6, attack: 0.0004 });
      b.tone({ type: 'triangle', at: late, f: sweep(330 * k, 190 * k, 0.014), dur: 0.035, gain: 0.45, attack: 0.001 }); b.noise({ colour: 'pink', at: late, dur: 0.05, gain: 0.5, bp: 900 * k, q: 1.2, attack: 0.002 });
      taps(b, 0.26, { count: 8, gain: 0.25, low: 1400, high: 5200, long: 0.012, q: 2, from: 0.03, late: 1.6 });
    },
  },
  // on a plate of metal with nothing below it: it gives a little and rings
  plate: {
    seconds: 0.5, variants: 6, level: 0.2, rate: 32000, build(b) {
      const k = b.rng.range(0.94, 1.07); b.tone({ type: 'triangle', f: sweep(190 * k, 120 * k, 0.03), dur: 0.11, gain: 0.9, attack: 0.001 }); b.noise({ dur: 0.016, gain: 0.7, bp: 1900 * k, q: 1.3, attack: 0.0004 });
      for (const [f, dur, gain] of [[352, 0.34, 0.3], [571, 0.26, 0.2], [883, 0.18, 0.12], [1460, 0.1, 0.07]] as const) b.tone({ f: f * k * b.rng.range(0.99, 1.01), dur, gain, attack: 0.001 });
    },
  },
  // on wet grass: no strike at all, blades that are pressed down and the water between them
  turf: {
    seconds: 0.36, variants: 6, level: 0.2, rate: 32000, build(b) {
      const r = b.rng, k = r.range(0.88, 1.14); b.tone({ type: 'triangle', f: sweep(120 * k, 70 * k, 0.03), dur: 0.07, gain: 0.5, attack: 0.004 });
      b.noise({ colour: 'pink', dur: 0.13, gain: 0.8, bp: sweep(1700 * k, 900 * k, 0.1), q: 0.7, attack: 0.008 }); b.noise({ colour: 'pink', at: r.range(0.09, 0.13), dur: 0.14, gain: 0.4, bp: 2600 * k, q: 0.8, attack: 0.03 });
      taps(b, 0.34, { count: 14, gain: 0.2, low: 1800, high: 6400, long: 0.01, q: 2, late: 1.4 });
    },
  },
  // the light of the kerb in whoever runs along it. The game turns it up and higher while it gathers
  glide: {
    seconds: 6.3, variants: 1, level: 0.03, rate: 32000, loop: true, build(b, dur) {
      hum(b, dur, [[220, 0.2], [220.6, 0.18], [330, 0.1]], { type: 'sawtooth', lp: 1500, am: [beat(7, dur), 0.3] }); hum(b, dur, [[440, 0.1], [660.5, 0.06], [1320, 0.025]]);
      b.noise({ colour: 'pink', dur, gain: 0.12, shape: 'hold', attack: 0.01, bp: 3600, q: 4 });
      taps(b, dur, { count: 90, gain: 0.3, low: 2600, high: 8200, long: 0.014, q: 3 });
    },
  },
  // ------------------------------------------------ what flies and works there
  // four rotors that never quite agree, and the air they throw down. The game turns it lower for who carries something, and higher the faster it is
  drone: {
    seconds: 4.7, variants: 1, level: 0.03, rate: 22050, loop: true, build(b, dur) {
      hum(b, dur, [[209, 0.17], [215, 0.18], [219, 0.16], [226, 0.15]], { type: 'sawtooth', lp: 1700 }); hum(b, dur, [[548, 0.08], [561, 0.07], [1290, 0.025]], { type: 'triangle' });
      b.noise({ colour: 'pink', dur, gain: 0.3, shape: 'hold', attack: 0.01, bp: 2300, q: 0.6, am: [beat(11, dur), 0.25] });
    },
  },
  // hundreds of small ones at once: no single rotor is heard any more, only the whole cloud
  swarm: {
    seconds: 6.1, variants: 1, level: 0.03, rate: 22050, loop: true, build(b, dur) {
      const r = b.rng; hum(b, dur, Array.from({ length: 14 }, () => [r.range(340, 760), r.range(0.03, 0.07)] as const), { type: 'sawtooth', lp: 2600 }); hum(b, dur, [[880, 0.04], [1320, 0.025], [1762, 0.015]]);
      bed(b, dur, { colour: 'pink', gain: 0.2, low: 1500, high: 2900, q: 0.8, step: 0.5 });
    },
  },
  // two round brushes on wet stones, and the motor above them
  brush: {
    seconds: 3.9, variants: 1, level: 0.03, rate: 22050, loop: true, build(b, dur) {
      b.noise({ colour: 'pink', dur, gain: 0.5, shape: 'hold', attack: 0.01, bp: 2700, q: 0.7, am: [beat(3.1, dur), 0.4] }); b.noise({ colour: 'pink', dur, gain: 0.25, shape: 'hold', attack: 0.01, bp: 700, q: 0.8, am: [beat(6.2, dur), 0.3] });
      hum(b, dur, [[146, 0.14], [292, 0.07], [585, 0.03]], { type: 'triangle' });
    },
  },
  // a small motor with a gear: what the robots roll on and with what they move
  servo: {
    seconds: 3.3, variants: 1, level: 0.03, rate: 22050, loop: true, build(b, dur) {
      hum(b, dur, [[294, 0.2], [441, 0.1], [588, 0.08], [1323, 0.03]], { type: 'triangle' }); b.noise({ colour: 'pink', dur, gain: 0.16, shape: 'hold', attack: 0.01, bp: 1700, q: 1.4, am: [beat(19, dur), 0.4] });
    },
  },
  // a plate of a car body finds its place and locks
  snap: {
    seconds: 0.3, variants: 4, level: 0.25, rate: 32000, build(b) {
      const k = b.rng.range(0.9, 1.12); b.noise({ dur: 0.008, gain: 0.7, bp: 3400 * k, q: 1.4, attack: 0.0004 }); b.tone({ type: 'triangle', at: 0.014, f: sweep(420 * k, 190 * k, 0.02), dur: 0.06, gain: 0.8, attack: 0.0008 });
      b.noise({ at: 0.014, dur: 0.02, gain: 0.6, bp: 1500 * k, q: 1.2, attack: 0.0005 }); for (const [f, dur, gain] of [[1180, 0.14, 0.1], [2460, 0.09, 0.05]] as const) b.tone({ at: 0.014, f: f * k, dur, gain, attack: 0.001 });
    },
  },
};
/** Seconds after which a car is beside the listener. */
export const PASS = 1.15;

export const CITY_IDS = Object.keys(CITY) as CityId[];

export async function renderCity(id: CityId, variant: number): Promise<AudioBuffer> {
  const { seconds, level, loop, room, rate, build } = CITY[id], dur = seconds + (loop ? OVERLAP : 0), seed = CITY_IDS.indexOf(id) * 89 + variant * 17 + 5;
  const raw = await render(dur, (b) => build(b, dur, variant), { room, rate, seed, ...(loop ? { rms: level, trim: false } : { peak: level }) });
  return loop ? seamless(raw, OVERLAP) : raw;
}
