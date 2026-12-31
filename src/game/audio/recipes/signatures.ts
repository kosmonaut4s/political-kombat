import { type Bench, render, sweep } from '../synth';
import { air, arc, blast, charge, edge, glitch, holo, shards, steel, sub, wall } from './layers';
import { seedOf } from '../sfx';

/** The third slot of a technique lies in the hands of whoever wrote the figure: a stance, a fall from above, a disappearance. */
export const PARTS = ['cast0', 'cast1', 'cast2', 'hit', 'ult'] as const;
export type Part = (typeof PARTS)[number];
type Draw = (b: Bench) => void;
/** `pick`: heard when the figure is chosen. */
type Signature = Record<Part | 'pick', Draw>;

const strike = (b: Bench, at: number, from: number, to: number, gain: number, dur = 0.3) => { sub(b, { at, from, to, dur, gain, drive: 2.6 }); b.noise({ at, dur: 0.04, gain: gain * 0.5, bp: from * 6, q: 1, attack: 0.0005, drive: 2 }); };
const notes = (b: Bench, list: readonly number[], step: number, o: { at?: number; dur: number; gain: number; type?: OscillatorType; fm?: readonly [number, number, number]; lp?: number; wet?: number }) => { for (const [i, f] of list.entries()) b.tone({ type: o.type, at: (o.at ?? 0) + i * step, f, dur: o.dur, gain: o.gain, fm: o.fm, lp: o.lp, attack: 0.002, wet: o.wet ?? 0.2 }); };
/** A spring that has been sat on. */
const spring = (b: Bench, at: number, f: number, gain: number, up = 1.9) => b.tone({ at, f: [[0, f], [0.06, f * up], [0.38, f * 1.15]], dur: 0.42, gain, vib: [27, 90, 0.01], fm: [2.01, 1.6, 0.3], wet: 0.14 });
const coin = (b: Bench, at: number, f: number, gain: number) => { for (const q of [1, 1.51, 2.63]) b.tone({ at, f: f * q, dur: 0.22 / q ** 0.4, gain: (gain * 0.5) / q, attack: 0.0006, wet: 0.24 }); };
const beep = (b: Bench, at: number, f: number, gain: number, dur = 0.09) => b.tone({ at, f, dur, gain, shape: 'hold', attack: 0.003, release: 0.02, fm: [2, 0.25, 1], wet: 0.12 });
/** A motor that is made to hurry. */
const motor = (b: Bench, at: number, dur: number, from: number, to: number, gain: number) => b.ensemble(2, 20, { type: 'sawtooth', at, f: sweep(from, to, dur), dur, gain, shape: 'swell', attack: dur * 0.7, lp: sweep(from * 8, to * 11, dur), q: 5, drive: 2.6, am: [from / 4, 0.4] });
const paper = (b: Bench, at: number, dur: number, gain: number) => { for (let t = at; t < at + dur; t += b.rng.range(0.008, 0.03)) b.noise({ at: t, dur: b.rng.range(0.008, 0.03), gain: gain * b.rng.range(0.3, 1), bp: b.rng.range(2200, 6500), q: 1.3, attack: 0.002 }); };

/**
 * Everybody has a material, a melody of their own and a way of moving. None of it is a voice, an imitation of a person or a weapon: it is about what the
 * figure stands for in the game, down to its props.
 */
