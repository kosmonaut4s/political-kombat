import { bed, murmur } from './ambience';
import { call, talk, type Throat } from './speech';
import { type Bench, render, type Room, seamless, sweep, type Tone, VOWELS } from './synth';

/** The open city at night in the rain. Which of them are heard where is decided in src/world/sound. */
export type CityId =
  | 'wind' | 'draught' | 'rain' | 'leaves' | 'roof' | 'traffic' | 'crowd' | 'water' | 'crickets' | 'neon' | 'vent' | 'stall' | 'rotor'
  | 'moto' | 'bike' | 'scooter' | 'tyres' | 'taxi' | 'rails' | 'boat' | 'patrol' | 'start' | 'brake'
  | 'car' | 'bus' | 'flyer' | 'sbahn' | 'siren' | 'tram' | 'station' | 'clock' | 'pigeons' | 'beep' | 'sayM' | 'sayF' | 'laughM' | 'laughF' | 'boom' | 'crackle';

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

/** A pitch that begins its second round where the first one ends: where the end of a loop lies over its beginning, a quarter of a wave apart, both add up to the same loudness. */
const fit = (f: number, seconds: number): number => (Math.round(f * seconds) + 0.25) / seconds;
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
    seconds: 8.3, variants: 1, level: 0.02, rate: 16000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.6, low: 130, high: 400, q: 0.9, step: 2.1 });
      bed(b, dur, { colour: 'brown', gain: 0.5, low: 60, high: 130, q: 0.7 });
    },
  },
  // it finds the gaps between the houses and whistles in them, never on one note
  draught: {
    seconds: 7.1, variants: 1, level: 0.016, rate: 16000, loop: true, room: 'hall', build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.4, low: 300, high: 620, q: 9, step: 1.3 });
      bed(b, dur, { colour: 'pink', gain: 0.13, low: 640, high: 1050, q: 13, step: 0.9 });
      bed(b, dur, { colour: 'pink', gain: 0.35, low: 180, high: 300, q: 1.6, step: 1.7 });
    },
  },
  // on stone: soft, with drops that one can tell apart
  rain: {
    seconds: 6.7, variants: 1, level: 0.017, rate: 32000, loop: true, build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.15, low: 3600, high: 6200, hp: 900 });
      bed(b, dur, { colour: 'pink', gain: 0.22, low: 600, high: 1500, q: 0.6 });
      taps(b, dur, { count: 230, gain: 0.5, low: 1100, high: 5200, long: 0.018, q: 2.2 });
      bubbles(b, dur, { count: 44, gain: 0.16, low: 620, high: 1900, wet: 0.05 });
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
    seconds: 11.3, variants: 1, level: 0.019, rate: 16000, loop: true, room: 'space', build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'brown', gain: 0.75, low: 75, high: 165, q: 0.6, step: 2.3 });
      bed(b, dur, { colour: 'pink', gain: 0.2, low: 230, high: 460, q: 0.8, step: 2.6 });
      hum(b, dur, [[73.42, 0.07], [73.9, 0.06], [110, 0.055], [110.4, 0.05], [146.83, 0.025], [220, 0.012]]);
      for (const start of [0.2, 1.1, 3.9, 4.6, 6.8]) {
        const len = r.range(2.6, 4.8), at = start + r.range(0, 0.4), f = r.range(92, 170);
        b.noise({ colour: 'pink', at, dur: len, gain: r.range(0.14, 0.32), shape: 'swell', bp: [[0, 280], [len / 2, 520], [len, 250]], q: 1.1, wet: 0.45 });
        b.tone({ type: 'triangle', at, f: doppler(f, 14, 30, len / 2, len), dur: len, gain: 0.09, shape: 'swell', wet: 0.4 });
      }
    },
  },

  // ------------------------------------------------ what is near
  crowd: { seconds: 9.7, variants: 1, level: 0.026, rate: 16000, loop: true, room: 'hall', build(b, dur) { murmur(b, dur, { voices: 12, gain: 1, wet: 0.3, top: 1900 }); } },
  // the Spree against the wall of its quay
  water: {
    seconds: 7.9, variants: 1, level: 0.022, rate: 22050, loop: true, build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'pink', gain: 0.16, low: 260, high: 560, q: 0.7, step: 1.1 });
      for (let t = 0.05; t < dur - 1.3; t += r.range(0.55, 1.35)) { const f = r.range(0.75, 1.2); b.noise({ colour: 'pink', at: t, dur: r.range(0.6, 1.2), attack: 0.2, gain: r.range(0.25, 0.7), shape: 'swell', bp: [[0, 300 * f], [0.2, 760 * f], [0.6, 280 * f]], q: 1.2, wet: 0.25 }); }
      bubbles(b, dur, { count: 80, gain: 0.34, low: 240, high: 900, wet: 0.3 });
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
    seconds: 5, variants: 1, level: 0.022, rate: 16000, loop: true, build(b, dur) {
      hum(b, dur, [[100, 0.5], [200, 0.36], [300, 0.2], [400, 0.13], [600, 0.08], [800, 0.04], [1200, 0.02]]);
      // loose contacts
      for (let i = 0; i < 4; i++) b.noise({ at: b.rng.range(0.1, dur - 0.4), dur: b.rng.range(0.05, 0.16), gain: 0.16, hp: 1800, lp: 5200, shape: 'hold', attack: 0.006, release: 0.03, am: [100, 1] });
      taps(b, dur, { count: 16, gain: 0.4, low: 1800, high: 5200, long: 0.01, q: 1.6 });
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
    seconds: 3, variants: 4, level: 0.42, rate: 22050, build(b, dur) {
      const f = b.rng.range(0.8, 1.25), end = dur - 0.1, by = PASS, path = (hz: number) => doppler(hz * f, 14, 5, by, end);
      wet(b, { by, end, gain: 0.72, f: b.rng.range(0.85, 1.15), late: 0.12 });
      // the motor whirrs, and the inverter sings above it
      for (const [hz, gain] of [[196, 0.2], [294, 0.13], [588, 0.06], [1176, 0.018]] as const) b.tone({ type: 'triangle', f: path(hz), dur: end, gain, shape: 'swell', attack: by, wet: 0.12 });
      b.tone({ f: path(74), dur: end, gain: 0.26, shape: 'swell', attack: by });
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
    seconds: 5.2, variants: 2, level: 0.26, rate: 16000, room: 'space', build(b) {
      const f = b.rng.range(0.85, 1.2), end = 4, by = 1.9, path = (hz: number) => doppler(hz * f, 24, 26, by, end);
      for (const [hz, gain] of [[146.83, 0.22], [220, 0.16], [440, 0.05]] as const) b.tone({ type: 'triangle', f: path(hz), dur: end, gain, shape: 'swell', attack: by, wet: 0.35 });
      b.noise({ colour: 'pink', dur: end, gain: 0.5, shape: 'swell', attack: by, bp: [[0, 260], [by, 640 * f], [end, 220]], q: 0.9, wet: 0.35 });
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
    seconds: 9.5, variants: 1, level: 0.24, rate: 22050, room: 'space', build(b) {
      for (let i = 0; i < 9; i++) b.tone({ type: 'triangle', at: i * 0.8, f: (i % 2 ? 582 : 436) * (1.015 - i * 0.004), dur: 0.82, gain: 0.3 * Math.sin((Math.PI * (i + 0.6)) / 9.2) ** 2, shape: 'hold', attack: 0.05, release: 0.08, lp: 760, wet: 0.8 });
    },
  },
  tram: {
    seconds: 2.2, variants: 1, level: 0.3, rate: 22050, room: 'hall', build(b) {
      for (const at of [0, 0.27]) { b.metal({ f: 1040, ratios: [1, 2.02, 2.74, 3.9], at, dur: 1.4, gain: 0.34, attack: 0.003, wet: 0.35 }); b.noise({ at, dur: 0.012, gain: 0.16, bp: 2600, q: 1.5, wet: 0.3 }); }
    },
  },
  // a gong before something important, and then nobody says it. The loudspeaker has neither bass nor treble, and the hall takes the rest.
  station: {
    seconds: 4.2, variants: 2, level: 0.32, rate: 22050, room: 'hall', build(b, _, variant) {
      const box = b.ctx.createBiquadFilter(), lid = b.ctx.createBiquadFilter(), notes = variant ? [659.25, 523.25, 783.99] : [587.33, 783.99, 659.25, 880];
      box.type = 'highpass'; box.frequency.value = 400; lid.type = 'lowpass'; lid.frequency.value = 2600;
      b.mix(box.connect(lid), 0, 0.6);
      notes.forEach((f, i) => { for (const [k, gain] of [[1, 0.5], [2, 0.1], [3, 0.04]] as const) b.tone({ f: f * k, at: i * 0.42, dur: 1.7 / k ** 0.5, gain, attack: 0.012, to: box }); });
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
  const raw = await render(dur, (b) => build(b, dur, variant), { room, rate, seed, ...(loop ? { rms: level, trim: false } : { peak: level }) });
  return loop ? seamless(raw, OVERLAP) : raw;
}
