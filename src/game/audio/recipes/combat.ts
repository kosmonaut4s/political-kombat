import { type Bench, sweep } from '../synth';
import { air, arc, blast, edge, flesh, glitch, holo, type Recipe, shards, steel, sub, wall } from './layers';

export type CombatId =
  | 'hitLight' | 'hitHeavy' | 'hitKick' | 'hitKickHeavy' | 'hitCrush' | 'block' | 'blockHeavy' | 'armor' | 'parry' | 'counter' | 'tech' | 'grab' | 'fall' | 'knockdown'
  | 'whiffLight' | 'whiffHeavy' | 'whiffKick' | 'jump' | 'land' | 'dodge' | 'ko' | 'combo' | 'noEnergy';

/** Cloth that is pulled tight. */
const cloth = (b: Bench, at: number, dur: number, gain: number) => { for (let t = at; t < at + dur; t += b.rng.range(0.012, 0.03)) b.noise({ at: t, dur: b.rng.range(0.015, 0.04), gain: gain * b.rng.range(0.4, 1), shape: 'swell', attack: 0.008, bp: b.rng.range(1400, 4200), q: 1.2, pan: b.rng.range(-0.4, 0.4) }); };

/**
 * A blow has three storeys: the floor (what the loudspeaker pushes), the body in the middle, which a phone can play as well, and the current on top. A punch is
 * hard and bright, a kick long and deep; what is heavy has more floor and rings after.
 */
