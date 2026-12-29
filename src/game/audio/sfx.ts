import { anybody, call } from './speech';
import { type Bench, render, type Room, sweep, type Vowel, VOWELS } from './synth';

export type SfxId =
  | 'hitLight' | 'hitHeavy' | 'hitEnergy' | 'hitFire' | 'hitWind' | 'hitShock' | 'hitMetal' | 'block' | 'armor' | 'whiffLight' | 'whiffHeavy'
  | 'jump' | 'land' | 'fall' | 'dodge' | 'grab' | 'tech' | 'parry' | 'special' | 'ultimate' | 'spawn' | 'expire' | 'teleport' | 'heal' | 'buff' | 'noEnergy'
  | 'ko' | 'cheer' | 'ooh' | 'uiMove' | 'uiConfirm' | 'uiBack' | 'uiError' | 'uiStart' | 'finisherStart' | 'finisherHit' | 'thunder' | 'cameraFlash'
  | 'gong' | 'tick' | 'whoosh' | 'combo' | 'stepStone' | 'stepWet' | 'stepHall';

interface Recipe {
  seconds: number;
  variants: number;
  /** peak level after normalisation */
  level: number;
  /** lower is rendered earlier: 0 interface, 2 fight, 3 and more occasional */
  priority: number;
  room?: Room;
  mono?: boolean;
  build(b: Bench): void;
}

/**
 * Anatomy of every blow: contact click, slap, body and a thump that drops in pitch. The slap and
 * the body carry the punch on phone speakers, which cannot reproduce the thump.
 */
function punch(b: Bench, o: { size: number; thump?: number; meat?: number; crack?: number; snap?: number; wet?: number }) {
  const r = b.rng, s = o.size, wet = o.wet ?? 0.16, f = r.range(0.92, 1.1), thump = o.thump ?? 1, meat = o.meat ?? 1, crack = o.crack ?? 1;
  b.noise({ dur: 0.014, gain: 0.7 * (o.snap ?? 1), hp: 2800, attack: 0.0003 });
  b.noise({ dur: 0.11 + 0.08 * s, gain: 1.15 * crack, bp: sweep((2700 - 800 * s) * f, (1300 - 400 * s) * f, 0.07), q: 0.9, attack: 0.0006, drive: 1.8, wet, pan: r.range(-0.15, 0.15) });
  b.noise({ dur: 0.17 + 0.18 * s, gain: 1.05 * meat, bp: sweep((680 - 180 * s) * f, (340 - 110 * s) * f, 0.12), q: 0.8, attack: 0.001, drive: 1.6, wet: wet * 0.7 });
  b.tone({ f: [[0, (240 - 40 * s) * f], [0.025 + 0.03 * s, (112 - 44 * s) * f], [0.16 + 0.2 * s, (80 - 34 * s) * f]], dur: 0.17 + 0.27 * s, gain: 0.85 * thump, drive: 1.3 + s * 0.7 });
  // a torn edge of current and a knock in the middle, which a phone can play as well
  b.tone({ type: 'sawtooth', f: sweep((620 - 220 * s) * f, (150 - 50 * s) * f, 0.05), dur: 0.09 + 0.08 * s, gain: 0.3 * crack, lp: sweep(3600, 700, 0.07), q: 4, drive: 2.6, wet: wet * 0.6 });
  b.tone({ type: 'triangle', f: sweep((410 - 120 * s) * f, (190 - 50 * s) * f, 0.035), dur: 0.1 + 0.05 * s, gain: 0.45 * meat, drive: 1.6 });
}

/** Signal of the machine under the city: a note and its fifth, struck like glass and gone at once. */
function signal(b: Bench, notes: readonly (readonly [f: number, at: number])[], o: { dur: number; gain: number; wet: number }) {
  for (const [i, [f, at]] of notes.entries()) {
    b.tone({ f, at, dur: o.dur, gain: o.gain, fm: [3, 1.1, 0.06], wet: o.wet, pan: i % 2 ? 0.2 : -0.2 });
    b.tone({ type: 'sawtooth', f: f / 2, at, dur: o.dur * 0.6, gain: o.gain * 0.45, attack: 0.003, lp: [[0, f * 4], [0.12, f]], q: 5, wet: o.wet });
  }
}

/** Exaggerated bone crunch: a handful of tiny breaks right after the contact. */
function crunch(b: Bench, count: number, gain: number, from = 0.014, to = 0.085) {
  const to0 = b.bus(-0.12, 0.2), to1 = b.bus(0.12, 0.2);
  for (let i = 0; i < count; i++) b.noise({ at: b.rng.range(from, to), dur: b.rng.range(0.012, 0.03), gain: gain * b.rng.range(0.4, 1), bp: b.rng.range(900, 3800), q: 2.4, attack: 0.0004, to: i % 2 ? to0 : to1 });
}

