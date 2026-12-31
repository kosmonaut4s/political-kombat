import { arc, edge, glitch, steel } from './recipes/layers';
import { type Bench, RATE, render, sweep, VOWELS } from './synth';
import { hz } from './theory';

export type InstrumentId =
  | 'kickNeo' | 'kickDeep' | 'snareGate' | 'clapNeo' | 'hatNeo' | 'hatLong' | 'tomNeo' | 'steelHit' | 'pipe' | 'spark' | 'tear' | 'crashNeo' | 'riser' | 'impact' | 'gavel' | 'shutter' | 'clock'
  | 'subDeep' | 'bassPulse' | 'bassGrowl' | 'padNeon' | 'choirMachine' | 'stabNeo' | 'keysFm' | 'arpGlass' | 'leadWave' | 'leadHard' | 'bellDigital' | 'blip' | 'siren';

interface Instrument {
  seconds: number;
  stereo?: boolean;
  pitched?: boolean;
  /** drums: alternating renderings against the machine-gun effect */
  variants?: number;
  /** sustained sounds are levelled by RMS, hits by peak */
  rms?: number;
  peak?: number;
  /** release time in seconds after the written note length; undefined = always rings out */
  release?: number;
  /** played back so that it exactly fills the written length */
  stretch?: boolean;
  /** nothing above 9 kHz worth keeping: rendered at half the sample rate */
  dark?: boolean;
  build(b: Bench, f: number): void;
}

/** Cymbals of a machine: square waves that do not fit together, and the hiss between them. */
const sizzle = (b: Bench, dur: number, hp: number, shape: 'perc' | 'rise' = 'perc') => {
  for (const pan of [-0.45, 0.45]) b.noise({ dur, gain: 0.55, bp: hp * (pan > 0 ? 1.3 : 1.1), q: 0.7, shape, pan });
  for (const [i, r] of [1, 1.34, 1.79, 2.41, 3.17].entries()) b.tone({ type: 'square', f: 1187 * r, dur: dur * 0.75, gain: 0.07, hp: hp * 0.85, shape, pan: i % 2 ? 0.5 : -0.5 });
};

