import { sweep } from '../synth';
import { air, arc, blast, charge, edge, flesh, glitch, holo, type Recipe, shards, steel, sub, wall } from './layers';

export type EffectId = 'hitEnergy' | 'hitFire' | 'hitWind' | 'hitShock' | 'hitMetal' | 'special' | 'ultimate' | 'spawn' | 'expire' | 'teleport' | 'heal' | 'buff' | 'finisherStart' | 'finisherHit';

/** Techniques: what they are made of when they hit, and what everybody shares. What belongs to one person alone stands in `signatures.ts`. */
export const EFFECTS: Record<EffectId, Recipe> = {
  // plasma: a ball that is torn open
  hitEnergy: {
    seconds: 1.1, variants: 4, level: 0.84, priority: 2, press: 1.8, room: 'hall', build(b) {
      const k = b.rng.range(0.92, 1.1);
      flesh(b, { size: 0.5, gain: 0.55 }); sub(b, { from: 260, to: 44, dur: 0.42, gain: 0.95, drive: 2.4 });
      for (const pan of [-0.5, 0.5]) b.tone({ f: sweep(1900 * k, 110 * k, 0.3), dur: 0.42, gain: 0.5, fm: [0.503, 5.5, 0.24], attack: 0.001, drive: 1.6, pan, detune: pan * 40, wet: 0.24 });
      b.noise({ dur: 0.36, gain: 0.55, bp: sweep(5600 * k, 700, 0.26), q: 1.6, attack: 0.001, drive: 1.8, wet: 0.24 });
    },
  },
  hitFire: {
    seconds: 1.1, variants: 4, level: 0.86, priority: 2, build(b) {
      flesh(b, { size: 0.6, gain: 0.55 }); blast(b, { dur: 0.75, gain: 0.8, bright: 4600, low: 46, wet: 0.16 });
      const r = b.rng; for (let t = 0.04; t < 0.6; t += r.range(0.01, 0.05)) b.noise({ at: t, dur: r.range(0.004, 0.014), gain: r.range(0.15, 0.6) * (1 - t), bp: r.range(1800, 6400), q: 1.3, attack: 0.0004, pan: r.range(-0.7, 0.7) });
      b.noise({ colour: 'pink', at: 0.02, dur: 0.6, gain: 0.6, shape: 'swell', attack: 0.1, bp: sweep(420, 1300, 0.4), q: 0.8, am: [r.range(15, 22), 0.6] });
    },
  },
  hitWind: { seconds: 0.95, variants: 4, level: 0.5, priority: 2, build(b) { const k = b.rng.range(0.9, 1.12); flesh(b, { size: 0.3, gain: 0.6 }); sub(b, { from: 190, to: 74, dur: 0.18, gain: 0.55 }); air(b, { dur: 0.62, gain: 1.3, low: 500 * k, high: 4200 * k, turn: 0.12, q: 1.5, wet: 0.18 }); air(b, { at: 0.05, dur: 0.5, gain: 0.7, low: 1200 * k, high: 260, turn: 0.4, q: 3.5, from: 0.7, wet: 0.18 }); } },
  hitShock: {
    seconds: 0.95, variants: 4, level: 0.86, priority: 2, press: 1.6, build(b) {
      flesh(b, { size: 0.3, gain: 0.5 }); edge(b, { f: 2300, gain: 0.9, dur: 0.07 }); arc(b, { dur: 0.46, gain: 0.95, f: 100 * b.rng.pick([1, 1, 1.5]), wet: 0.16 });
      sub(b, { from: 230, to: 50, dur: 0.24, gain: 0.8, drive: 3 }); for (const at of [0.11, 0.2]) b.noise({ at: at * b.rng.range(0.85, 1.2), dur: 0.03, gain: 0.8, bp: 2600, q: 0.7, attack: 0.0003, drive: 2, pan: b.rng.range(-0.6, 0.6), wet: 0.2 });
    },
  },
  hitMetal: { seconds: 1.1, variants: 4, level: 0.9, priority: 2, press: 2.2, room: 'hall', build(b) { const k = b.rng.range(0.92, 1.1); flesh(b, { size: 0.6, gain: 0.5 }); steel(b, { f: 205 * k, dur: 0.75, gain: 1.05, wet: 0.24, bend: 1.08 }); sub(b, { from: 180, to: 52, dur: 0.3, gain: 0.8 }); b.noise({ dur: 0.05, gain: 0.7, bp: 2400 * k, q: 0.9, attack: 0.0003, drive: 2.6 }); } },
  // a technique begins: the suit under the suit takes current
  special: { seconds: 0.85, variants: 2, level: 0.6, priority: 2, press: 1.5, build(b) { charge(b, { dur: 0.2, from: 98, to: 294, gain: 0.9, wet: 0.14 }); sub(b, { at: 0.18, from: 160, to: 58, dur: 0.26, gain: 0.75 }); edge(b, { at: 0.18, f: 1175, gain: 0.45, dur: 0.12, wet: 0.24 }); } },
  /** The great moment of everybody: the city holds its breath, then all of its current goes into one person. */
  ultimate: {
    seconds: 3.4, variants: 1, level: 0.8, priority: 2, press: 1.7, room: 'space', build(b) {
      blast(b, { dur: 0.7, gain: 0.55, bright: 4200, low: 36 }); charge(b, { at: 0.12, dur: 1.05, from: 65.4, to: 261.6, gain: 0.8, notes: [1, 1.5, 2, 3.01], wet: 0.3 });
      arc(b, { at: 0.35, dur: 0.8, gain: 0.32, wet: 0.3 }); glitch(b, { at: 1.02, dur: 0.15, slices: 8, f: 520, gain: 0.4, wet: 0.2 });
      sub(b, { at: 1.2, from: 220, to: 31, dur: 1.3, gain: 1.2, drive: 3 }); wall(b, [65.41, 130.81, 196, 311.13], { at: 1.2, dur: 1.5, gain: 0.85, bright: 7800, wet: 0.35 }); edge(b, { at: 1.2, f: 1900, gain: 0.55, dur: 0.2, wet: 0.35 });
    },
  },
  spawn: { seconds: 0.5, variants: 3, level: 0.4, priority: 2, build(b) { const k = b.rng.range(0.94, 1.08); b.tone({ f: sweep(340 * k, 980 * k, 0.09), dur: 0.2, gain: 0.7, fm: [1.41, 2, 0.08], attack: 0.002, wet: 0.16 }); air(b, { dur: 0.24, gain: 0.6, low: 700, high: 3400, turn: 0.35, wet: 0.1 }); sub(b, { from: 180, to: 88, dur: 0.12, gain: 0.45 }); } },
  expire: { seconds: 0.5, variants: 3, level: 0.27, priority: 3, build(b) { shards(b, { dur: 0.28, count: 14, gain: 0.8, low: 1500, high: 6400, ring: 0.04 }); b.noise({ dur: 0.22, gain: 0.35, bp: sweep(3600, 1100, 0.2), q: 1.6, attack: 0.002 }); } },
  // out of the picture in slices, and into it in slices
  teleport: { seconds: 1.2, variants: 2, level: 0.6, priority: 2, build(b) { glitch(b, { dur: 0.26, slices: 12, f: 880, gain: 0.6, wet: 0.16 }); b.tone({ f: sweep(1500, 70, 0.28), dur: 0.3, gain: 0.5, fm: [2.01, 3, 0.2], attack: 0.004, wet: 0.2 }); b.noise({ at: 0.34, dur: 0.22, gain: 0.6, shape: 'rise', bp: sweep(600, 4800, 0.2), q: 2 }); sub(b, { at: 0.55, from: 210, to: 60, dur: 0.26, gain: 0.85 }); glitch(b, { at: 0.55, dur: 0.14, slices: 7, f: 1320, gain: 0.4, wet: 0.2 }); } },
  heal: { seconds: 1.9, variants: 1, level: 0.42, priority: 3, room: 'hall', build(b) { for (const [i, f] of [261.63, 329.63, 392, 523.25].entries()) b.tone({ at: i * 0.09, f, dur: 1.1, gain: 0.32, shape: 'swell', attack: 0.22, fm: [2, 0.8, 0.6], pan: i % 2 ? 0.4 : -0.4, wet: 0.4 }); holo(b, [[1046.5, 0.3], [1318.5, 0.42], [1567.98, 0.54]], { dur: 0.6, gain: 0.32, wet: 0.5 }); air(b, { dur: 1, gain: 0.3, low: 500, high: 2600, wet: 0.3 }); } },
  buff: { seconds: 1.6, variants: 1, level: 0.62, priority: 3, press: 1.4, room: 'hall', build(b) { charge(b, { dur: 0.42, from: 110, to: 330, gain: 0.6 }); wall(b, [110, 164.81, 220, 329.63], { at: 0.4, dur: 0.85, gain: 0.75, bright: 6400 }); sub(b, { at: 0.4, from: 180, to: 55, dur: 0.4, gain: 0.8 }); steel(b, { at: 0.4, f: 440, dur: 0.5, gain: 0.25, wet: 0.3 }); } },
  // the light goes, and one spotlight is left
  finisherStart: {
    seconds: 3.2, variants: 1, level: 0.94, priority: 3, room: 'space', build(b) {
      b.noise({ dur: 0.05, gain: 0.8, bp: 1500, q: 0.9, attack: 0.0004, drive: 2.4, wet: 0.3 }); sub(b, { from: 210, to: 30, dur: 1.6, gain: 1.2, drive: 3 });
      b.ensemble(3, 22, { type: 'sawtooth', f: [[0, 220], [1.3, 55]], dur: 1.6, gain: 0.45, attack: 0.02, lp: [[0, 3200], [1.5, 240]], q: 7, drive: 2, am: [9, 0.4], wet: 0.3 });
      charge(b, { at: 1.1, dur: 1.1, from: 82.4, to: 329.6, gain: 0.7, wet: 0.35 }); steel(b, { f: 98, dur: 2, gain: 0.45, wet: 0.45, bend: 1.4 }); arc(b, { at: 1.6, dur: 0.6, gain: 0.3, wet: 0.35 });
    },
  },
  finisherHit: {
    seconds: 2.6, variants: 2, level: 0.8, priority: 3, press: 1.5, room: 'space', build(b) {
      flesh(b, { size: 1, gain: 0.9, wet: 0.2 }); blast(b, { dur: 1.6, gain: 1.1, bright: 8200, low: 32, wet: 0.3 }); edge(b, { f: 2300, gain: 0.8, dur: 0.2, wet: 0.3 });
      arc(b, { at: 0.02, dur: 0.6, gain: 0.45, wet: 0.3 }); steel(b, { f: 131, dur: 1.4, gain: 0.55, wet: 0.35, bend: 1.25 }); shards(b, { at: 0.05, dur: 0.9, count: 36, gain: 0.34, low: 900, high: 7000, wet: 0.35, ring: 0.06 });
    },
  },
};