function crowd(b: Bench, o: { voices: number; dur: number; from: number; to: number; vowel: Vowel; into?: Vowel; gain: number; swell: number }) {
  const r = b.rng;
  for (let i = 0; i < o.voices; i++) {
    const { hz, who } = anybody(b), at = r.range(0, 0.22), dur = o.dur - at - r.range(0, 0.3);
    call(b, {
      f: [[0, hz * o.from], [dur * r.range(0.25, 0.5), hz * o.to], [dur, hz * o.to * r.range(0.76, 0.95)]], at, dur, gain: (o.gain * r.range(0.6, 1.2)) / Math.sqrt(o.voices), attack: dur * o.swell * 0.6,
      who, from: o.vowel, into: o.into, breath: 0.4, pan: r.range(-0.9, 0.9), wet: 0.3,
    });
  }
}

function applause(b: Bench, from: number, to: number, claps: number, gain: number) {
  const r = b.rng, seats = [-0.8, -0.35, 0.1, 0.45, 0.85].map((pan) => b.bus(pan, 0.22));
  for (let i = 0; i < claps; i++) {
    const t = r.next(), env = Math.sin(Math.min(1, t * 1.4 + 0.2) * Math.PI * 0.62);
    b.noise({ at: from + t * (to - from), dur: r.range(0.02, 0.045), gain: gain * env * r.range(0.4, 1), bp: r.range(850, 2300), q: 1.6, to: r.pick(seats) });
  }
}

/** A dress shoe on a hard floor: the heel comes down first, then the sole, with a little sand under it or water around it. */
function shoe(b: Bench, o: { grit?: number; splash?: number; wet: number }) {
  const r = b.rng, f = r.range(0.92, 1.08), sole = r.range(0.046, 0.066), { wet } = o;
  b.noise({ dur: 0.009, gain: 0.55, hp: 2400 * f, attack: 0.0003, wet });
  b.noise({ dur: 0.034, gain: 1, bp: sweep(1250 * f, 820 * f, 0.02), q: 2.2, attack: 0.0006, wet });
  b.tone({ type: 'triangle', f: sweep(305 * f, 165 * f, 0.022), dur: 0.055, gain: 0.8, wet: wet * 0.7 });
  b.noise({ colour: 'pink', at: sole, dur: 0.05, gain: 0.5, bp: sweep(1500 * f, 700 * f, 0.03), q: 0.9, attack: 0.002, wet });
  b.tone({ at: sole, f: sweep(150 * f, 82 * f, 0.03), dur: 0.06, gain: 0.4 });
  for (let i = 0; i < 5 && o.grit; i++) b.noise({ at: r.range(0.012, 0.11), dur: r.range(0.006, 0.014), gain: o.grit * r.range(0.4, 1), bp: r.range(2600, 5400), q: 2.6, attack: 0.0005 });
  if (!o.splash) return;
  b.noise({ at: 0.004, dur: 0.12, gain: o.splash, shape: 'swell', attack: 0.018, bp: sweep(2300, 4600, 0.1), q: 0.9 });
  for (let i = 0; i < 3; i++) { const drop = r.range(1500, 2900); b.tone({ at: r.range(0.05, 0.15), f: sweep(drop, drop * 1.5, 0.018), dur: 0.024, gain: o.splash * r.range(0.12, 0.3) }); }
}

const GONG = [1, 1.34, 1.87, 2.41, 2.96, 3.68, 4.52, 5.4];
const PLATE = [1, 1.51, 2.09, 2.63, 3.21, 4.27];