/** Thirty instruments, all of them out of the synthesiser. No orchestra: what used to be brass and strings is current now. */
export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  // ------------------------------------------------ the machine that beats time
  kickNeo: { seconds: 0.5, peak: 0.97, build(b) { b.tone({ f: [[0, 310], [0.014, 128], [0.07, 58], [0.32, 44]], dur: 0.4, gain: 1.1, attack: 0.0008, drive: 3.6 }); b.tone({ type: 'triangle', f: sweep(900, 210, 0.018), dur: 0.05, gain: 0.5, drive: 2 }); b.noise({ dur: 0.01, gain: 0.5, bp: 3400, q: 0.8, attack: 0.0003 }); } },
  kickDeep: { seconds: 1.6, peak: 0.95, build(b) { b.tone({ f: [[0, 175], [0.03, 74], [0.35, 41], [1.3, 34]], dur: 1.35, gain: 1.1, attack: 0.001, drive: 2.6 }); b.noise({ dur: 0.05, gain: 0.35, bp: 1100, q: 0.8, wet: 0.3 }); } },
  snareGate: { seconds: 0.42, variants: 2, stereo: true, peak: 0.85, build(b) { b.tone({ type: 'triangle', f: sweep(310, 178, 0.035), dur: 0.15, gain: 0.8, drive: 1.6 }); for (const pan of [-0.4, 0.4]) b.noise({ dur: 0.23, gain: 0.7, shape: 'hold', attack: 0.0008, release: 0.05, bp: sweep(3400, 1700, 0.2), q: 0.5, drive: 1.6, pan }); b.noise({ dur: 0.02, gain: 0.6, hp: 4200, attack: 0.0003 }); } },
  clapNeo: { seconds: 0.45, stereo: true, peak: 0.8, build(b) { for (const [at, pan] of [[0, -0.5], [0.009, 0.5], [0.019, -0.2], [0.03, 0.2]] as const) b.noise({ at, dur: 0.026, gain: 0.8, bp: 1750, q: 1.4, attack: 0.0004, drive: 1.6, pan }); b.noise({ at: 0.032, dur: 0.22, gain: 0.55, bp: 2100, q: 0.9, wet: 0.24 }); } },
  hatNeo: { seconds: 0.1, variants: 3, peak: 0.55, build(b) { sizzle(b, 0.05 * b.rng.range(0.85, 1.2), 7200); } },
  hatLong: { seconds: 0.36, peak: 0.55, build(b) { sizzle(b, 0.28, 6400); } },
  tomNeo: { seconds: 0.7, variants: 3, peak: 0.9, build(b) { const k = b.rng.pick([1, 0.84, 1.19]); b.tone({ f: [[0, 420 * k], [0.05, 165 * k], [0.45, 88 * k]], dur: 0.5, gain: 1, attack: 0.001, drive: 2.2, wet: 0.14 }); b.noise({ dur: 0.05, gain: 0.45, bp: 1500 * k, q: 1, attack: 0.0004 }); } },
  steelHit: { seconds: 0.7, variants: 3, stereo: true, peak: 0.78, build(b) { steel(b, { f: 290 * b.rng.range(0.94, 1.08), dur: 0.5, gain: 1, wet: 0.24 }); b.noise({ dur: 0.05, gain: 0.8, bp: 1500, q: 0.9, attack: 0.0004, drive: 3 }); } },
  pipe: { seconds: 0.5, variants: 3, peak: 0.7, build(b) { const k = b.rng.range(0.93, 1.1); for (const [r, d] of [[1, 0.3], [2.41, 0.16], [4.32, 0.08]] as const) b.tone({ f: 415 * k * r, dur: d, gain: 0.7 / r, attack: 0.0006, wet: 0.2 }); b.noise({ dur: 0.014, gain: 0.6, bp: 3100 * k, q: 1.2, attack: 0.0003 }); } },
  spark: { seconds: 0.24, variants: 3, stereo: true, peak: 0.55, build(b) { arc(b, { dur: 0.17, gain: 1, f: 100, wet: 0.14 }); } },
  tear: { seconds: 0.3, variants: 4, stereo: true, peak: 0.55, build(b) { glitch(b, { dur: 0.22, slices: b.rng.pick([4, 6, 8]), f: 523.25, gain: 0.9, wet: 0.1 }); } },
  crashNeo: { seconds: 2, stereo: true, peak: 0.7, build(b) { sizzle(b, 1.8, 4200); edge(b, { f: 2400, gain: 0.6, dur: 0.2 }); b.noise({ dur: 0.5, gain: 0.5, bp: sweep(3200, 900, 0.4), q: 0.7, drive: 1.6 }); } },
  riser: { seconds: 2, stereo: true, peak: 0.7, stretch: true, build(b) { sizzle(b, 1.95, 3400, 'rise'); b.ensemble(3, 25, { type: 'sawtooth', f: sweep(110, 880, 1.9), dur: 1.95, gain: 0.4, shape: 'rise', lp: sweep(500, 6500, 1.9), q: 6 }); } },
  impact: { seconds: 2.2, stereo: true, dark: true, peak: 0.95, build(b) { b.tone({ f: [[0, 130], [0.12, 52], [1.8, 30]], dur: 1.9, gain: 1, attack: 0.001, drive: 3 }); b.noise({ dur: 1, gain: 0.5, lp: sweep(3600, 130, 0.7), drive: 2, wet: 0.35 }); steel(b, { f: 87, dur: 1.2, gain: 0.35, wet: 0.35, bend: 1.3 }); } },
  gavel: { seconds: 0.4, variants: 2, peak: 0.88, build(b) { const k = b.rng.range(0.96, 1.05); b.tone({ f: sweep(690 * k, 430 * k, 0.016), dur: 0.1, gain: 1, attack: 0.0005, drive: 1.6, wet: 0.2 }); b.tone({ f: sweep(235 * k, 160 * k, 0.03), dur: 0.15, gain: 0.7, attack: 0.0006 }); b.noise({ dur: 0.025, gain: 0.7, bp: 1900 * k, q: 1.1, attack: 0.0003, wet: 0.24 }); } },
  shutter: { seconds: 0.14, variants: 4, peak: 0.6, build(b) { const k = b.rng.range(0.88, 1.16); for (const [at, f, g] of [[0, 3500, 1], [0.05, 2500, 0.75]] as const) { b.noise({ at, dur: 0.012, gain: g, bp: f * k, q: 1.7, attack: 0.0003 }); b.tone({ type: 'triangle', at, f: 720 * k, dur: 0.02, gain: 0.35 * g }); } } },
  clock: { seconds: 0.2, variants: 2, peak: 0.6, build(b) { b.tone({ f: 1661, dur: 0.06, gain: 0.7, attack: 0.0004, fm: [2.76, 1.3, 0.02], wet: 0.2 }); b.noise({ dur: 0.01, gain: 0.7, bp: 3600, q: 1.6, attack: 0.0003, wet: 0.2 }); } },

  // ------------------------------------------------ the floor
  subDeep: { dark: true, seconds: 3, pitched: true, rms: 0.24, release: 0.07, build(b, f) { b.tone({ f, dur: 2.9, gain: 1, attack: 0.006, shape: 'hold', release: 0.1, drive: 1.9 }); b.tone({ type: 'triangle', f: f * 2, dur: 2.9, gain: 0.16, attack: 0.006, shape: 'hold', release: 0.1 }); } },
  bassPulse: { seconds: 0.5, pitched: true, peak: 0.88, release: 0.035, build(b, f) { for (const cents of [-7, 7]) b.tone({ type: 'sawtooth', f, detune: cents, dur: 0.46, gain: 0.5, attack: 0.0015, lp: [[0, Math.min(f * 34, 5600)], [0.05, f * 11], [0.36, f * 3]], q: 9, drive: 2.6 }); b.tone({ f, dur: 0.44, gain: 0.4, attack: 0.002, drive: 1.6 }); } },
  bassGrowl: { dark: true, seconds: 2.4, pitched: true, rms: 0.2, release: 0.06, build(b, f) { b.ensemble(3, 21, { type: 'sawtooth', f, dur: 2.3, gain: 0.9, attack: 0.006, shape: 'hold', release: 0.08, lp: [[0, 380], [0.14, 1700], [0.6, 700], [1.3, 1500], [2.3, 420]], q: 6, drive: 3.2 }); b.tone({ f: f / 2 < 30 ? f : f / 2, dur: 2.3, gain: 0.38, attack: 0.006, shape: 'hold', release: 0.08 }); } },

  // ------------------------------------------------ the light
  padNeon: { dark: true, seconds: 3.7, stereo: true, pitched: true, rms: 0.11, release: 0.8, build(b, f) { b.ensemble(4, 15, { type: 'sawtooth', f, dur: 3.6, gain: 0.8, attack: 0.45, shape: 'hold', release: 0.6, lp: [[0, f * 1.5], [1.5, Math.min(f * 7, 3200)], [3.6, f * 2]], q: 2.5 }); b.tone({ f: f * 2, dur: 3.6, gain: 0.12, attack: 1, shape: 'hold', release: 0.6, vib: [0.31, 6] }); } },
  // a hall full of processors that have learnt to breathe
  choirMachine: { dark: true, seconds: 3.7, pitched: true, rms: 0.11, release: 0.7, build(b, f) { for (const cents of [-9, 8]) b.vocal({ type: 'sawtooth', f, detune: cents, dur: 3.6, gain: 0.8, attack: 0.3, shape: 'hold', release: 0.5, from: VOWELS.o, into: VOWELS.a, am: [5.4, 0.12] }); } },
  stabNeo: { seconds: 0.55, stereo: true, pitched: true, peak: 0.74, release: 0.12, build(b, f) { b.ensemble(4, 19, { type: 'sawtooth', f, dur: 0.5, gain: 1, attack: 0.002, lp: [[0, 7800], [0.07, 2600], [0.42, 420]], q: 5, drive: 2 }); b.noise({ dur: 0.02, gain: 0.2, bp: 3000, q: 1 }); } },
  keysFm: { seconds: 1.8, pitched: true, peak: 0.74, release: 0.16, build(b, f) { b.tone({ f, dur: 1.7, gain: 0.9, attack: 0.003, fm: [1, 1.5, 0.5] }); b.tone({ f: f * 1.003, dur: 1.4, gain: 0.35, attack: 0.003, fm: [7, 0.5, 0.06] }); } },
  arpGlass: { seconds: 0.5, stereo: true, pitched: true, peak: 0.72, build(b, f) { for (const pan of [-0.4, 0.4]) b.tone({ type: 'sawtooth', f, detune: pan * 22, dur: 0.4, gain: 0.45, attack: 0.0015, lp: [[0, Math.min(f * 12, 8000)], [0.07, f * 4], [0.36, f * 1.6]], q: 6, pan }); b.tone({ f: f * 2, dur: 0.22, gain: 0.3, attack: 0.001, fm: [3.53, 0.8, 0.05] }); } },
  leadWave: { seconds: 1.9, pitched: true, rms: 0.15, release: 0.12, build(b, f) { b.ensemble(3, 13, { type: 'sawtooth', f: [[0, f * 0.97], [0.05, f]], dur: 1.8, gain: 0.8, attack: 0.02, shape: 'hold', release: 0.12, lp: [[0, 1200], [0.12, 4600], [0.9, 2600]], q: 3, vib: [5.2, 13, 0.35] }); } },
  leadHard: { seconds: 1.3, pitched: true, rms: 0.15, release: 0.06, build(b, f) { b.ensemble(3, 9, { type: 'square', f: [[0, f * 1.06], [0.025, f]], dur: 1.2, gain: 0.7, attack: 0.003, shape: 'hold', release: 0.07, lp: [[0, 6800], [0.1, 3400], [0.8, 2200]], q: 6, drive: 3.4, vib: [6.1, 11, 0.3] }); b.tone({ type: 'sawtooth', f: f / 2, dur: 1.2, gain: 0.4, attack: 0.003, shape: 'hold', release: 0.07, lp: 1800, drive: 2.4 }); } },
  bellDigital: { seconds: 1.8, pitched: true, peak: 0.66, build(b, f) { b.tone({ f, dur: 1.7, gain: 0.9, attack: 0.001, fm: [2.76, 1.4, 0.5] }); b.tone({ f: f * 2.001, dur: 0.9, gain: 0.3, attack: 0.001, fm: [1.41, 0.6, 0.2] }); } },
  blip: { seconds: 0.5, pitched: true, peak: 0.55, release: 0.02, build(b, f) { b.tone({ f, dur: 0.46, gain: 0.9, attack: 0.003, shape: 'hold', release: 0.02, fm: [2, 0.35, 1] }); } },
  // far away behind the houses, more a howl of the grid than an alarm
  siren: { dark: true, seconds: 3.8, pitched: true, rms: 0.1, release: 0.6, build(b, f) { b.ensemble(3, 12, { type: 'triangle', f: [[0, f * 0.7], [1.6, f], [2.3, f], [3.7, f * 0.7]], dur: 3.7, gain: 0.8, attack: 0.7, shape: 'hold', release: 0.7, lp: 1500, drive: 1.6 }); } },
};

const GRID = 4;
/** Notes are rendered every four semitones and shifted by at most two, which these timbres bear without a change of colour. */
export const zoneOf = (id: InstrumentId, note: number): number => (INSTRUMENTS[id].pitched ? Math.round(note / GRID) * GRID : 0);
export const variantsOf = (id: InstrumentId): number => INSTRUMENTS[id].variants ?? 1;
export const instrumentKey = (id: InstrumentId, zone: number, variant: number): string => `${id}:${zone}:${variant}`;

export function renderInstrument(id: InstrumentId, zone: number, variant: number): Promise<AudioBuffer> {
  const d = INSTRUMENTS[id];
  return render(d.seconds, (b) => d.build(b, d.pitched ? hz(zone) : 0), { channels: d.stereo ? 2 : 1, peak: d.peak, rms: d.rms, room: 'room', rate: d.dark ? RATE / 2 : RATE, seed: zone * 7 + variant * 31 + id.length * 3 + 1 });
}