export const COMBAT: Record<CombatId, Recipe> = {
  hitLight: {
    seconds: 0.42, variants: 6, level: 0.74, priority: 2, press: 1.6, build(b) {
      flesh(b, { size: 0.15, gain: 0.95 }); edge(b, { f: 1750 * b.rng.range(0.85, 1.2), gain: 0.5, dur: 0.06 });
      sub(b, { from: 235, to: 92, dur: 0.12, gain: 0.55, fall: 0.03 });
    },
  },
  hitKick: {
    seconds: 0.5, variants: 5, level: 0.78, priority: 2, press: 1.8, build(b) {
      flesh(b, { size: 0.6, gain: 1 }); sub(b, { from: 180, to: 68, dur: 0.19, gain: 0.8 });
      b.noise({ dur: 0.045, gain: 0.55, bp: sweep(980, 520, 0.03), q: 1.6, attack: 0.0005, drive: 2.6 });
      edge(b, { f: 940 * b.rng.range(0.88, 1.12), gain: 0.32, dur: 0.075, ratio: 1.41 });
    },
  },
  hitHeavy: {
    seconds: 0.85, variants: 5, level: 0.86, priority: 2, press: 2.2, room: 'hall', build(b) {
      flesh(b, { size: 0.7, gain: 1.05, wet: 0.14 }); sub(b, { from: 205, to: 47, dur: 0.38, gain: 1.05, drive: 2.6 });
      edge(b, { f: 1320 * b.rng.range(0.88, 1.12), gain: 0.62, dur: 0.12, wet: 0.2 });
      steel(b, { f: 310 * b.rng.range(0.9, 1.12), dur: 0.34, gain: 0.34, wet: 0.24, bend: 1.15 });
      shards(b, { at: 0.012, dur: 0.14, count: 12, gain: 0.3, low: 900, high: 5200 });
    },
  },
  hitKickHeavy: {
    seconds: 0.95, variants: 4, level: 0.84, priority: 2, press: 2.4, room: 'hall', build(b) {
      flesh(b, { size: 1, gain: 1.05, wet: 0.14 }); sub(b, { from: 150, to: 37, dur: 0.5, gain: 1.2, drive: 3 });
      b.noise({ dur: 0.09, gain: 0.75, bp: sweep(760, 330, 0.05), q: 1.3, attack: 0.0006, drive: 3, wet: 0.16 });
      steel(b, { f: 176 * b.rng.range(0.92, 1.1), dur: 0.42, gain: 0.4, wet: 0.26, bend: 1.22 });
      edge(b, { at: 0.01, f: 720, gain: 0.4, dur: 0.13, ratio: 1.41, wet: 0.2 });
    },
  },
  // laid over a heavy blow that takes a great deal: something inside gives way, and the lamps flicker
  hitCrush: {
    seconds: 1.4, variants: 3, level: 0.8, priority: 2, press: 1.5, room: 'hall', build(b) {
      blast(b, { dur: 0.7, gain: 0.6, bright: 3800, low: 34, wet: 0.24 });
      shards(b, { at: 0.02, dur: 0.24, count: 22, gain: 0.6, low: 700, high: 3600, wet: 0.2 });
      glitch(b, { at: 0.1, dur: 0.17, slices: 9, f: 240 * b.rng.range(0.9, 1.15), gain: 0.38, wet: 0.2 });
    },
  },
  block: {
    seconds: 0.45, variants: 5, level: 0.6, priority: 2, press: 1.5, build(b) {
      const k = b.rng.range(0.92, 1.1);
      b.noise({ dur: 0.05, gain: 0.8, bp: sweep(1250 * k, 700 * k, 0.03), q: 1.1, attack: 0.0004, drive: 2 }); b.tone({ type: 'triangle', f: sweep(330 * k, 168 * k, 0.03), dur: 0.12, gain: 0.75, drive: 1.6 });
      // the shield answers
      for (const [n, pan] of [[1, -0.3], [1.5, 0.3]] as const) b.tone({ at: 0.004, f: 880 * n * k, dur: 0.17, gain: 0.24, fm: [1.41, 1.6, 0.05], pan, wet: 0.2 });
      sub(b, { from: 140, to: 82, dur: 0.12, gain: 0.4 });
    },
  },
  blockHeavy: {
    seconds: 0.8, variants: 3, level: 0.74, priority: 2, press: 1.8, room: 'hall', build(b) {
      flesh(b, { size: 0.5, gain: 0.55 }); sub(b, { from: 165, to: 54, dur: 0.26, gain: 0.85 });
      steel(b, { f: 262 * b.rng.range(0.93, 1.08), dur: 0.42, gain: 0.55, wet: 0.24 }); edge(b, { f: 880, gain: 0.5, dur: 0.14, ratio: 1.41, wet: 0.2 });
    },
  },
  armor: { seconds: 0.9, variants: 3, level: 0.78, priority: 3, press: 1.4, room: 'hall', build(b) { steel(b, { f: 148 * b.rng.range(0.94, 1.07), dur: 0.62, gain: 1, wet: 0.26 }); sub(b, { from: 170, to: 58, dur: 0.24, gain: 0.75 }); b.noise({ dur: 0.05, gain: 0.6, bp: 1100, q: 1, attack: 0.0004, drive: 2.6 }); } },
  // the perfect defence: time stands still for a moment, and the blow is sent back as light
  parry: {
    seconds: 1.5, variants: 3, level: 0.74, priority: 2, room: 'hall', build(b) {
      edge(b, { f: 2900 * b.rng.range(0.94, 1.08), gain: 0.85, dur: 0.1, wet: 0.3 }); steel(b, { f: 523, dur: 0.85, gain: 0.5, wet: 0.4 });
      holo(b, [[1046.5, 0], [1567.98, 0.045]], { dur: 0.75, gain: 0.55, wet: 0.5 });
      sub(b, { from: 300, to: 66, dur: 0.24, gain: 0.7 }); air(b, { at: 0.03, dur: 0.4, gain: 0.3, low: 900, high: 5200, turn: 0.2, wet: 0.3 });
    },
  },
  // the blow into somebody else's attack
  counter: {
    seconds: 1.1, variants: 3, level: 0.8, priority: 2, press: 1.4, room: 'hall', build(b) {
      for (const [at, f] of [[0, 740], [0.05, 1108.73]] as const) b.tone({ type: 'sawtooth', at, f: sweep(f * 1.5, f, 0.02), dur: 0.2, gain: 0.45, lp: sweep(7800, 1500, 0.15), q: 5, drive: 2.6, pan: at ? 0.35 : -0.35, wet: 0.3 });
      edge(b, { f: 2100, gain: 0.7, dur: 0.12, wet: 0.25 }); blast(b, { dur: 0.42, gain: 0.45, bright: 5200, low: 52, wet: 0.2 }); arc(b, { at: 0.03, dur: 0.2, gain: 0.35 });
    },
  },
  tech: { seconds: 0.5, variants: 2, level: 0.56, priority: 3, build(b) { for (const [at, f] of [[0, 620], [0.055, 930]] as const) { b.noise({ at, dur: 0.035, gain: 0.7, bp: f * 2.2, q: 1.2, attack: 0.0004, drive: 1.6 }); b.tone({ at, f: sweep(f, f * 0.6, 0.03), dur: 0.09, gain: 0.6, fm: [1.41, 1.2, 0.03], pan: at ? 0.3 : -0.3, wet: 0.16 }); } } },
  grab: { seconds: 0.5, variants: 3, level: 0.6, priority: 2, build(b) { flesh(b, { size: 0.45, gain: 0.7 }); cloth(b, 0.02, 0.16, 0.75); b.tone({ type: 'sawtooth', at: 0.03, f: sweep(90, 150, 0.15), dur: 0.17, gain: 0.24, shape: 'swell', attack: 0.1, lp: 1400, q: 5 }); } },
  fall: {
    seconds: 0.85, variants: 4, level: 0.8, priority: 2, build(b) {
      for (const [at, g, s] of [[0, 1, 0.9], [0.075 * b.rng.range(0.85, 1.25), 0.55, 0.5], [0.17 * b.rng.range(0.9, 1.15), 0.28, 0.3]] as const) flesh(b, { at, size: s, gain: g });
      sub(b, { from: 125, to: 48, dur: 0.32, gain: 0.95, drive: 2.2 }); cloth(b, 0.05, 0.22, 0.28);
      b.noise({ colour: 'pink', at: 0.03, dur: 0.35, gain: 0.28, bp: 1500, q: 0.6, shape: 'swell', attack: 0.06 });
    },
  },
  // thrown to the ground: the plates of the street jump
  knockdown: {
    seconds: 1.5, variants: 3, level: 0.84, priority: 2, press: 2.4, room: 'hall', build(b) {
      flesh(b, { size: 1, gain: 0.95, wet: 0.16 }); sub(b, { from: 135, to: 33, dur: 0.75, gain: 1.25, drive: 3.2 });
      steel(b, { at: 0.018, f: 93 * b.rng.range(0.94, 1.07), dur: 0.8, gain: 0.5, wet: 0.3, bend: 1.3 });
      shards(b, { at: 0.06, dur: 0.5, count: 26, gain: 0.34, low: 600, high: 4800 }); flesh(b, { at: 0.15, size: 0.6, gain: 0.45 });
    },
  },
  whiffLight: { seconds: 0.26, variants: 5, level: 0.26, priority: 2, build(b) { const k = b.rng.range(0.88, 1.16); air(b, { dur: 0.14, gain: 1, low: 900 * k, high: 3600 * k, turn: 0.4, q: 1.6, wet: 0.03, from: 0.35 }); } },
  whiffHeavy: { seconds: 0.45, variants: 4, level: 0.4, priority: 2, build(b) { const k = b.rng.range(0.88, 1.14); air(b, { dur: 0.29, gain: 1, low: 340 * k, high: 1750 * k, turn: 0.5, q: 1.5, wet: 0.05 }); b.ensemble(2, 24, { type: 'sawtooth', f: [[0, 95 * k], [0.14, 165 * k], [0.29, 80 * k]], dur: 0.29, gain: 0.28, shape: 'swell', attack: 0.14, lp: [[0, 300], [0.14, 2300], [0.29, 300]], q: 6 }); } },
  whiffKick: { seconds: 0.4, variants: 4, level: 0.34, priority: 2, build(b) { const k = b.rng.range(0.88, 1.14); air(b, { dur: 0.24, gain: 1, low: 420 * k, high: 1250 * k, turn: 0.55, q: 1.3, wet: 0.04, from: 0.5 }); cloth(b, 0.05, 0.1, 0.24); } },
  jump: { seconds: 0.35, variants: 3, level: 0.36, priority: 2, build(b) { air(b, { dur: 0.2, gain: 0.8, low: 420, high: 1500 * b.rng.range(0.9, 1.15), turn: 0.65, q: 1.2, wet: 0.04 }); b.noise({ dur: 0.03, gain: 0.5, bp: 900, q: 1.2, attack: 0.001 }); b.tone({ f: sweep(120, 210, 0.13), dur: 0.15, gain: 0.35, shape: 'swell', attack: 0.06 }); } },
  land: { seconds: 0.4, variants: 4, level: 0.42, priority: 2, mono: true, build(b) { const k = b.rng.range(0.92, 1.1); sub(b, { from: 130 * k, to: 60, dur: 0.14, gain: 0.8 }); for (const at of [0, 0.022 * k]) b.noise({ at, dur: 0.035, gain: 0.6, bp: sweep(1050 * k, 520 * k, 0.025), q: 1.1, attack: 0.0006, drive: 1.5 }); b.noise({ colour: 'pink', at: 0.012, dur: 0.1, gain: 0.24, bp: 2600, q: 0.8 }); } },
  // whoever dodges leaves an after-image
  dodge: { seconds: 0.5, variants: 3, level: 0.42, priority: 2, build(b) { const k = b.rng.range(0.92, 1.12); air(b, { dur: 0.26, gain: 1, low: 620 * k, high: 4300 * k, turn: 0.3, q: 2, wet: 0.1 }); glitch(b, { at: 0.06, dur: 0.13, slices: 6, f: 1400 * k, gain: 0.2, wet: 0.2 }); } },
  /** The last blow: a hole in the sound, the impact, and then the power goes off in the whole street. */
  ko: {
    seconds: 3.6, variants: 2, level: 0.78, priority: 2, press: 1.8, room: 'space', build(b) {
      flesh(b, { size: 1, gain: 1, wet: 0.25 }); blast(b, { dur: 2.2, gain: 1.15, bright: 6800, low: 29, wet: 0.35 }); edge(b, { f: 1700, gain: 0.8, dur: 0.22, wet: 0.35 });
      steel(b, { f: 116, dur: 2.1, gain: 0.7, wet: 0.45, bend: 1.35 }); shards(b, { at: 0.03, dur: 0.8, count: 34, gain: 0.32, low: 800, high: 6500, wet: 0.4 });
      // the grid falls through the floor
      b.ensemble(3, 26, { type: 'sawtooth', at: 0.12, f: [[0, 262], [0.7, 98], [1.7, 32.7]], dur: 1.75, gain: 0.5, attack: 0.02, shape: 'hold', release: 0.5, lp: [[0, 3600], [1.6, 260]], q: 6, drive: 2.4, am: [13, 0.35], wet: 0.3 });
    },
  },
  combo: { seconds: 1.3, variants: 1, level: 0.5, priority: 3, room: 'hall', build(b) { holo(b, [[523.25, 0], [622.25, 0.05], [783.99, 0.1], [1046.5, 0.15], [1244.51, 0.2]], { dur: 0.5, gain: 0.5, wet: 0.35 }); wall(b, [130.81, 196, 261.63], { at: 0.2, dur: 0.6, gain: 0.35, bright: 5200 }); } },
  noEnergy: { seconds: 0.45, variants: 1, level: 0.4, priority: 3, mono: true, build(b) { b.tone({ type: 'sawtooth', f: [[0, 160], [0.07, 120], [0.26, 48]], dur: 0.28, gain: 0.7, shape: 'hold', attack: 0.003, release: 0.08, lp: sweep(1700, 300, 0.26), q: 7, drive: 2, am: [28, 0.8] }); b.noise({ dur: 0.02, gain: 0.4, bp: 2200, q: 1.5, attack: 0.0004 }); } },
};