export const SIGNATURES: Record<string, Signature> = {
  // glass, four notes in the shape of a rhombus, and never in a hurry
  merkel: {
    pick: (b) => { holo(b, [[392, 0], [587.33, 0.1], [783.99, 0.2], [587.33, 0.3]], { dur: 0.55, gain: 0.6 }); sub(b, { from: 120, to: 49, dur: 0.6, gain: 0.7 }); },
    cast0: (b) => { holo(b, [[587.33, 0], [783.99, 0.045], [1174.66, 0.09], [783.99, 0.135]], { dur: 0.3, gain: 0.7 }); strike(b, 0.16, 240, 62, 0.8); air(b, { at: 0.16, dur: 0.4, gain: 0.5, low: 700, high: 2800, turn: 0.2 }); },
    cast1: (b) => { for (const at of [0, 0.09, 0.18]) strike(b, at, 170, 74, 0.6, 0.14); wall(b, [98, 146.83, 196, 293.66], { at: 0.2, dur: 0.5, gain: 0.7, bright: 3800 }); },
    cast2: (b) => { for (const f of [98, 147, 196.4]) b.tone({ f, dur: 0.95, gain: 0.45, shape: 'swell', attack: 0.3, fm: [1, 0.8, 0.9], wet: 0.3 }); holo(b, [[1174.66, 0.12]], { dur: 0.6, gain: 0.35 }); },
    hit: (b) => { holo(b, [[1174.66, 0], [1567.98, 0.02]], { dur: 0.34, gain: 0.7 }); shards(b, { dur: 0.2, count: 9, gain: 0.5, low: 2200, high: 6000, ring: 0.09 }); },
    ult: (b) => { wall(b, [98, 146.83, 196, 246.94, 392], { dur: 1.7, gain: 0.8, bright: 3000, swell: true }); holo(b, [[587.33, 0.5], [783.99, 0.62], [1174.66, 0.74], [783.99, 0.86], [1567.98, 1]], { dur: 0.7, gain: 0.45, wet: 0.5 }); },
  },
  // felt and a tape that is stopped; then the bang, and the second one
  scholz: {
    pick: (b) => { b.ensemble(2, 10, { type: 'triangle', f: 349.23, dur: 0.5, gain: 0.9, attack: 0.06, lp: 1400 }); strike(b, 0.34, 130, 41, 0.9, 0.5); strike(b, 0.56, 130, 41, 1, 0.6); },
    cast0: (b) => { b.ensemble(2, 12, { type: 'triangle', f: [[0, 349], [0.32, 60]], dur: 0.36, gain: 0.8, shape: 'hold', attack: 0.005, release: 0.05, lp: sweep(2600, 200, 0.34) }); b.noise({ dur: 0.34, gain: 0.35, bp: sweep(2600, 200, 0.3), q: 1.4 }); },
    cast1: (b) => { b.tone({ type: 'triangle', f: 87.3, dur: 0.8, gain: 0.5, shape: 'swell', attack: 0.3, lp: 420 }); b.tone({ type: 'triangle', f: 349.2, dur: 0.8, gain: 0.5, shape: 'swell', attack: 0.4, vib: [4, 12] }); paper(b, 0.1, 0.12, 0.2); },
    cast2: (b) => { strike(b, 0, 150, 46, 0.9, 0.3); strike(b, 0.17, 165, 39, 1.1, 0.5); steel(b, { at: 0.17, f: 165, dur: 0.35, gain: 0.3 }); },
    hit: (b) => { strike(b, 0, 160, 48, 0.9, 0.2); strike(b, 0.1, 180, 44, 1, 0.34); b.noise({ at: 0.1, dur: 0.12, gain: 0.5, bp: 640, q: 0.9, drive: 2.4 }); },
    ult: (b) => { b.tone({ type: 'triangle', f: sweep(349, 87, 0.5), dur: 0.55, gain: 0.5, lp: 900 }); for (const [at, g] of [[0.6, 0.8], [0.86, 1], [1.12, 1.3]] as const) { strike(b, at, 170, 34, g, 0.7); blast(b, { at, dur: 0.5, gain: g * 0.4, bright: 2600, low: 38 }); } },
  },
  // a turbine, and beer mats on a table
  merz: {
    pick: (b) => { motor(b, 0, 0.62, 82, 247, 0.6); wall(b, [82.41, 123.47, 246.94], { at: 0.55, dur: 0.5, gain: 0.8 }); },
    cast0: (b) => { for (let i = 0; i < 4; i++) b.tone({ type: 'sawtooth', at: i * 0.05, f: sweep(330 + i * 82, 165, 0.12), dur: 0.16, gain: 0.45, lp: 2600, q: 6, drive: 2.4 }); b.tone({ at: 0.16, f: sweep(1480, 370, 0.32), dur: 0.36, gain: 0.4, fm: [1, 2.6, 0.3] }); },
    cast1: (b) => { motor(b, 0, 0.3, 247, 990, 0.55); b.noise({ at: 0.05, dur: 0.3, gain: 0.5, shape: 'rise', bp: sweep(900, 5200, 0.28), q: 3 }); },
    cast2: (b) => { motor(b, 0, 0.32, 82, 185, 0.5); strike(b, 0.33, 190, 38, 1.2, 0.5); steel(b, { at: 0.33, f: 123, dur: 0.5, gain: 0.6 }); },
    hit: (b) => { b.noise({ dur: 0.05, gain: 0.9, bp: 980, q: 1.4, attack: 0.0004, drive: 3 }); steel(b, { f: 330, dur: 0.3, gain: 0.5 }); b.tone({ type: 'sawtooth', f: sweep(494, 82, 0.1), dur: 0.2, gain: 0.5, lp: 1900, q: 5, drive: 2.6 }); },
    ult: (b) => { motor(b, 0, 1.15, 55, 440, 0.7); blast(b, { at: 1.15, dur: 0.8, gain: 0.8, bright: 6000, low: 41 }); wall(b, [82.41, 123.47, 164.81, 246.94], { at: 1.15, dur: 0.9, gain: 0.7 }); },
  },
  // rotor blades and a compressor that starts
  habeck: {
    pick: (b) => { for (let i = 0; i < 4; i++) air(b, { at: i * 0.17, dur: 0.26, gain: 0.7 + i * 0.1, low: 260, high: 900 + i * 260, turn: 0.4 }); notes(b, [293.66, 349.23, 440, 523.25], 0.16, { dur: 0.42, gain: 0.35, fm: [1, 0.6, 0.3] }); },
    cast0: (b) => { b.noise({ dur: 0.62, gain: 1, shape: 'swell', attack: 0.18, bp: sweep(480, 1900, 0.5), q: 2.6, am: [14, 0.9] }); b.tone({ f: sweep(220, 440, 0.5), dur: 0.55, gain: 0.35, shape: 'swell', attack: 0.3, am: [14, 0.6] }); },
    cast1: (b) => { air(b, { dur: 0.55, gain: 1.1, low: 320, high: 3400, turn: 0.8, q: 2 }); notes(b, [349.23, 523.25, 698.46], 0.09, { dur: 0.3, gain: 0.3, fm: [1, 0.7, 0.2] }); },
    cast2: (b) => { b.tone({ type: 'sawtooth', f: 50, dur: 0.4, gain: 0.45, shape: 'rise', lp: 900, drive: 2, am: [25, 0.6] }); blast(b, { at: 0.32, dur: 0.5, gain: 0.85, bright: 3400, low: 52 }); b.noise({ colour: 'pink', at: 0.32, dur: 0.45, gain: 0.7, bp: 900, q: 0.8, am: [19, 0.7] }); },
    hit: (b) => { b.noise({ dur: 0.36, gain: 1, bp: sweep(2600, 520, 0.3), q: 2, am: [23, 0.8], attack: 0.002 }); b.tone({ f: sweep(698, 349, 0.1), dur: 0.24, gain: 0.5, fm: [1, 1.2, 0.1] }); },
    ult: (b) => { for (let i = 0, t = 0; i < 11; i++) { const p = 0.24 - i * 0.015; air(b, { at: t, dur: p * 1.5, gain: 0.5 + i * 0.05, low: 240, high: 800 + i * 230, turn: 0.4 }); t += p; } wall(b, [73.42, 146.83, 220, 349.23], { at: 1.5, dur: 0.9, gain: 0.8 }); strike(b, 1.5, 180, 36, 1, 0.7); },
  },
  // a mug, and a brass band that has been plugged into the wall
  soeder: {
    pick: (b) => { for (const [i, f] of [87.31, 130.81, 87.31, 174.61].entries()) b.ensemble(2, 10, { type: 'sawtooth', at: i * 0.15, f, dur: 0.13, gain: 0.65, lp: sweep(1800, 500, 0.12), q: 3, drive: 2 }); coin(b, 0.6, 1760, 0.7); strike(b, 0.6, 140, 52, 0.7); },
    cast0: (b) => { for (let i = 0; i < 6; i++) { const f = 320 + i * 60; b.tone({ at: i * 0.075, f: sweep(f, f * 1.7, 0.05), dur: 0.065, gain: 0.6, attack: 0.004 }); } coin(b, 0.5, 1568, 0.8); b.noise({ at: 0.5, dur: 0.4, gain: 0.25, bp: 5200, q: 0.8 }); },
    cast1: (b) => { for (const at of [0, 0.12, 0.24, 0.36]) air(b, { at, dur: 0.15, gain: 0.9, low: 420, high: 1700 - at * 1500, turn: 0.5 }); b.ensemble(2, 12, { type: 'sawtooth', f: [[0, 174], [0.24, 262], [0.48, 174]], dur: 0.5, gain: 0.3, lp: 1500 }); },
    cast2: (b) => { for (const [i, f] of [87.31, 174.61, 130.81, 174.61].entries()) b.ensemble(3, 10, { type: 'sawtooth', at: i * 0.12, f, dur: 0.14, gain: 0.7, lp: 1700, q: 3, drive: 2.2 }); steel(b, { at: 0.48, f: 262, dur: 0.4, gain: 0.35 }); },
    hit: (b) => { coin(b, 0, 1318.5, 0.9); strike(b, 0, 210, 66, 0.7, 0.16); shards(b, { at: 0.01, dur: 0.2, count: 10, gain: 0.6, low: 1800, high: 5200, ring: 0.05 }); },
    ult: (b) => { for (const [i, f] of [87.31, 130.81, 87.31, 130.81, 174.61, 220, 261.63].entries()) b.ensemble(3, 12, { type: 'sawtooth', at: i * 0.14, f, dur: 0.16, gain: 0.6, lp: 1500 + i * 400, q: 3, drive: 2.2 }); wall(b, [87.31, 174.61, 220, 349.23], { at: 1, dur: 1.1, gain: 0.9, bright: 6500 }); for (const at of [1, 1.08, 1.19]) coin(b, at, 1760 - at * 300, 0.5); },
  },
  // cold clicks, a semitone apart, and a curve that falls
  weidel: {
    pick: (b) => { notes(b, [659.25, 622.25, 659.25, 329.63], 0.11, { dur: 0.2, gain: 0.5, fm: [5.1, 0.9, 0.05] }); b.tone({ type: 'sawtooth', at: 0.34, f: 82.4, dur: 0.6, gain: 0.55, lp: sweep(3600, 240, 0.4), q: 9, drive: 2.4 }); },
    cast0: (b) => { arc(b, { dur: 0.26, gain: 0.7, f: 150 }); b.tone({ type: 'sawtooth', f: sweep(165, 660, 0.2), dur: 0.24, gain: 0.5, lp: sweep(900, 5200, 0.2), q: 7, drive: 2 }); edge(b, { at: 0.2, f: 2600, gain: 0.6 }); },
    cast1: (b) => { for (let i = 0; i < 9; i++) { const f = 2637 * 0.89 ** i; b.tone({ at: i * 0.05, f, dur: 0.17, gain: 0.42, fm: [3.53, 0.8, 0.05], wet: 0.3 }); } },
    cast2: (b) => { for (const at of [0, 0.14, 0.28]) { strike(b, at, 150, 82, 0.6, 0.1); b.tone({ type: 'sawtooth', at, f: 82.4, dur: 0.11, gain: 0.55, lp: 1200, q: 9, drive: 2.6 }); } wall(b, [164.81, 246.94, 329.63], { at: 0.42, dur: 0.45, gain: 0.55, bright: 6800 }); },
    hit: (b) => { for (const f of [1318.5, 1396.9]) b.tone({ f, dur: 0.24, gain: 0.5, fm: [5.1, 1.6, 0.06], attack: 0.0006 }); b.noise({ dur: 0.02, gain: 0.8, bp: 4200, q: 1.4, attack: 0.0003 }); arc(b, { dur: 0.16, gain: 0.5, f: 150 }); },
    ult: (b) => { for (let i = 0; i < 16; i++) b.tone({ at: i * 0.065, f: 1319 * 0.93 ** i * (i % 3 ? 1 : 1.19), dur: 0.09, gain: 0.45, fm: [3.53, 1.2, 0.04] }); b.tone({ type: 'sawtooth', f: sweep(660, 41, 1.1), dur: 1.15, gain: 0.45, lp: 2600, q: 7, drive: 2.2 }); strike(b, 1.12, 210, 31, 1.2, 0.9); arc(b, { at: 1.12, dur: 0.5, gain: 0.6, f: 150 }); },
  },
  // springs, a stamp, and suitcases on wheels
  baerbock: {
    pick: (b) => { spring(b, 0, 196, 0.6); spring(b, 0.2, 294, 0.5); strike(b, 0.46, 260, 88, 0.9, 0.16); b.noise({ at: 0.46, dur: 0.05, gain: 0.8, bp: 1300, q: 1, attack: 0.0005 }); notes(b, [587.33, 880], 0.07, { at: 0.5, dur: 0.4, gain: 0.3, fm: [3, 0.5, 0.1] }); },
    cast0: (b) => { paper(b, 0, 0.1, 0.5); air(b, { at: 0.06, dur: 0.34, gain: 0.8, low: 900, high: 3100, turn: 0.3 }); strike(b, 0, 300, 120, 0.6, 0.1); beep(b, 0.12, 880, 0.3); beep(b, 0.2, 1174.66, 0.3); },
    cast1: (b) => { for (let i = 0; i < 4; i++) air(b, { at: i * 0.11, dur: 0.17, gain: 0.8, low: 520, high: 1500 + i * 420, turn: 0.5 }); spring(b, 0.05, 392, 0.25, 1.4); },
    cast2: (b) => { spring(b, 0, 131, 0.9, 2.6); spring(b, 0.05, 262, 0.35, 2.2); strike(b, 0.4, 170, 50, 0.9, 0.3); },
    hit: (b) => { spring(b, 0, 220, 0.6, 1.5); b.noise({ dur: 0.045, gain: 0.9, bp: 1250, q: 1.1, attack: 0.0004, drive: 2 }); },
    ult: (b) => { for (let i = 0; i < 6; i++) spring(b, i * 0.17, 147 * 1.189 ** i, 0.5, 2); charge(b, { dur: 1.05, from: 147, to: 588, gain: 0.35 }); strike(b, 1.08, 200, 41, 1.2, 0.7); wall(b, [73.42, 146.83, 220, 293.66, 440], { at: 1.08, dur: 0.95, gain: 0.7, bright: 7000 }); },
  },
  // gears, small change and tyres
  lindner: {
    pick: (b) => { for (const [i, f] of [98, 131, 175].entries()) motor(b, i * 0.2, 0.2, f, f * 2, 0.6); coin(b, 0.62, 2093, 0.6); coin(b, 0.7, 2637, 0.5); },
    cast0: (b) => { for (const f of [1180, 1243, 1790]) b.tone({ f: sweep(f, f * 0.86, 0.3), dur: 0.36, gain: 0.32, shape: 'hold', attack: 0.02, release: 0.06, fm: [1.01, 1.4, 1], am: [43, 0.5] }); b.noise({ dur: 0.32, gain: 0.4, bp: 2100, q: 3 }); steel(b, { at: 0.3, f: 392, dur: 0.3, gain: 0.5 }); },
    cast1: (b) => { for (const [i, f] of [110, 147, 196].entries()) motor(b, i * 0.13, 0.15, f, f * 2.1, 0.75); },
    cast2: (b) => { motor(b, 0, 0.26, 131, 784, 0.6); air(b, { at: 0.16, dur: 0.36, gain: 0.7, low: 2600, high: 700, turn: 0.4 }); },
    hit: (b) => { for (let i = 0; i < 4; i++) coin(b, i * 0.035, b.rng.range(1500, 3200), 0.6); steel(b, { f: 494, dur: 0.2, gain: 0.45 }); },
    ult: (b) => { for (const [i, f] of [82, 98, 123, 147].entries()) motor(b, i * 0.27, 0.3, f, f * 2.6, 0.65); strike(b, 1.1, 200, 36, 1.1, 0.7); for (let i = 0; i < 16; i++) coin(b, 1.1 + i * 0.05 * b.rng.range(0.6, 1.4), b.rng.range(1500, 3600), 0.35); },
  },
  // boots, a radio that opens and closes, boxes of steel
  pistorius: {
    pick: (b) => { for (const at of [0, 0.2, 0.4]) { strike(b, at, 150, 70, 0.7, 0.12); b.noise({ at, dur: 0.05, gain: 0.5, bp: 700, q: 1, drive: 2 }); } steel(b, { at: 0.6, f: 147, dur: 0.6, gain: 0.8 }); },
    cast0: (b) => { for (const at of [0, 0.1, 0.2, 0.3]) strike(b, at, 160, 74, 0.8, 0.1); steel(b, { f: 196, dur: 0.4, gain: 0.45 }); motor(b, 0, 0.4, 73, 147, 0.4); },
    cast1: (b) => { b.noise({ dur: 0.05, gain: 0.7, bp: 2200, q: 2 }); beep(b, 0.05, 1046.5, 0.45, 0.07); for (const [at, f] of [[0.13, 330], [0.24, 247]] as const) b.tone({ type: 'sawtooth', at, f, dur: 0.12, gain: 0.7, shape: 'hold', attack: 0.004, release: 0.02, bp: 1500, q: 1.6, drive: 4 }); b.noise({ at: 0.38, dur: 0.05, gain: 0.6, bp: 2200, q: 2 }); },
    cast2: (b) => { b.tone({ f: sweep(1200, 380, 0.4), dur: 0.42, gain: 0.3, vib: [6, 20] }); strike(b, 0.42, 150, 40, 1.1, 0.4); steel(b, { at: 0.42, f: 116, dur: 0.6, gain: 0.8, bend: 1.2 }); },
    hit: (b) => { steel(b, { f: 175 * b.rng.range(0.95, 1.06), dur: 0.36, gain: 0.8 }); strike(b, 0, 170, 60, 0.7, 0.16); },
    ult: (b) => { for (let i = 0; i < 7; i++) { strike(b, i * 0.15, 150, 62, 0.5 + i * 0.07, 0.13); b.noise({ at: i * 0.15, dur: 0.04, gain: 0.3, bp: 800, q: 1, drive: 2 }); } steel(b, { at: 1.08, f: 98, dur: 1.2, gain: 1, bend: 1.25 }); blast(b, { at: 1.08, dur: 0.8, gain: 0.7, bright: 3600, low: 37 }); },
  },
  // clockwork that takes its time, and embers under it
  wagenknecht: {
    pick: (b) => { for (const [i, f] of [220, 261.63, 311.13].entries()) b.tone({ at: i * 0.21, f: sweep(f * 0.97, f, 0.12), dur: 0.55, gain: 0.45, vib: [5, 14, 0.1], attack: 0.03, wet: 0.35 }); for (const at of [0, 0.21, 0.42, 0.63]) b.noise({ at, dur: 0.012, gain: 0.8, bp: 2700, q: 3, attack: 0.0004 }); },
    cast0: (b) => { b.tone({ f: [[0, 311], [0.3, 262], [0.7, 208]], dur: 0.78, gain: 0.5, vib: [5.5, 18, 0.05], attack: 0.05, wet: 0.3 }); b.noise({ colour: 'pink', dur: 0.7, gain: 0.7, shape: 'swell', attack: 0.3, bp: 620, q: 0.8, am: [11, 0.7] }); },
    cast1: (b) => { for (const k of [1, 1.06]) b.tone({ type: 'sawtooth', at: k > 1 ? 0.07 : 0, f: sweep(208 * k, 416 * k, 0.28), dur: 0.32, gain: 0.45, lp: 2400, q: 5, drive: 1.8 }); air(b, { at: 0.02, dur: 0.36, gain: 0.7, low: 500, high: 2300 }); },
    cast2: (b) => { for (let i = 0; i < 5; i++) b.noise({ at: i * 0.17, dur: 0.014, gain: 0.8, bp: i % 2 ? 2200 : 2900, q: 3.5, attack: 0.0004, wet: 0.25 }); b.tone({ f: 208, dur: 0.9, gain: 0.45, shape: 'swell', attack: 0.3, fm: [1.5, 1.2, 0.8] }); },
    hit: (b) => { b.tone({ f: sweep(622, 311, 0.14), dur: 0.36, gain: 0.55, vib: [7, 25, 0.02], wet: 0.24 }); b.noise({ colour: 'pink', dur: 0.32, gain: 0.8, bp: sweep(1400, 420, 0.26), q: 0.9, am: [17, 0.6], attack: 0.002 }); },
    ult: (b) => { for (let i = 0, t = 0; i < 9; i++) { b.noise({ at: t, dur: 0.014, gain: 0.8, bp: i % 2 ? 2200 : 2900, q: 3.5, attack: 0.0004, wet: 0.3 }); t += 0.2 - i * 0.018; } b.tone({ f: [[0, 208], [0.6, 311], [1.15, 415]], dur: 1.2, gain: 0.4, vib: [5.5, 20, 0.1], shape: 'swell', attack: 0.8, wet: 0.3 }); blast(b, { at: 1.18, dur: 1, gain: 0.8, bright: 3800, low: 39 }); wall(b, [103.83, 155.56, 207.65, 311.13], { at: 1.18, dur: 0.9, gain: 0.7 }); },
  },
  // the drummer of a cabaret, wired up: two beats and the cymbal
  gysi: {
    pick: (b) => { strike(b, 0, 220, 110, 0.7, 0.12); strike(b, 0.13, 180, 90, 0.7, 0.14); strike(b, 0.34, 140, 55, 0.8, 0.2); b.noise({ at: 0.34, dur: 0.6, gain: 0.7, hp: 4200, attack: 0.001 }); notes(b, [392, 493.88, 587.33], 0.06, { at: 0.36, dur: 0.3, gain: 0.3, type: 'square', lp: 1800 }); },
    cast0: (b) => { strike(b, 0, 240, 120, 0.7, 0.1); strike(b, 0.09, 200, 100, 0.7, 0.1); b.noise({ at: 0.2, dur: 0.36, gain: 0.8, hp: 3800, attack: 0.001 }); strike(b, 0.2, 170, 58, 0.8, 0.2); },
    cast1: (b) => { b.tone({ type: 'square', f: sweep(147, 784, 0.34), dur: 0.38, gain: 0.45, lp: 2600, q: 4, vib: [9, 60] }); air(b, { dur: 0.4, gain: 0.6, low: 400, high: 2600, turn: 0.75 }); },
    cast2: (b) => { paper(b, 0, 0.45, 0.8); b.tone({ type: 'square', f: sweep(784, 196, 0.36), dur: 0.38, gain: 0.3, lp: 2000, vib: [8, 40] }); strike(b, 0.4, 170, 62, 0.9, 0.2); },
    hit: (b) => { b.noise({ dur: 0.05, gain: 0.9, bp: 1900, q: 1.2, attack: 0.0004, drive: 2 }); b.tone({ type: 'square', f: sweep(587, 294, 0.05), dur: 0.12, gain: 0.45, lp: 2200 }); b.noise({ at: 0.06, dur: 0.2, gain: 0.6, bp: 4600, q: 0.7, attack: 0.001 }); },
    ult: (b) => { for (let i = 0; i < 22; i++) b.noise({ at: i * 0.048, dur: 0.045, gain: 0.25 + i * 0.03, bp: 1700, q: 0.8, attack: 0.001 }); strike(b, 1.1, 220, 100, 0.9, 0.14); strike(b, 1.24, 180, 80, 0.9, 0.14); strike(b, 1.46, 160, 40, 1.2, 0.6); b.noise({ at: 1.46, dur: 0.9, gain: 0.8, hp: 3600, attack: 0.001 }); wall(b, [98, 196, 246.94, 293.66], { at: 1.46, dur: 0.7, gain: 0.5 }); },
  },
  // a monitor at a bedside, a laboratory, and salt
  lauterbach: {
    pick: (b) => { for (const at of [0, 0.24, 0.48]) beep(b, at, 987.77, 0.5, 0.08); for (let i = 0; i < 7; i++) { const f = b.rng.range(420, 900); b.tone({ at: 0.1 + i * 0.07, f: sweep(f, f * 1.8, 0.04), dur: 0.05, gain: 0.35, attack: 0.003 }); } wall(b, [123.47, 185, 246.94], { at: 0.48, dur: 0.5, gain: 0.6 }); },
    cast0: (b) => { paper(b, 0, 0.3, 0.5); for (const at of [0.02, 0.12, 0.22]) beep(b, at, 987.77, 0.9, 0.06); air(b, { at: 0.1, dur: 0.36, gain: 0.16, low: 700, high: 2700, turn: 0.4 }); },
    cast1: (b) => { for (const [i, k] of [1, 1.26, 1.5].entries()) b.tone({ at: i * 0.12, f: sweep(247 * k, 494 * k, 0.16), dur: 0.26, gain: 0.45, fm: [1, 2, 0.2], shape: 'swell', attack: 0.12 }); b.noise({ dur: 0.5, gain: 0.45, shape: 'swell', attack: 0.25, bp: sweep(600, 2400, 0.45), q: 2.5 }); },
    cast2: (b) => { for (let t = 0; t < 0.55; t += b.rng.range(0.004, 0.014)) b.noise({ at: t, dur: 0.006, gain: b.rng.range(0.2, 0.8), bp: b.rng.range(3600, 8200), q: 1.8, attack: 0.0004 }); for (const at of [0.02, 0.2, 0.38]) b.noise({ at, dur: 0.06, gain: 0.7, bp: 2800, q: 0.8, attack: 0.008 }); },
    hit: (b) => { beep(b, 0, 1479.98, 0.6, 0.06); shards(b, { dur: 0.24, count: 16, gain: 0.6, low: 3000, high: 7800 }); b.tone({ f: sweep(740, 247, 0.09), dur: 0.18, gain: 0.5, fm: [2, 1.4, 0.1] }); },
    ult: (b) => { for (let i = 0, t = 0; i < 9; i++) { beep(b, t, 987.77, 0.5, 0.05); t += 0.22 - i * 0.019; } beep(b, 1.2, 987.77, 0.45, 0.75); strike(b, 1.2, 190, 38, 1.1, 0.8); wall(b, [61.74, 123.47, 185, 293.66], { at: 1.2, dur: 1, gain: 0.8 }); },
  },
  // spotlights, a floor that dances, and a microphone that is dropped
  zelensky: {
    pick: (b) => { for (const at of [0, 0.22]) { b.noise({ at, dur: 0.04, gain: 0.8, bp: 1100, q: 1.2, attack: 0.0004, drive: 2 }); b.tone({ at, f: 100, dur: 0.18, gain: 0.35, hp: 200, drive: 4 }); } notes(b, [220, 261.63, 329.63, 440, 523.25, 659.25], 0.07, { at: 0.44, dur: 0.24, gain: 0.45, type: 'sawtooth', lp: 3000 }); strike(b, 0.44, 160, 50, 0.9, 0.4); },
    cast0: (b) => { b.noise({ dur: 0.04, gain: 0.8, bp: 1100, q: 1.2, attack: 0.0004, drive: 2 }); b.tone({ f: sweep(2093, 392, 0.4), dur: 0.42, gain: 0.35, fm: [1.41, 1, 0.3] }); strike(b, 0.42, 190, 52, 1, 0.3); shards(b, { at: 0.42, dur: 0.26, count: 14, gain: 0.5, low: 2200, high: 6500, ring: 0.05 }); },
    cast1: (b) => { for (let i = 0; i < 8; i++) b.tone({ type: 'sawtooth', at: i * 0.06, f: [220, 329.63, 440, 523.25][i % 4], dur: 0.07, gain: 0.5, lp: 3200, q: 5, drive: 1.6 }); strike(b, 0, 150, 60, 0.7, 0.12); strike(b, 0.24, 150, 60, 0.7, 0.12); },
    cast2: (b) => { air(b, { dur: 0.32, gain: 0.8, low: 600, high: 2400 }); b.tone({ at: 0.16, f: sweep(1850, 2050, 0.24), dur: 0.36, gain: 0.32, shape: 'swell', attack: 0.22, fm: [1, 0.4, 1] }); },
    hit: (b) => { strike(b, 0, 230, 72, 0.8, 0.14); b.tone({ f: 2217, dur: 0.22, gain: 0.3, attack: 0.03 }); b.ensemble(2, 14, { type: 'sawtooth', f: 440, dur: 0.16, gain: 0.5, lp: sweep(5200, 700, 0.12), q: 5 }); },
    ult: (b) => { for (let i = 0; i < 18; i++) b.tone({ type: 'sawtooth', at: i * 0.062, f: [220, 261.63, 329.63, 440, 523.25, 659.25][i % 6] * (i > 11 ? 2 : 1), dur: 0.075, gain: 0.4, lp: 1400 + i * 260, q: 5, drive: 1.6 }); for (const at of [0, 0.37, 0.74]) strike(b, at, 160, 52, 0.7, 0.2); strike(b, 1.13, 200, 34, 1.2, 0.8); wall(b, [55, 110, 220, 261.63, 329.63], { at: 1.13, dur: 1, gain: 0.8, bright: 8000 }); },
  },
  // ice: a long table that is pushed, and a lake that cracks
  putin: {
    pick: (b) => { b.tone({ f: sweep(58, 49, 0.9), dur: 1.05, gain: 0.4, shape: 'swell', attack: 0.35, fm: [3.5, 2.4, 1] }); shards(b, { at: 0.3, dur: 0.5, count: 12, gain: 0.45, low: 1800, high: 5200, ring: 0.16 }); steel(b, { at: 0.3, f: 1244, dur: 0.6, gain: 0.35 }); },
    cast0: (b) => { b.noise({ colour: 'pink', dur: 0.5, gain: 0.9, shape: 'swell', attack: 0.3, bp: sweep(240, 520, 0.45), q: 3, am: [31, 0.6], drive: 2 }); b.tone({ type: 'sawtooth', f: sweep(73, 98, 0.45), dur: 0.5, gain: 0.4, lp: 500, am: [31, 0.5] }); strike(b, 0.5, 130, 44, 1, 0.3); },
    cast1: (b) => { b.noise({ dur: 0.03, gain: 0.9, bp: 1700, q: 1.5, attack: 0.0004, drive: 2 }); b.noise({ at: 0.02, dur: 0.5, gain: 0.5, bp: sweep(5200, 2600, 0.45), q: 2.6 }); b.tone({ f: sweep(1244, 1108, 0.4), dur: 0.42, gain: 0.3, fm: [2.76, 1, 0.3] }); },
    cast2: (b) => { b.tone({ f: 49, dur: 0.95, gain: 0.45, shape: 'swell', attack: 0.3, fm: [4.01, 3, 0.9] }); for (const at of [0.1, 0.34, 0.5]) b.tone({ at, f: sweep(2400, 420, 0.05), dur: 0.1, gain: 0.35, attack: 0.0006, wet: 0.35 }); },
    hit: (b) => { b.tone({ f: sweep(3200, 380, 0.06), dur: 0.13, gain: 0.7, attack: 0.0004, wet: 0.3 }); shards(b, { dur: 0.3, count: 16, gain: 0.6, low: 1700, high: 6000, ring: 0.1 }); strike(b, 0, 170, 52, 0.7, 0.2); },
    ult: (b) => { b.tone({ f: sweep(41, 62, 1.1), dur: 1.2, gain: 0.8, shape: 'rise', fm: [1.5, 1.8, 1.2] }); for (let i = 0; i < 9; i++) b.tone({ at: 1.1 * (i / 9) ** 0.6, f: sweep(2800, 340, 0.06), dur: 0.14, gain: 0.2 + i * 0.03, attack: 0.0005, wet: 0.4 }); blast(b, { at: 1.15, dur: 1.1, gain: 0.9, bright: 5200, low: 31 }); shards(b, { at: 1.16, dur: 0.9, count: 34, gain: 0.5, low: 1500, high: 6500, ring: 0.14 }); },
  },
  // gold: a slot machine, a golf club, bricks
  trump: {
    pick: (b) => { notes(b, [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5], 0.075, { dur: 0.16, gain: 0.45, type: 'square', lp: 3600 }); for (let i = 0; i < 6; i++) coin(b, 0.44 + i * 0.06, b.rng.range(1700, 3000), 0.45); wall(b, [65.41, 130.81, 164.81, 196], { at: 0.45, dur: 0.6, gain: 0.8 }); },
    cast0: (b) => { air(b, { dur: 0.3, gain: 0.9, low: 260, high: 1100 }); for (const [i, at] of [0.26, 0.34, 0.41].entries()) { b.noise({ at, dur: 0.06, gain: 0.9 - i * 0.2, bp: 620 - i * 60, q: 1.3, attack: 0.0005, drive: 2.6 }); strike(b, at, 150, 66, 0.7 - i * 0.12, 0.14); } },
    cast1: (b) => { air(b, { dur: 0.26, gain: 1, low: 700, high: 4600, turn: 0.75, q: 2.2 }); b.tone({ at: 0.22, f: sweep(2600, 1500, 0.02), dur: 0.14, gain: 0.7, attack: 0.0004 }); b.noise({ at: 0.22, dur: 0.018, gain: 0.9, bp: 3000, q: 1, attack: 0.0003 }); },
    cast2: (b) => { for (let i = 0; i < 12; i++) coin(b, i * 0.05 * b.rng.range(0.8, 1.2), b.rng.range(1400, 3400), 0.45); b.tone({ f: sweep(1046, 262, 0.5), dur: 0.52, gain: 0.3, type: 'square', lp: 2400 }); },
    hit: (b) => { coin(b, 0, 1568, 0.8); coin(b, 0.03, 2093, 0.6); b.noise({ dur: 0.06, gain: 0.9, bp: 760, q: 1.1, attack: 0.0005, drive: 2.6 }); },
    ult: (b) => { for (let i = 0; i < 14; i++) b.tone({ type: 'square', at: i * 0.078, f: [523.25, 659.25, 783.99, 1046.5][i % 4] * (i > 7 ? 1.189 : 1), dur: 0.08, gain: 0.36, lp: 3800 }); strike(b, 1.1, 190, 33, 1.2, 0.8); wall(b, [65.41, 130.81, 164.81, 196, 329.63], { at: 1.1, dur: 1.1, gain: 0.8, bright: 7600 }); for (let i = 0; i < 18; i++) coin(b, 1.12 + i * 0.05, b.rng.range(1300, 3600), 0.32); },
  },
  // the player and every mask: neon that belongs to nobody else
  storyhero: {
    pick: (b) => { glitch(b, { dur: 0.22, slices: 9, f: 523.25, gain: 0.5 }); notes(b, [261.63, 392, 587.33, 783.99], 0.07, { at: 0.2, dur: 0.4, gain: 0.45, type: 'sawtooth', lp: 3600 }); strike(b, 0.2, 180, 49, 0.9, 0.5); },
    cast0: (b) => { charge(b, { dur: 0.2, from: 196, to: 784, gain: 0.7 }); b.tone({ type: 'sawtooth', at: 0.18, f: sweep(1568, 196, 0.26), dur: 0.3, gain: 0.6, lp: 4200, q: 5, drive: 2 }); },
    cast1: (b) => { glitch(b, { dur: 0.36, slices: 12, f: 392, gain: 0.6 }); air(b, { dur: 0.4, gain: 0.7, low: 500, high: 2900 }); },
    cast2: (b) => { notes(b, [196, 293.66, 392, 587.33], 0.06, { dur: 0.4, gain: 0.5, type: 'sawtooth', lp: 2800 }); strike(b, 0.24, 180, 58, 0.8, 0.26); },
    hit: (b) => { b.tone({ type: 'sawtooth', f: sweep(1175, 196, 0.1), dur: 0.2, gain: 0.6, lp: 5200, q: 6, drive: 2.4 }); glitch(b, { at: 0.03, dur: 0.12, slices: 6, f: 880, gain: 0.5 }); },
    ult: (b) => { for (let i = 0; i < 16; i++) b.tone({ type: 'sawtooth', at: i * 0.07, f: [196, 293.66, 392, 587.33][i % 4] * 2 ** Math.floor(i / 8), dur: 0.1, gain: 0.4, lp: 1200 + i * 300, q: 6, drive: 1.8 }); glitch(b, { at: 1.0, dur: 0.14, slices: 8, f: 784, gain: 0.5 }); strike(b, 1.16, 210, 33, 1.2, 0.9); wall(b, [65.41, 98, 196, 293.66, 392], { at: 1.16, dur: 1.1, gain: 0.85, bright: 8200 }); },
  },
};

export const partVariants = (part: Part): number => (part === 'hit' ? 2 : 1);
/** Seconds a part may take, its peak, how hard it is pressed and how loud it may be at most. */
const SHAPE: Record<Part | 'pick', readonly [number, number, number, number]> = { pick: [1.5, 0.66, 2.2, 0.13], cast0: [1.2, 0.74, 2.2, 0.17], cast1: [1.2, 0.74, 2.2, 0.17], cast2: [1.3, 0.74, 2.2, 0.17], hit: [0.7, 0.74, 2.4, 0.16], ult: [2.7, 0.78, 2.6, 0.26] };

export function renderSignature(id: string, part: Part | 'pick', variant: number): Promise<AudioBuffer> {
  const [seconds, peak, press, most] = SHAPE[part];
  return render(seconds, SIGNATURES[id][part], { channels: 1, room: part === 'ult' ? 'hall' : 'room', peak, press, most, seed: seedOf(`${id}:${part}`) + variant * 13 });
}
