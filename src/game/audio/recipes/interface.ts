import { sweep } from '../synth';
import { air, arc, blast, charge, edge, glitch, holo, type Recipe, steel, sub, wall } from './layers';

export type InterfaceId = 'uiMove' | 'uiConfirm' | 'uiBack' | 'uiError' | 'uiStart' | 'uiToggle' | 'uiSlide' | 'uiPage' | 'uiOnline' | 'uiFight' | 'uiArena' | 'uiLock' | 'uiBoss' | 'uiLegend' | 'gong' | 'tick' | 'whoosh';

/** C minor, the key of the menus: whatever is touched there belongs to their music. */
const C2 = 65.41, G2 = 98, C3 = 130.81, EB3 = 155.56, G3 = 196, C4 = 261.63, C5 = 523.25, EB5 = 622.25, F5 = 698.46, G5 = 783.99, BB5 = 932.33, C6 = 1046.5, EB6 = 1244.51, G6 = 1567.98;

/** Everything that is touched. Short and dark below, light above, and nothing that wears off when it is heard a thousand times. */
export const INTERFACE: Record<InterfaceId, Recipe> = {
  // a tube that lights up under the finger
  uiMove: {
    seconds: 0.2, variants: 4, level: 0.26, priority: 0, build(b) {
      const f = [C5, EB5, F5, G5][b.rng.int(4)];
      b.tone({ f: sweep(f * 1.06, f, 0.012), dur: 0.09, gain: 0.5, attack: 0.002, fm: [3.53, 0.7, 0.02], wet: 0.08 });
      b.noise({ dur: 0.05, gain: 0.3, shape: 'swell', attack: 0.008, bp: f * 6, q: 2 });
      b.tone({ type: 'sawtooth', f: 100, dur: 0.07, gain: 0.16, attack: 0.004, hp: 700, lp: 3200, drive: 2 });
    },
  },
  uiConfirm: {
    seconds: 0.8, variants: 3, level: 0.46, priority: 0, build(b) {
      sub(b, { from: 150, to: 52, dur: 0.24, gain: 0.8, drive: 2.2 });
      b.noise({ dur: 0.03, gain: 0.55, bp: sweep(1500, 600, 0.02), q: 1.1, attack: 0.0004, drive: 1.8 });
      holo(b, [[G5, 0.018], [C6, 0.066]], { dur: 0.32, gain: 0.55 });
    },
  },
  uiBack: {
    seconds: 0.6, variants: 2, level: 0.4, priority: 0, build(b) {
      sub(b, { from: 96, to: 48, dur: 0.18, gain: 0.55 });
      holo(b, [[G5, 0], [C5, 0.055]], { dur: 0.22, gain: 0.55, air: 0.5 });
      b.noise({ at: 0.02, dur: 0.14, gain: 0.22, shape: 'swell', attack: 0.02, bp: sweep(3600, 900, 0.13), q: 2 });
    },
  },
  uiError: {
    seconds: 0.55, variants: 1, level: 0.42, priority: 0, build(b) {
      for (const [at, k] of [[0, 1], [0.13, 0.94]] as const) { b.ensemble(2, 24, { type: 'sawtooth', at, f: C2 * 1.5 * k, dur: 0.12, gain: 0.6, attack: 0.003, shape: 'hold', release: 0.02, lp: 1300, q: 7, drive: 2.4 }); b.tone({ at, f: C3 * 1.414 * k, dur: 0.11, gain: 0.25, shape: 'hold', attack: 0.003, release: 0.02, fm: [1.41, 2, 0.1] }); }
      glitch(b, { at: 0.24, dur: 0.1, slices: 5, f: 420, gain: 0.35 });
    },
  },
  // the city is switched on
  uiStart: {
    seconds: 3.2, variants: 1, level: 0.86, priority: 0, press: 1.2, room: 'space', build(b) {
      blast(b, { dur: 1.5, gain: 0.55, bright: 5200, low: 33 });
      wall(b, [C2, C3, G3, EB5 / 2, BB5 / 2], { dur: 2.1, gain: 0.95, bright: 7600 });
      arc(b, { at: 0.02, dur: 0.42, gain: 0.32, wet: 0.3 });
      holo(b, [[C5, 0.1], [G5, 0.2], [C6, 0.3], [EB6, 0.4]], { dur: 0.9, gain: 0.3, wet: 0.5 });
    },
  },
  uiToggle: {
    seconds: 0.3, variants: 2, level: 0.36, priority: 0, mono: true, build(b) {
      b.tone({ f: sweep(330, 190, 0.02), dur: 0.05, gain: 0.7, attack: 0.0006, drive: 1.6 }); b.noise({ dur: 0.012, gain: 0.5, bp: 2600, q: 1.4, attack: 0.0003 });
      b.tone({ at: 0.035, f: EB6, dur: 0.12, gain: 0.32, fm: [3.53, 0.6, 0.03], attack: 0.0015 });
    },
  },
  uiSlide: { seconds: 0.12, variants: 3, level: 0.2, priority: 0, mono: true, build(b) { const k = b.rng.range(0.96, 1.05); b.tone({ f: C6 * k, dur: 0.035, gain: 0.5, fm: [2.76, 0.8, 0.01], attack: 0.0008 }); b.noise({ dur: 0.01, gain: 0.5, bp: 3400 * k, q: 2, attack: 0.0004 }); } },
  // one surface makes room for the next
  uiPage: {
    seconds: 0.8, variants: 2, level: 0.28, priority: 1, build(b) {
      air(b, { dur: 0.46, gain: 0.8, low: 320, high: 2400, q: 1.9, wet: 0.14 });
      b.ensemble(2, 18, { type: 'sawtooth', f: sweep(G2, C3, 0.3), dur: 0.42, gain: 0.35, shape: 'swell', attack: 0.2, lp: [[0, 260], [0.2, 1500], [0.42, 300]], q: 6 });
      glitch(b, { at: 0.17, dur: 0.1, slices: 6, f: G5, gain: 0.18, wet: 0.25 });
    },
  },
  // a line is dialled, found and open
  uiOnline: {
    seconds: 1.7, variants: 1, level: 0.5, priority: 1, room: 'hall', build(b) {
      glitch(b, { dur: 0.42, slices: 16, f: F5, gain: 0.42, wet: 0.2 });
      charge(b, { dur: 0.46, from: C3, to: C4, gain: 0.4 });
      sub(b, { at: 0.46, from: 170, to: 49, dur: 0.6, gain: 0.8 });
      holo(b, [[C5, 0.47], [G5, 0.53], [C6, 0.59], [G6, 0.65]], { dur: 0.7, gain: 0.55, wet: 0.4 });
    },
  },
  // the way into the arena
  uiFight: {
    seconds: 1.8, variants: 1, level: 0.76, priority: 0, press: 1.6, room: 'hall', build(b) {
      blast(b, { dur: 0.95, gain: 0.8, bright: 6500, low: 38, wet: 0.2 });
      edge(b, { f: 1500, gain: 0.8, dur: 0.16 }); steel(b, { f: 233, dur: 1.1, gain: 0.55, wet: 0.3, bend: 1.12 });
      wall(b, [C2, G2, C3], { dur: 1.1, gain: 0.55, bright: 4200 });
    },
  },
  // the place opens up around whoever looks at it
  uiArena: {
    seconds: 1.5, variants: 3, level: 0.6, priority: 1, room: 'space', build(b) {
      sub(b, { from: 120, to: 46, dur: 0.5, gain: 0.7 });
      wall(b, [C3, [G3, EB3, F5 / 4][b.rng.int(3)], C4], { dur: 0.95, gain: 0.55, bright: 2600, wet: 0.45 });
      air(b, { dur: 0.6, gain: 0.4, low: 240, high: 1500, wet: 0.35 });
    },
  },
  // the figure stands: a lock closes and the light goes on
  uiLock: {
    seconds: 1.6, variants: 1, level: 0.7, priority: 1, press: 1.2, room: 'hall', build(b) {
      for (const at of [0, 0.085]) { b.noise({ at, dur: 0.03, gain: 0.7, bp: 1900, q: 1.2, attack: 0.0004, drive: 1.6 }); b.tone({ at, f: sweep(260, 120, 0.02), dur: 0.08, gain: 0.6, drive: 1.5 }); }
      sub(b, { at: 0.17, from: 190, to: 43, dur: 0.75, gain: 0.95, drive: 2.4 });
      wall(b, [C3, G3, C4, EB5 / 2], { at: 0.17, dur: 0.95, gain: 0.6, bright: 5600 });
      holo(b, [[C6, 0.19], [G6, 0.25]], { dur: 0.6, gain: 0.3, wet: 0.45 });
    },
  },
  // the grid fails for a moment, and then something large stands in the light
  uiBoss: {
    seconds: 3.6, variants: 1, level: 0.86, priority: 1, room: 'space', build(b) {
      b.tone({ f: sweep(C3, C2 * 0.75, 0.55), dur: 0.6, gain: 0.5, shape: 'hold', attack: 0.004, release: 0.05, drive: 2.6, am: [17, 0.7] });
      glitch(b, { at: 0.05, dur: 0.5, slices: 17, f: 370, gain: 0.45, wet: 0.2 }); arc(b, { at: 0.3, dur: 0.32, gain: 0.4, wet: 0.3 });
      blast(b, { at: 0.68, dur: 1.9, gain: 0.85, bright: 4600, low: 31, wet: 0.35 });
      // a tritone, and it does not resolve
      wall(b, [C2, C3, 185, C4], { at: 0.68, dur: 2.3, gain: 0.95, bright: 5200, wet: 0.35 });
      steel(b, { at: 0.68, f: 138, dur: 2.2, gain: 0.55, wet: 0.45, bend: 1.2 });
    },
  },
  // a mask that is older than the city: bells of glass over a chord that opens
  uiLegend: {
    seconds: 3.4, variants: 1, level: 0.75, priority: 1, room: 'space', build(b) {
      charge(b, { dur: 0.7, from: C3, to: C4, gain: 0.45, wet: 0.35 });
      sub(b, { at: 0.72, from: 160, to: 41, dur: 1.2, gain: 0.8 });
      wall(b, [C3, G3, C4, 293.66, G5 / 2], { at: 0.72, dur: 2, gain: 0.75, bright: 7000, attack: 0.02, wet: 0.45 });
      holo(b, [[C5, 0.74], [G5, 0.84], [C6, 0.94], [1174.66, 1.04], [G6, 1.14], [2093, 1.28]], { dur: 1.3, gain: 0.32, wet: 0.7, ratio: 2.76 });
    },
  },
  // the sitting is open: a gavel, and the floor answers
  gong: {
    seconds: 3.2, variants: 1, level: 0.82, priority: 1, press: 1.2, room: 'space', build(b) {
      for (const [at, g] of [[0, 0.55], [0.16, 0.75], [0.32, 1]] as const) { b.tone({ at, f: sweep(540, 350, 0.018), dur: 0.12, gain: 0.7 * g, attack: 0.0006, drive: 1.4, wet: 0.2 }); b.noise({ at, dur: 0.035, gain: 0.7 * g, bp: 1600, q: 1, attack: 0.0004, drive: 1.6, wet: 0.25 }); }
      blast(b, { at: 0.32, dur: 1.5, gain: 0.8, bright: 5200, low: 36, wet: 0.3 });
      wall(b, [C2, C3, G3, C4], { at: 0.32, dur: 1.6, gain: 0.8, bright: 6400 });
      arc(b, { at: 0.34, dur: 0.3, gain: 0.22, wet: 0.3 });
    },
  },
  tick: { seconds: 0.3, variants: 1, level: 0.6, priority: 1, mono: true, build(b) { b.tone({ f: sweep(240, 130, 0.02), dur: 0.09, gain: 0.7, attack: 0.0008, drive: 1.6 }); b.tone({ f: C6, dur: 0.14, gain: 0.45, fm: [3.53, 1.1, 0.03], attack: 0.001 }); b.noise({ dur: 0.012, gain: 0.55, bp: 4200, q: 1.2, attack: 0.0003 }); } },
  whoosh: {
    seconds: 0.95, variants: 3, level: 0.44, priority: 1, build(b) {
      air(b, { dur: 0.66, gain: 1, low: 210, high: 1500 * b.rng.range(0.85, 1.25), q: 1.5, wet: 0.12, from: b.rng.chance(0.5) ? 0.6 : -0.6 });
      b.ensemble(2, 20, { type: 'sawtooth', f: [[0, 70], [0.3, 118], [0.66, 62]], dur: 0.66, gain: 0.32, shape: 'swell', attack: 0.3, lp: [[0, 200], [0.3, 1700], [0.66, 200]], q: 5 });
    },
  },
};