export const SFX: Record<SfxId, Recipe> = {
  // ------------------------------------------------ hits
  hitLight: { seconds: 0.5, variants: 4, level: 0.7, priority: 2, build: (b) => punch(b, { size: 0.15, thump: 0.75, wet: 0.1 }) },
  hitHeavy: {
    seconds: 1, variants: 4, level: 0.95, priority: 2, build(b) {
      punch(b, { size: 1, thump: 1.15, crack: 1.1 });
      crunch(b, 7, 0.75);
    },
  },
  hitEnergy: {
    seconds: 1, variants: 3, level: 0.88, priority: 2, room: 'hall', build(b) {
      const f = b.rng.range(0.92, 1.1);
      punch(b, { size: 0.6, thump: 0.8, meat: 0.6, crack: 0.6, wet: 0.08 });
      b.tone({ type: 'sawtooth', f: sweep(1900 * f, 170 * f, 0.2), dur: 0.34, gain: 0.55, lp: sweep(6000, 900, 0.22), q: 7, wet: 0.16 });
      b.tone({ f: sweep(880 * f, 290 * f, 0.22), dur: 0.5, gain: 0.4, fm: [2.41, 2.2, 0.25], wet: 0.2 });
      for (let i = 0; i < 5; i++) b.tone({ f: b.rng.range(1900, 4200), at: 0.02 + i * 0.028, dur: 0.2, gain: 0.09, wet: 0.4, pan: b.rng.range(-0.7, 0.7) });
    },
  },
  hitFire: {
    seconds: 1, variants: 3, level: 0.92, priority: 2, build(b) {
      punch(b, { size: 0.8, crack: 0.8 });
      b.noise({ colour: 'pink', at: 0.01, dur: 0.6, gain: 0.8, attack: 0.09, shape: 'swell', lp: [[0, 600], [0.1, 3600], [0.55, 420]], hp: 160, wet: 0.2 });
      for (let i = 0; i < 14; i++) b.noise({ at: b.rng.range(0.05, 0.55), dur: b.rng.range(0.006, 0.02), gain: b.rng.range(0.2, 0.6), bp: b.rng.range(1400, 5200), q: 2, pan: b.rng.range(-0.8, 0.8) });
    },
  },
  hitWind: {
    seconds: 0.9, variants: 3, level: 0.85, priority: 2, build(b) {
      punch(b, { size: 0.5, thump: 0.75, crack: 0.5 });
      for (const pan of [-0.7, 0.7]) b.noise({ colour: 'pink', at: pan > 0 ? 0.03 : 0, dur: 0.55, gain: 0.75, attack: 0.1, shape: 'swell', bp: [[0, 520], [0.13, b.rng.range(1900, 2600)], [0.52, 460]], q: 2.2, pan, wet: 0.2 });
    },
  },
  hitShock: {
    seconds: 0.9, variants: 3, level: 0.9, priority: 2, build(b) {
      punch(b, { size: 0.65, thump: 0.9, crack: 0.8 });
      b.tone({ type: 'sawtooth', f: sweep(118, 74, 0.35), dur: 0.5, gain: 0.95, hp: 700, lp: sweep(6500, 2200, 0.35), drive: 3, am: [b.rng.range(46, 64), 1], wet: 0.1 });
      b.noise({ dur: 0.42, gain: 0.35, hp: 3600, am: [b.rng.range(70, 95), 1] });
      for (let i = 0; i < 7; i++) b.noise({ at: b.rng.range(0.05, 0.42), dur: 0.012, gain: 0.55, hp: 2600, pan: b.rng.range(-0.8, 0.8), wet: 0.2 });
    },
  },
  hitMetal: {
    seconds: 1.3, variants: 3, level: 0.92, priority: 2, build(b) {
      punch(b, { size: 0.9, thump: 0.95, crack: 0.9 });
      b.metal({ f: b.rng.range(395, 470), ratios: PLATE, dur: 1, gain: 0.36, wet: 0.2 });
      b.metal({ f: b.rng.range(1750, 1950), ratios: [1, 1.42, 2.13], dur: 0.5, gain: 0.16, wet: 0.2 });
    },
  },
  block: {
    seconds: 0.5, variants: 4, level: 0.55, priority: 2, build(b) {
      const f = b.rng.range(0.9, 1.12);
      b.noise({ dur: 0.012, gain: 0.5, hp: 2200, attack: 0.0004 });
      b.noise({ dur: 0.12, gain: 1, bp: sweep(980 * f, 480 * f, 0.06), q: 0.8, drive: 1.8, wet: 0.14 });
      b.tone({ type: 'triangle', f: sweep(420 * f, 190 * f, 0.05), dur: 0.15, gain: 0.75, wet: 0.1 });
      b.tone({ type: 'square', f: sweep(880 * f, 660 * f, 0.05), dur: 0.12, gain: 0.16, lp: 2600, fm: [1.41, 1.5, 0.05], wet: 0.25 });
    },
  },
  armor: {
    seconds: 1.1, variants: 2, level: 0.78, priority: 3, build(b) {
      b.noise({ dur: 0.1, gain: 1, bp: 2100, q: 0.9, drive: 1.5, wet: 0.15 });
      b.tone({ f: sweep(180, 82, 0.07), dur: 0.26, gain: 0.6, drive: 1.6 });
      b.metal({ f: b.rng.range(620, 720), ratios: PLATE, dur: 0.8, gain: 0.42, wet: 0.25 });
    },
  },

  // ------------------------------------------------ movement
  whiffLight: { seconds: 0.2, variants: 4, level: 0.24, priority: 2, mono: true, build(b) { const f = b.rng.range(0.85, 1.2); b.noise({ dur: 0.15, gain: 1, shape: 'swell', attack: 0.06, bp: [[0, 700 * f], [0.06, 2300 * f], [0.15, 800 * f]], q: 1.6 }); } },
  whiffHeavy: { seconds: 0.36, variants: 4, level: 0.38, priority: 2, mono: true, build(b) { const f = b.rng.range(0.85, 1.18); b.noise({ dur: 0.28, gain: 1, shape: 'swell', attack: 0.13, bp: [[0, 300 * f], [0.13, 1250 * f], [0.28, 280 * f]], q: 1.6 }); b.noise({ dur: 0.2, gain: 0.25, shape: 'swell', attack: 0.12, hp: 2400 }); } },
  jump: { seconds: 0.25, variants: 2, level: 0.36, priority: 2, mono: true, build(b) { b.noise({ colour: 'pink', dur: 0.18, gain: 1, shape: 'swell', attack: 0.05, bp: sweep(480, 1500, 0.16), q: 1.2 }); b.noise({ dur: 0.11, gain: 0.5, shape: 'swell', attack: 0.03, bp: 3600, q: 0.9 }); b.tone({ f: sweep(120, 190, 0.09), dur: 0.12, gain: 0.4 }); } },
  land: {
    seconds: 0.4, variants: 3, level: 0.45, priority: 2, build(b) {
      b.tone({ f: sweep(b.rng.range(125, 145), 58, 0.06), dur: 0.17, gain: 0.7, drive: 1.4 });
      b.noise({ dur: 0.12, gain: 0.9, bp: sweep(620, 300, 0.08), q: 0.7, wet: 0.1 });
      b.noise({ at: 0.024, dur: 0.04, gain: 0.45, bp: 2100, q: 1.2, wet: 0.1 });
    },
  },
  fall: {
    seconds: 0.8, variants: 3, level: 0.75, priority: 2, build(b) {
      for (const [at, g] of [[0, 1], [b.rng.range(0.085, 0.12), 0.55]] as const) {
        b.tone({ at, f: sweep(130, 48, 0.08), dur: 0.3, gain: 0.8 * g, drive: 1.7 });
        b.noise({ at, dur: 0.2, gain: 1.05 * g, bp: sweep(560, 260, 0.1), q: 0.7, drive: 1.5, wet: 0.16 });
        b.noise({ at, dur: 0.06, gain: 0.5 * g, bp: 1700, q: 0.9, wet: 0.16 });
      }
      b.noise({ colour: 'pink', at: 0.06, dur: 0.3, gain: 0.25, bp: 1500, q: 0.9, shape: 'swell' });
    },
  },
  dodge: { seconds: 0.32, variants: 2, level: 0.42, priority: 2, build(b) { b.noise({ dur: 0.24, gain: 1, shape: 'swell', attack: 0.07, bp: [[0, 520], [0.08, 1700], [0.24, 460]], q: 1.4, pan: -0.4 }); b.noise({ at: 0.05, dur: 0.2, gain: 0.7, shape: 'swell', attack: 0.08, bp: sweep(1500, 560, 0.18), q: 1.4, pan: 0.5 }); b.noise({ at: 0.02, dur: 0.18, gain: 0.45, shape: 'swell', attack: 0.06, bp: [[0, 2600], [0.07, 5200], [0.18, 2800]], q: 1 }); } },
  grab: {
    seconds: 0.5, variants: 2, level: 0.58, priority: 2, build(b) {
      for (let i = 0; i < 4; i++) b.noise({ colour: 'pink', at: i * 0.036, dur: 0.06, gain: 0.8 - i * 0.12, bp: b.rng.range(900, 1900), q: 1.2, shape: 'swell' });
      b.noise({ at: 0.01, dur: 0.14, gain: 0.8, bp: sweep(520, 300, 0.08), q: 0.8, drive: 1.4, wet: 0.08 });
      b.tone({ at: 0.01, f: sweep(160, 76, 0.06), dur: 0.18, gain: 0.6, drive: 1.5 });
    },
  },
  tech: {
    seconds: 0.6, variants: 2, level: 0.58, priority: 3, build(b) {
      b.noise({ dur: 0.07, gain: 0.9, bp: 2400, q: 1, wet: 0.16 });
      b.tone({ f: sweep(320, 720, 0.09), type: 'triangle', dur: 0.28, gain: 0.55, wet: 0.16 });
      b.tone({ f: sweep(150, 78, 0.06), dur: 0.16, gain: 0.45 });
    },
  },
  parry: {
    seconds: 1.6, variants: 2, level: 0.72, priority: 2, room: 'hall', build(b) {
      b.noise({ dur: 0.05, gain: 0.8, hp: 3200, wet: 0.2 });
      b.metal({ f: 1174.66, ratios: [1, 1.498, 2.76, 4.1], dur: 1, gain: 0.42, wet: 0.35 });
      signal(b, [[587.33, 0], [880, 0.05]], { dur: 0.6, gain: 0.34, wet: 0.35 });
      b.tone({ f: sweep(230, 95, 0.08), dur: 0.24, gain: 0.45, drive: 1.5 });
      b.noise({ dur: 0.4, gain: 0.25, shape: 'swell', bp: sweep(5200, 1200, 0.35), q: 1.6, wet: 0.3 });
    },
  },

  // ------------------------------------------------ special moves
  special: {
    seconds: 1.1, variants: 2, level: 0.62, priority: 2, room: 'hall', build(b) {
      const f = b.rng.range(0.96, 1.05);
      for (const [r, g] of [[1, 0.42], [1.5, 0.32], [2, 0.26]] as const) b.tone({ type: 'sawtooth', f: sweep(73.42 * r * f, 220 * r * f, 0.32), dur: 0.42, shape: 'swell', attack: 0.3, gain: g, lp: sweep(500, 5200, 0.32), q: 9, drive: 1.8, wet: 0.2 });
      b.noise({ dur: 0.4, gain: 0.35, shape: 'swell', attack: 0.3, bp: sweep(600, 4200, 0.34), q: 1.3, am: [32, 0.6], wet: 0.2 });
      b.tone({ at: 0.3, f: sweep(170, 52, 0.12), dur: 0.42, gain: 0.55, drive: 2 });
    },
  },
  // a stab that stops everything, then a swell that carries through the preparation up to the blow
  ultimate: {
    seconds: 2.6, variants: 1, level: 0.86, priority: 2, room: 'space', build(b) {
      b.tone({ f: [[0, 150], [0.1, 62], [0.9, 38]], dur: 1, gain: 0.7, drive: 2.2 });
      b.metal({ f: 196, ratios: PLATE, dur: 1.5, gain: 0.2, wet: 0.35 });
      for (const f of [73.42, 110, 146.83]) b.ensemble(3, 11, { type: 'sawtooth', f, dur: 0.75, gain: 0.34, attack: 0.008, lp: [[0, 5200], [0.18, 1500], [0.7, 320]], q: 3, drive: 1.5, wet: 0.25 });
      for (const [f, to] of [[73.42, 146.83], [110, 220], [146.83, 293.66]] as const) b.ensemble(2, 13, { type: 'sawtooth', f: [[0, f], [0.35, f], [1.2, to]], at: 0.12, dur: 1.3, attack: 1.1, shape: 'swell', gain: 0.26, lp: sweep(260, 5200, 1.2), q: 4, wet: 0.25 });
      b.noise({ at: 0.1, dur: 1.25, gain: 0.5, shape: 'rise', bp: sweep(420, 6400, 1.2), q: 1.2, wet: 0.3 });
    },
  },
  spawn: {
    seconds: 0.7, variants: 3, level: 0.58, priority: 2, build(b) {
      const f = b.rng.range(0.9, 1.12);
      b.tone({ type: 'sawtooth', f: sweep(980 * f, 190 * f, 0.18), dur: 0.36, gain: 0.55, lp: sweep(6000, 900, 0.2), q: 6, wet: 0.14 });
      b.tone({ f: sweep(320 * f, 95, 0.14), dur: 0.26, gain: 0.4, drive: 1.5 });
      b.noise({ dur: 0.28, gain: 0.55, bp: sweep(3200, 800, 0.2), q: 1.2, wet: 0.14 });
    },
  },
  expire: { seconds: 0.4, variants: 2, level: 0.28, priority: 3, build(b) { b.noise({ dur: 0.3, gain: 0.5, bp: sweep(1500, 5200, 0.24), q: 1.1 }); b.tone({ f: sweep(620, 190, 0.09), dur: 0.18, gain: 0.5, wet: 0.14 }); } },
  teleport: {
    seconds: 1.1, variants: 2, level: 0.58, priority: 2, room: 'hall', build(b) {
      b.noise({ dur: 0.22, gain: 0.8, shape: 'rise', bp: sweep(4200, 800, 0.2), q: 2, pan: -0.5, wet: 0.16 });
      b.noise({ at: 0.22, dur: 0.32, gain: 0.8, bp: sweep(900, 4200, 0.22), q: 2, pan: 0.5, wet: 0.2 });
      b.tone({ f: sweep(1760, 440, 0.2), dur: 0.22, gain: 0.25, shape: 'swell', wet: 0.3 });
      b.tone({ at: 0.21, f: sweep(330, 990, 0.12), dur: 0.42, gain: 0.32, wet: 0.35 });
    },
  },
  heal: {
    seconds: 1.8, variants: 1, level: 0.42, priority: 3, room: 'hall', build(b) {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { b.tone({ f, at: i * 0.07, dur: 0.9, gain: 0.3, wet: 0.4, pan: i * 0.3 - 0.6 }); b.tone({ f: f * 2.01, at: i * 0.07, dur: 0.4, gain: 0.12, wet: 0.4 }); });
      for (const f of [261.63, 329.63, 392]) b.tone({ type: 'triangle', f, dur: 0.95, gain: 0.14, shape: 'swell', attack: 0.3, wet: 0.2 });
    },
  },
  buff: {
    seconds: 1.4, variants: 1, level: 0.68, priority: 3, room: 'hall', build(b) {
      b.tone({ f: sweep(98, 55, 0.3), dur: 0.8, gain: 0.45, drive: 1.6 });
      for (const [f, at] of [[146.83, 0], [220, 0.08], [293.66, 0.16], [440, 0.24]] as const) b.ensemble(3, 12, { type: 'sawtooth', f, at, dur: 1 - at, gain: 0.42, attack: 0.01, lp: [[0, 900], [0.12, 5200], [0.7, 900]], q: 7, drive: 1.4, wet: 0.2 });
      b.noise({ dur: 0.5, gain: 0.25, shape: 'swell', attack: 0.3, bp: sweep(900, 5200, 0.4), q: 1.3, wet: 0.2 });
    },
  },
  noEnergy: { seconds: 0.35, variants: 1, level: 0.34, priority: 3, mono: true, build(b) { for (const at of [0, 0.11]) b.tone({ type: 'square', f: sweep(156, 132, 0.07), at, dur: 0.085, gain: 0.7, attack: 0.004, lp: 1100, shape: 'hold', release: 0.02 }); } },
  combo: { seconds: 1.2, variants: 1, level: 0.48, priority: 3, room: 'hall', build(b) { signal(b, [[587.33, 0], [698.46, 0.06], [880, 0.12], [1174.66, 0.18]], { dur: 0.45, gain: 0.34, wet: 0.25 }); b.noise({ dur: 0.32, gain: 0.2, shape: 'swell', attack: 0.16, bp: sweep(2400, 7200, 0.28), q: 1.8, wet: 0.2 }); } },

  // ------------------------------------------------ dramatic moments
  ko: {
    seconds: 3, variants: 1, level: 0.97, priority: 2, room: 'space', build(b) {
      punch(b, { size: 1, crack: 1.3, wet: 0.35 });
      crunch(b, 9, 0.8);
      b.tone({ f: [[0, 105], [0.18, 50], [1.4, 32]], dur: 1.7, gain: 0.7, drive: 2 });
      b.noise({ dur: 1, gain: 0.55, lp: sweep(3000, 200, 0.7), hp: 120, wet: 0.25 });
      b.metal({ f: 118, ratios: GONG, dur: 2.1, gain: 0.16, wet: 0.25 });
      for (const f of [73.42, 110, 146.83]) b.ensemble(3, 12, { type: 'sawtooth', f, dur: 1.7, gain: 0.34, attack: 0.012, lp: [[0, 3800], [0.4, 1300], [1.5, 300]], wet: 0.25 });
    },
  },
  finisherStart: {
    seconds: 3.4, variants: 1, level: 0.95, priority: 3, room: 'space', build(b) {
      for (const f of [36.71, 55, 73.42, 110]) b.ensemble(3, 14, { type: 'sawtooth', f: [[0, f * 1.03], [0.25, f], [2, f * 0.97]], dur: 2.5, gain: 0.4, attack: 0.05, lp: [[0, 300], [0.3, 3200], [1.1, 1100], [2.3, 220]], q: 4, drive: 1.6, wet: 0.2 });
      b.noise({ dur: 1.1, gain: 0.4, shape: 'rise', bp: sweep(500, 5200, 1.1), q: 1.2, wet: 0.25 });
      punch(b, { size: 1, thump: 0.8, crack: 0.9, wet: 0.3 });
      for (const at of [0.75, 0.95, 1.12]) { b.tone({ at, f: sweep(110, 50, 0.08), dur: 0.4, gain: 0.55, drive: 1.6 }); b.noise({ at, dur: 0.2, gain: 0.6, bp: sweep(520, 280, 0.1), q: 0.8, wet: 0.25 }); }
    },
  },
  finisherHit: {
    seconds: 3.6, variants: 1, level: 0.98, priority: 3, room: 'space', build(b) {
      punch(b, { size: 1, crack: 1.4, snap: 1.4, wet: 0.35 });
      crunch(b, 14, 0.9, 0.01, 0.16);
      b.noise({ dur: 1.3, gain: 0.95, lp: sweep(8000, 260, 0.9), hp: 90, drive: 2, wet: 0.25 });
      b.tone({ f: [[0, 140], [0.12, 56], [1.8, 28]], dur: 2.1, gain: 0.8, drive: 2.4 });
      b.noise({ colour: 'brown', at: 0.05, dur: 2.2, gain: 0.5, lp: sweep(900, 110, 1.8), am: [9, 0.5], wet: 0.2 });
      for (let i = 0; i < 14; i++) b.noise({ at: b.rng.range(0.2, 1.4), dur: b.rng.range(0.02, 0.08), gain: b.rng.range(0.1, 0.4), bp: b.rng.range(700, 3400), q: 1.8, pan: b.rng.range(-0.9, 0.9), wet: 0.3 });
      b.metal({ f: 98, ratios: GONG, dur: 2.6, gain: 0.13, wet: 0.3 });
    },
  },
  // the bell with which a sitting is opened, a gavel, and the bass drops in
  gong: {
    seconds: 3.4, variants: 1, level: 0.84, priority: 1, room: 'space', build(b) {
      for (const at of [0, 0.13]) b.metal({ f: 880, ratios: [1, 2.02, 2.74, 3.76, 5.1], at, dur: 1.9, gain: 0.3, wet: 0.3 });
      b.tone({ at: 0.3, f: sweep(620, 440, 0.02), dur: 0.14, gain: 0.7, wet: 0.2 });
      b.noise({ at: 0.3, dur: 0.06, gain: 0.8, bp: 1900, q: 0.9, drive: 1.6, wet: 0.25 });
      b.tone({ at: 0.3, f: [[0, 190], [0.09, 60], [1.1, 34]], dur: 1.4, gain: 0.85, drive: 2.2 });
      for (const f of [73.42, 110, 146.83]) b.ensemble(3, 13, { type: 'sawtooth', f, at: 0.3, dur: 1.2, gain: 0.26, attack: 0.006, lp: [[0, 5200], [0.25, 1300], [1.1, 260]], q: 5, drive: 1.6, wet: 0.25 });
    },
  },
  thunder: {
    seconds: 5, variants: 2, level: 0.85, priority: 5, room: 'space', build(b) {
      const r = b.rng;
      for (let i = 0; i < 6; i++) b.noise({ at: r.range(0, 0.22), dur: r.range(0.08, 0.3), gain: r.range(0.35, 0.9), bp: r.range(500, 2600), q: 0.7, drive: 2, pan: r.range(-0.6, 0.6), wet: 0.25 });
      for (let i = 0; i < 11; i++) { const at = 0.05 + (i / 11) * 2.6 + r.range(0, 0.2); b.noise({ colour: 'brown', at, dur: r.range(0.7, 1.4), attack: r.range(0.04, 0.2), gain: r.range(0.35, 0.8) * (1 - i / 14), lp: r.range(180, 620), pan: r.range(-0.7, 0.7), wet: 0.16 }); }
      b.tone({ f: [[0, 62], [2.4, 31]], dur: 2.6, gain: 0.25, attack: 0.1, am: [7, 0.6] });
    },
  },

  // ------------------------------------------------ audience and scenery
  cheer: {
    seconds: 3, variants: 2, level: 0.58, priority: 4, room: 'hall', build(b) {
      crowd(b, { voices: 14, dur: 2.3, from: 1, to: 1.45, vowel: VOWELS.e, into: VOWELS.a, gain: 1.2, swell: 0.22 });
      b.noise({ colour: 'pink', dur: 2.3, gain: 0.3, shape: 'swell', attack: 0.5, bp: 1500, q: 0.6, wet: 0.2 });
      applause(b, 0.15, 2.4, 100, 0.8);
      for (let i = 0; i < 3; i++) b.tone({ f: [[0, 1900], [0.12, b.rng.range(2500, 2900)], [0.32, 2100]], at: b.rng.range(0.3, 1.5), dur: 0.34, gain: 0.07, shape: 'swell', pan: b.rng.range(-0.8, 0.8), wet: 0.4 });
    },
  },
  ooh: { seconds: 2, variants: 2, level: 0.52, priority: 4, room: 'hall', build(b) { crowd(b, { voices: 14, dur: 1.3, from: 1.15, to: 0.82, vowel: VOWELS.o, into: VOWELS.u, gain: 1.4, swell: 0.28 }); b.noise({ colour: 'pink', dur: 1.1, gain: 0.14, shape: 'swell', bp: 800, q: 0.7, wet: 0.2 }); } },
  cameraFlash: {
    seconds: 0.5, variants: 4, level: 0.36, priority: 4, build(b) {
      const f = b.rng.range(0.85, 1.15), pan = b.rng.range(-0.5, 0.5);
      b.noise({ dur: 0.03, gain: 0.8, bp: 3100 * f, q: 1.6, pan, wet: 0.08 });
      b.noise({ at: 0.045, dur: 0.045, gain: 0.7, bp: 1900 * f, q: 1.5, pan, wet: 0.08 });
      b.noise({ at: 0.09, dur: 0.02, gain: 0.35, bp: 3900 * f, q: 2, pan });
      b.tone({ at: 0.05, f: sweep(5200 * f, 8800 * f, 0.26), dur: 0.3, gain: 0.03, shape: 'swell', pan });
    },
  },
  whoosh: { seconds: 0.9, variants: 2, level: 0.42, priority: 1, build(b) { b.noise({ colour: 'pink', dur: 0.62, gain: 1, shape: 'swell', attack: 0.3, bp: [[0, 260], [0.3, 1900], [0.62, 300]], q: 1.5, pan: -0.5, wet: 0.14 }); b.noise({ at: 0.06, dur: 0.6, gain: 0.8, shape: 'swell', attack: 0.3, bp: [[0, 340], [0.3, 2600], [0.6, 420]], q: 1.7, pan: 0.5, wet: 0.14 }); b.noise({ colour: 'brown', dur: 0.6, gain: 0.3, shape: 'swell', attack: 0.3, lp: 260 }); } },

  // ------------------------------------------------ interface
  uiMove: { seconds: 0.15, variants: 2, level: 0.3, priority: 0, mono: true, build(b) { const f = b.rng.pick([1174.66, 1318.51]); b.tone({ f, dur: 0.07, gain: 0.55, fm: [2, 0.8, 0.03] }); b.noise({ dur: 0.014, gain: 0.6, bp: 5200, q: 1.1 }); b.tone({ type: 'triangle', f: f / 4, dur: 0.05, gain: 0.4 }); } },
  // a stamp comes down on paper, and the machine confirms it
  uiConfirm: {
    seconds: 0.8, variants: 1, level: 0.48, priority: 0, build(b) {
      b.noise({ dur: 0.07, gain: 0.8, bp: sweep(1500, 700, 0.05), q: 0.9, drive: 1.5 });
      b.tone({ f: sweep(190, 66, 0.06), dur: 0.22, gain: 0.75, drive: 1.8 });
      signal(b, [[587.33, 0.03], [880, 0.09]], { dur: 0.35, gain: 0.36, wet: 0.2 });
    },
  },
  uiBack: { seconds: 0.55, variants: 1, level: 0.36, priority: 0, build(b) { b.noise({ dur: 0.03, gain: 0.45, bp: 1900, q: 1.2 }); signal(b, [[587.33, 0], [440, 0.06]], { dur: 0.22, gain: 0.45, wet: 0.16 }); } },
  uiError: { seconds: 0.5, variants: 1, level: 0.34, priority: 0, mono: true, build(b) { for (const at of [0, 0.14]) { b.tone({ type: 'sawtooth', f: 110, at, dur: 0.11, gain: 0.5, attack: 0.004, lp: 1500, q: 6, drive: 1.8, shape: 'hold', release: 0.025 }); b.tone({ type: 'square', f: 155.56, at, dur: 0.11, gain: 0.25, attack: 0.004, lp: 1100, shape: 'hold', release: 0.025 }); } } },
  uiStart: {
    seconds: 3, variants: 1, level: 0.88, priority: 0, room: 'space', build(b) {
      punch(b, { size: 1, thump: 0.9, crack: 0.9, wet: 0.25 });
      b.tone({ f: [[0, 120], [0.15, 46], [1.4, 32]], dur: 1.5, gain: 0.6, drive: 2.2 });
      for (const f of [73.42, 146.83, 220, 293.66, 349.23]) b.ensemble(3, 14, { type: 'sawtooth', f, dur: 1.9, gain: 0.32, attack: 0.008, lp: [[0, 1200], [0.08, 6500], [0.5, 2200], [1.6, 420]], q: 6, drive: 1.4, wet: 0.25 });
      signal(b, [[587.33, 0.12], [880, 0.24], [1174.66, 0.36]], { dur: 0.9, gain: 0.14, wet: 0.4 });
    },
  },
  tick: { seconds: 0.25, variants: 1, level: 0.6, priority: 1, mono: true, build(b) { b.tone({ f: 1174.66, dur: 0.12, gain: 0.7, fm: [2, 1.4, 0.04] }); b.tone({ type: 'square', f: 293.66, dur: 0.07, gain: 0.3, lp: 1800 }); b.noise({ dur: 0.018, gain: 0.7, hp: 3200 }); } },

  // ------------------------------------------------ steps
  stepStone: { seconds: 0.24, variants: 5, level: 0.2, priority: 2, mono: true, build(b) { shoe(b, { grit: 0.3, wet: 0.05 }); } },
  stepWet: { seconds: 0.3, variants: 5, level: 0.2, priority: 2, mono: true, build(b) { shoe(b, { grit: 0.12, splash: 0.34, wet: 0.05 }); } },
  stepHall: { seconds: 0.6, variants: 5, level: 0.19, priority: 2, mono: true, room: 'room', build(b) { shoe(b, { wet: 0.3 }); } },
};

export const SFX_IDS = Object.keys(SFX) as SfxId[];

export function renderSfx(id: SfxId, variant: number): Promise<AudioBuffer> {
  const r = SFX[id];
  return render(r.seconds, (b) => r.build(b), { channels: r.mono ? 1 : 2, room: r.room, peak: r.level, seed: SFX_IDS.indexOf(id) * 101 + variant * 13 + 7 });
}
