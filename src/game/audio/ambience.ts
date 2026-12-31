import type { SfxId } from './sfx';
import { anybody, talk } from './speech';
import { type Bench, render, type Room, seamless, sweep } from './synth';

export type Place = 'storm' | 'night' | 'hall' | 'plaza' | 'studio' | 'press' | 'lobby';
export type AmbienceId = Place | 'none';

export interface Scene {
  /** loop length; the overlap for the seam is added on top */
  seconds: number;
  rms: number;
  room?: Room;
  build(b: Bench, dur: number): void;
  /** single sounds scattered over the loop so that it does not repeat audibly */
  sprinkle?: { id: SfxId; gap: readonly [number, number]; gain: number };
}

const OVERLAP = 1.5;

/** Steady noise bed; the filter wanders slowly so that wind and rain breathe. */
export function bed(b: Bench, dur: number, o: { colour: 'white' | 'pink' | 'brown'; gain: number; low: number; high: number; q?: number; hp?: number; step?: number }) {
  for (const pan of [-0.75, 0.75]) {
    const f: [number, number][] = [];
    for (let t = 0; t < dur; t += o.step ?? 1.4) f.push([t, b.rng.range(o.low, o.high)]);
    if (o.hp) b.noise({ colour: o.colour, dur, gain: o.gain, shape: 'hold', attack: 0.01, hp: o.hp, lp: f, pan });
    else b.noise({ colour: o.colour, dur, gain: o.gain, shape: 'hold', attack: 0.01, bp: f, q: o.q ?? 0.8, pan });
  }
}

/** Unintelligible crowd: random syllables of artificial voices, no words and no recordings. */
export function murmur(b: Bench, dur: number, o: { voices: number; gain: number; wet: number; top?: number }) {
  const { rng: r } = b;
  for (let v = 0; v < o.voices; v++) talk(b, { ...anybody(b), gain: (o.gain / Math.sqrt(o.voices)) * r.range(0.5, 1.2), from: r.range(0.05, 1.2), to: dur - 0.05, top: (o.top ?? 1900) * r.range(0.8, 1.3), pan: r.range(-0.95, 0.95), wet: o.wet });
}

/** Single drops in front of the steady rain, on a few shared stereo positions to keep the graph small. */
function drops(b: Bench, dur: number, count: number, gain: number) {
  const r = b.rng, spots = [-0.9, -0.45, 0, 0.45, 0.9].map((pan) => b.bus(pan, 0));
  for (let i = 0; i < count; i++) b.noise({ at: r.range(0, dur - 0.05), dur: r.range(0.006, 0.022), gain: gain * r.range(0.3, 1), bp: r.range(1500, 6200), q: 2.5, to: spots[i % spots.length] });
}

/** A pitch that begins its second round where the first one ends: where the end of a loop lies over its beginning, a quarter of a wave apart, both add up to the same loudness. */
export const fit = (f: number, seconds: number): number => (Math.round(f * seconds) + 0.25) / seconds;
/** The grid of the city: mains and what hangs on it, never quite in tune with each other. */
function mains(b: Bench, dur: number, gain: number, notes: readonly (readonly [f: number, gain: number])[]) {
  for (const [f, g] of notes) for (const [off, pan] of [[0, -0.5], [0.35, 0.5]] as const) b.tone({ f: fit(f + off, dur - OVERLAP), dur, gain: gain * g, shape: 'hold', attack: 0.01, pan });
}
/** Machines that talk to each other: short runs of very small ticks, now left and now right. */
function data(b: Bench, dur: number, o: { runs: number; gain: number; low: number; high: number }) {
  const r = b.rng, sides = [-0.8, -0.3, 0.4, 0.85].map((pan) => b.bus(pan, 0.3));
  for (let i = 0; i < o.runs; i++) {
    const step = r.pick([0.041, 0.055, 0.083]), f = r.range(o.low, o.high), to = sides[i % 4]; let at = r.range(0.1, dur - 1);
    for (let k = 0, n = 3 + r.int(8); k < n; k++, at += step) if (r.chance(0.7)) b.tone({ at, f: f * r.pick([1, 1, 1.26, 1.5]), dur: 0.016, gain: o.gain * r.range(0.3, 1), attack: 0.001, fm: [1.41, 1.2, 0.01], to });
  }
}
/** Something large and far away gives way: thunder, a train below the ground, a gate. */
function rumble(b: Bench, at: number, dur: number, gain: number, pan: number) {
  b.noise({ colour: 'brown', at, dur, gain, shape: 'swell', attack: dur * 0.25, lp: [[0, 90], [dur * 0.25, 240], [dur, 70]], pan, wet: 0.4 });
  b.noise({ colour: 'pink', at: at + dur * 0.1, dur: dur * 0.6, gain: gain * 0.3, shape: 'swell', bp: sweep(320, 150, dur * 0.6), q: 0.8, am: [b.rng.range(5, 9), 0.6], pan: -pan, wet: 0.5 });
}
/** A servo or a lift behind the wall. */
function servo(b: Bench, at: number, dur: number, f: number, gain: number, pan: number) {
  b.tone({ type: 'sawtooth', at, f: [[0, f * 0.6], [dur * 0.25, f], [dur * 0.8, f * 0.97], [dur, f * 0.5]], dur, gain, shape: 'swell', attack: dur * 0.2, lp: 1200, pan, wet: 0.5 });
}

export const SCENES: Record<Place, Scene> = {
  // rain on concrete and sheet metal, far thunder, and lamps that do not like the water
  storm: {
    seconds: 11, rms: 0.05, room: 'space', build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'pink', gain: 0.5, low: 3400, high: 6800, hp: 700, step: 0.9 });
      bed(b, dur, { colour: 'pink', gain: 0.55, low: 300, high: 900, q: 1.1, step: 1.3 });
      bed(b, dur, { colour: 'brown', gain: 0.45, low: 50, high: 110, q: 0.7 });
      drops(b, dur, 130, 0.5);
      rumble(b, 1.2, 4.5, 1.5, -0.4); rumble(b, 6.8, 3.6, 0.9, 0.5);
      mains(b, dur, 0.05, [[100, 1], [200, 0.4]]);
      for (let i = 0; i < 5; i++) b.noise({ at: r.range(0.3, dur - 1), dur: r.range(0.05, 0.2), gain: 0.12, hp: 2200, shape: 'hold', attack: 0.004, release: 0.03, am: [100, 1], pan: r.range(-0.8, 0.8), wet: 0.3 });
    },
  },
  // a roof at night: the city below it, one machine that never sleeps, and something that flies past far away
  night: {
    seconds: 12, rms: 0.02, room: 'space', build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'brown', gain: 0.8, low: 70, high: 150, q: 0.6, step: 2.2 });
      bed(b, dur, { colour: 'pink', gain: 0.22, low: 380, high: 980, q: 1.6, step: 1.7 });
      mains(b, dur, 0.055, [[50, 1], [100, 0.8], [150, 0.3], [300, 0.14]]);
      for (const [at, f, pan] of [[0.8, 164, -0.7], [6.2, 123, 0.6]] as const) b.tone({ type: 'triangle', at, f: [[0, f * 1.06], [2.2, f], [4.6, f * 0.93]], dur: 4.6, gain: 0.09, shape: 'swell', attack: 2.2, lp: 700, pan, wet: 0.7 });
      servo(b, 4.4, 1.6, 210, 0.05, 0.75);
      data(b, dur, { runs: 5, gain: 0.05, low: 1800, high: 3600 });
      for (let i = 0; i < 3; i++) b.noise({ colour: 'pink', at: r.range(0.3, dur - 4), dur: r.range(2.4, 3.6), gain: 0.22, shape: 'swell', bp: sweep(r.range(240, 420), r.range(520, 760), 3), q: 0.9, pan: r.range(-0.9, 0.9), wet: 0.4 });
    },
  },
  // the rows are full, the ventilation runs, and the voting machine waits
  hall: {
    seconds: 11, rms: 0.03, room: 'hall', build(b, dur) {
      murmur(b, dur, { voices: 20, gain: 1.3, wet: 0.6, top: 1500 });
      bed(b, dur, { colour: 'pink', gain: 0.12, low: 150, high: 260, q: 0.6, step: 2 });
      mains(b, dur, 0.02, [[100, 1], [400, 0.3]]);
      data(b, dur, { runs: 4, gain: 0.03, low: 900, high: 1500 });
      for (const [at, pan] of [[2.3, -0.6], [7.9, 0.5]] as const) { b.noise({ colour: 'pink', at, dur: 0.07, gain: 0.5, bp: 260, q: 1.2, attack: 0.003, pan, wet: 0.7 }); b.tone({ at, f: sweep(140, 82, 0.05), dur: 0.12, gain: 0.3, attack: 0.003, pan, wet: 0.6 }); }
    },
  },
  // open ground, many people behind the barriers, drones above and a wall of light that hums
  plaza: {
    seconds: 12, rms: 0.026, room: 'space', build(b, dur) {
      bed(b, dur, { colour: 'pink', gain: 0.36, low: 280, high: 840, q: 1.3, step: 1.5 });
      bed(b, dur, { colour: 'brown', gain: 0.6, low: 70, high: 130, q: 0.6 });
      murmur(b, dur, { voices: 14, gain: 0.8, wet: 0.65, top: 1100 });
      mains(b, dur, 0.03, [[100, 1], [200, 0.6], [600, 0.12]]);
      for (const [at, f, pan] of [[0.6, 176, 0.8], [5.4, 189, -0.8]] as const) for (const k of [1, 1.03, 2.02]) b.tone({ type: 'sawtooth', at, f: [[0, f * k * 1.05], [2.5, f * k], [5, f * k * 0.95]], dur: 5, gain: 0.035, shape: 'swell', attack: 2.5, lp: 900, pan, wet: 0.45 });
      rumble(b, 8.2, 2.8, 0.5, 0.2);
    },
  },
  // racks full of fans, relays, and somebody whispers behind the glass
  studio: {
    seconds: 11, rms: 0.018, room: 'room', build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'pink', gain: 0.3, low: 190, high: 300, q: 0.5, step: 2 });
      b.noise({ colour: 'pink', dur, gain: 0.12, shape: 'hold', attack: 0.01, bp: 1150, q: 5, pan: -0.4 }); b.noise({ colour: 'pink', dur, gain: 0.1, shape: 'hold', attack: 0.01, bp: 1420, q: 6, pan: 0.5 });
      mains(b, dur, 0.06, [[100, 1], [200, 0.35], [300, 0.2]]);
      murmur(b, dur, { voices: 6, gain: 0.55, wet: 0.2, top: 1000 });
      data(b, dur, { runs: 9, gain: 0.05, low: 1400, high: 3200 });
      for (let i = 0; i < 5; i++) b.noise({ at: r.range(0.2, dur - 0.3), dur: 0.012, gain: 0.35, bp: r.range(1500, 2600), q: 2, attack: 0.0005, pan: r.range(-0.7, 0.7), wet: 0.25 });
    },
  },
  press: {
    seconds: 11, rms: 0.028, room: 'room', sprinkle: { id: 'cameraFlash', gap: [0.25, 1.9], gain: 0.4 }, build(b, dur) {
      const r = b.rng;
      murmur(b, dur, { voices: 16, gain: 1.15, wet: 0.35, top: 2100 });
      bed(b, dur, { colour: 'pink', gain: 0.1, low: 240, high: 460, q: 0.6 });
      mains(b, dur, 0.02, [[100, 1], [200, 0.5]]);
      // motors that turn a lens, and flashes that fill up again
      for (let i = 0; i < 6; i++) servo(b, r.range(0.1, dur - 0.7), r.range(0.18, 0.4), r.range(620, 1100), 0.04, r.range(-0.8, 0.8));
      for (let i = 0; i < 3; i++) { const at = r.range(0.3, dur - 1.8), f = r.range(3800, 5200); b.tone({ at, f: sweep(f * 0.4, f, 1.1), dur: 1.3, gain: 0.02, shape: 'swell', attack: 0.9, pan: r.range(-0.8, 0.8), wet: 0.2 }); }
    },
  },
  // behind the menus: a room full of quiet machines and rain on the other side of the glass. No note in it, because every music has to fit.
  lobby: {
    seconds: 11.5, rms: 0.014, room: 'space', build(b, dur) {
      const r = b.rng;
      bed(b, dur, { colour: 'pink', gain: 0.34, low: 260, high: 640, q: 1.4, step: 2.4 });
      bed(b, dur, { colour: 'brown', gain: 0.6, low: 60, high: 120, q: 0.7, step: 2.6 });
      bed(b, dur, { colour: 'pink', gain: 0.07, low: 2600, high: 4600, q: 0.7, step: 1.6 });
      data(b, dur, { runs: 7, gain: 0.045, low: 1300, high: 3000 });
      for (const [at, pan] of [[1.4, -0.7], [5, 0.7], [8, -0.2]] as const) b.noise({ colour: 'pink', at, dur: 3, gain: 0.3, shape: 'swell', bp: sweep(r.range(300, 500), r.range(900, 1500), 2.6), q: 2.4, pan, wet: 0.6 });
      rumble(b, 6.2, 3.6, 0.5, -0.3);
    },
  },
};

export async function renderAmbience(id: Place): Promise<AudioBuffer> {
  const s = SCENES[id], dur = s.seconds + OVERLAP;
  const raw = await render(dur, (b) => s.build(b, dur), { channels: 2, room: s.room, rms: s.rms, trim: false, seed: s.seconds * 3 + id.length * 11 });
  return seamless(raw, OVERLAP);
}
