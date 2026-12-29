import { type Bench, RATE, render, sweep, VOWELS } from './synth';
import { hz } from './theory';

export type InstrumentId =
  | 'taiko' | 'tom' | 'boom' | 'kick' | 'snare' | 'march' | 'clap' | 'hat' | 'hatOpen' | 'shaker' | 'rim' | 'gavel' | 'shutter' | 'anvil' | 'crash' | 'swell'
  | 'strings' | 'strStac' | 'brass' | 'horn' | 'choir' | 'sub' | 'bassSaw' | 'funkBass' | 'clav' | 'epiano' | 'pluck' | 'lead' | 'piano' | 'bell' | 'pizz' | 'marimba'
  | 'kickTech' | 'acid' | 'reese' | 'stab' | 'pad' | 'blip' | 'siren' | 'clock';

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
  /** nothing above 4 kHz worth keeping: rendered at half the sample rate */
  dark?: boolean;
  build(b: Bench, f: number): void;
}

const METALLIC = [2.05, 3.04, 3.7, 5.23, 5.4, 8];
const cymbal = (b: Bench, dur: number, hp: number, rise = false) => {
  const shape = rise ? 'rise' : 'perc';
  b.noise({ dur, gain: 0.6, hp, shape, pan: -0.4 });
  b.noise({ dur, gain: 0.6, hp: hp * 1.25, shape, pan: 0.4 });
  for (const [i, r] of METALLIC.entries()) b.tone({ type: 'square', f: 540 * r, dur: dur * 0.8, gain: 0.06, hp: hp * 0.9, shape, pan: i % 2 ? 0.5 : -0.5 });
};

export const INSTRUMENTS: Record<InstrumentId, Instrument> = {
  // ------------------------------------------------ percussion
  taiko: {
    seconds: 1.5, variants: 3, peak: 0.95, build(b) {
      const k = b.rng.range(0.96, 1.05);
      b.tone({ f: [[0, 142 * k], [0.045, 84 * k], [0.5, 62 * k]], dur: 1.05, gain: 0.9, drive: 1.7, wet: 0.1 });
      b.tone({ f: sweep(225 * k, 134 * k, 0.05), dur: 0.42, gain: 0.4, wet: 0.14 });
      b.noise({ dur: 0.24, gain: 0.55, bp: sweep(420 * k, 210 * k, 0.12), q: 0.8, wet: 0.2 });
      b.noise({ dur: 0.05, gain: 0.5, bp: 1700 * k, q: 0.9, wet: 0.14 });
    },
  },
  tom: {
    seconds: 0.9, variants: 3, peak: 0.9, build(b) {
      const k = b.rng.range(0.95, 1.06);
      b.tone({ f: [[0, 240 * k], [0.04, 156 * k], [0.4, 122 * k]], dur: 0.55, gain: 0.95, drive: 1.4, wet: 0.12 });
      b.noise({ dur: 0.13, gain: 0.45, bp: sweep(1100 * k, 480 * k, 0.05), q: 0.8, wet: 0.14 });
    },
  },
  boom: { seconds: 2.8, peak: 0.95, build(b) { b.tone({ f: [[0, 86], [0.25, 45], [2, 32]], dur: 2.5, gain: 1, drive: 1.7 }); b.noise({ dur: 0.9, gain: 0.35, lp: sweep(420, 110, 0.6) }); b.noise({ dur: 0.07, gain: 0.3, bp: 1100, q: 0.7 }); } },
  kick: { seconds: 0.5, peak: 0.95, build(b) { b.tone({ f: [[0, 185], [0.035, 72], [0.25, 48]], dur: 0.36, gain: 1, drive: 2 }); b.tone({ type: 'triangle', f: sweep(420, 130, 0.03), dur: 0.07, gain: 0.4 }); b.noise({ dur: 0.02, gain: 0.35, bp: 3000, q: 0.9 }); } },
  snare: { seconds: 0.45, variants: 2, peak: 0.85, build(b) { b.noise({ dur: 0.26, gain: 0.8, bp: 2300, q: 0.6, wet: 0.1 }); b.noise({ dur: 0.16, gain: 0.35, hp: 5200 }); b.tone({ type: 'triangle', f: sweep(262, 184, 0.04), dur: 0.16, gain: 0.65 }); } },
  march: { seconds: 0.35, variants: 4, peak: 0.8, build(b) { b.noise({ dur: 0.15, gain: 0.85, bp: b.rng.range(2400, 3000), q: 0.7, wet: 0.14 }); b.tone({ type: 'triangle', f: sweep(330, 235, 0.03), dur: 0.09, gain: 0.5 }); } },
  clap: { seconds: 0.5, stereo: true, peak: 0.8, build(b) { for (const [at, g, p] of [[0, 0.7, -0.4], [0.011, 0.8, 0.4], [0.023, 1, 0]] as const) b.noise({ at, dur: 0.035, gain: g, bp: 1350, q: 1.2, pan: p }); b.noise({ at: 0.025, dur: 0.28, gain: 0.6, bp: 1600, q: 0.9, wet: 0.2 }); } },
  hat: { seconds: 0.12, variants: 3, peak: 0.6, build(b) { cymbal(b, 0.07, 7600); } },
  hatOpen: { seconds: 0.45, peak: 0.6, build(b) { cymbal(b, 0.36, 7000); } },
  shaker: { seconds: 0.14, variants: 3, peak: 0.6, build(b) { b.noise({ dur: 0.09, gain: 1, shape: 'swell', attack: 0.025, bp: b.rng.range(5200, 6600), q: 1.1 }); } },
  rim: { seconds: 0.12, variants: 2, peak: 0.7, build(b) { b.tone({ type: 'triangle', f: 1720, dur: 0.04, gain: 0.8 }); b.tone({ f: 860, dur: 0.06, gain: 0.5 }); b.noise({ dur: 0.02, gain: 0.4, bp: 3600, q: 1.2 }); } },
  gavel: { seconds: 0.5, variants: 2, peak: 0.9, build(b) { b.tone({ f: sweep(620, 470, 0.02), dur: 0.12, gain: 1, wet: 0.18 }); b.tone({ f: sweep(250, 190, 0.03), dur: 0.16, gain: 0.7, wet: 0.14 }); b.noise({ dur: 0.04, gain: 0.7, bp: 2300, q: 1, wet: 0.2 }); } },
  shutter: { seconds: 0.2, variants: 4, peak: 0.7, build(b) { const k = b.rng.range(0.85, 1.2); b.noise({ dur: 0.03, gain: 0.9, bp: 3200 * k, q: 1.6 }); b.noise({ at: 0.042, dur: 0.045, gain: 0.75, bp: 2000 * k, q: 1.5 }); b.noise({ at: 0.084, dur: 0.02, gain: 0.4, bp: 4400 * k, q: 2 }); } },
  anvil: { seconds: 1, variants: 2, stereo: true, peak: 0.7, build(b) { b.metal({ f: 910, ratios: [1, 1.49, 2.31, 2.9, 4.1], dur: 0.8, gain: 0.6, wet: 0.14 }); b.noise({ dur: 0.02, gain: 0.45, hp: 2600 }); } },
  crash: { seconds: 2.4, stereo: true, peak: 0.75, build(b) { cymbal(b, 2.2, 3600); b.noise({ dur: 0.4, gain: 0.45, bp: 2400, q: 0.7 }); } },
  swell: { seconds: 2, stereo: true, peak: 0.8, stretch: true, build(b) { cymbal(b, 1.95, 2900, true); b.noise({ colour: 'pink', dur: 1.95, gain: 0.25, shape: 'rise', bp: sweep(400, 2400, 1.9), q: 0.9 }); } },

  // ------------------------------------------------ orchestra
  strings: { dark: true, seconds: 4.2, stereo: true, pitched: true, rms: 0.13, release: 0.55, build(b, f) { b.ensemble(6, 13, { type: 'sawtooth', f, dur: 4.1, gain: 1, attack: 0.28, shape: 'hold', release: 0.4, lp: Math.min(f * 7, 2600), hp: f * 0.7, vib: [5.1, 7, 0.4] }); } },
  strStac: {
    seconds: 0.45, stereo: true, pitched: true, peak: 0.8, build(b, f) {
      b.ensemble(3, 9, { type: 'sawtooth', f, dur: 0.4, gain: 1, attack: 0.006, lp: [[0, f * 3], [0.018, Math.min(f * 14, 8000)], [0.28, f * 2.8]], q: 2 });
      b.noise({ dur: 0.05, gain: 0.12, bp: 2600, q: 1 });
    },
  },
  brass: {
    seconds: 2.7, stereo: true, pitched: true, rms: 0.17, release: 0.14, build(b, f) {
      const top = Math.min(f * 14, 5600);
      b.ensemble(4, 7, { type: 'sawtooth', f: [[0, f * 0.985], [0.05, f]], dur: 2.6, gain: 0.8, attack: 0.022, shape: 'hold', release: 0.2, lp: [[0, f * 1.6], [0.07, top], [0.4, Math.max(f * 2.5, top * 0.55)], [2.5, Math.max(f * 2, top * 0.4)]], q: 2, drive: 1.3, vib: [5, 5, 0.6] });
    },
  },
  horn: {
    dark: true, seconds: 3.6, stereo: true, pitched: true, rms: 0.16, release: 0.28, build(b, f) {
      b.ensemble(3, 5, { type: 'sawtooth', f: [[0, f * 0.99], [0.07, f]], dur: 3.5, gain: 0.8, attack: 0.05, shape: 'hold', release: 0.3, lp: [[0, f * 1.3], [0.13, Math.min(f * 5.5, 2300)], [0.8, Math.min(f * 3.6, 1700)]], q: 1, vib: [5, 9, 0.6] });
      b.tone({ type: 'triangle', f, dur: 3.5, gain: 0.5, attack: 0.05, shape: 'hold', release: 0.3 });
    },
  },
  choir: {
    dark: true, seconds: 4.2, stereo: true, pitched: true, rms: 0.12, release: 0.7, build(b, f) {
      const o = { f, dur: 4.1, attack: 0.38, shape: 'hold', release: 0.5, vib: [5.4, 20, 0.3] } as const;
      b.ensemble(5, 16, { ...o, gain: 1, from: VOWELS.a, focus: 0.85 }, (v) => b.vocal(v));
      b.ensemble(2, 8, { ...o, type: 'triangle', gain: 0.3 });
    },
  },
  piano: {
    seconds: 4, stereo: true, pitched: true, peak: 0.8, build(b, f) {
      const amp = [1, 0.62, 0.4, 0.3, 0.2, 0.15, 0.1, 0.07, 0.05, 0.035], base = 5.2 * (261 / f) ** 0.3;
      for (const [i, a] of amp.entries()) {
        const n = i + 1, p = f * n * Math.sqrt(1 + 0.00035 * n * n);
        if (p > 9000) break;
        for (const s of [-1, 1]) b.tone({ f: p, detune: s * 0.9, dur: Math.min(3.9, base / (1 + 0.32 * i)), gain: a * 0.5, attack: 0.0015, pan: s * 0.35 });
      }
      b.noise({ dur: 0.05, gain: 0.07, lp: 2200 });
    },
  },
  bell: { seconds: 2.4, stereo: true, pitched: true, peak: 0.7, build(b, f) { for (const [r, d, g] of [[1, 2.3, 1], [2.76, 1.2, 0.34], [5.4, 0.5, 0.16]] as const) b.tone({ f: f * r, dur: d, gain: g, pan: r > 2 ? 0.3 : -0.1 }); } },
  pizz: { seconds: 0.45, pitched: true, peak: 0.85, build(b, f) { b.tone({ type: 'triangle', f, dur: 0.4, gain: 0.9 }); b.tone({ type: 'sawtooth', f, dur: 0.28, gain: 0.55, lp: [[0, Math.min(f * 10, 6500)], [0.07, f * 2.6]], q: 2 }); b.noise({ dur: 0.02, gain: 0.2, lp: 1800 }); } },
  marimba: { seconds: 0.6, pitched: true, peak: 0.85, build(b, f) { b.tone({ f, dur: 0.55, gain: 1 }); b.tone({ f: f * 3.93, dur: 0.16, gain: 0.32 }); b.tone({ f: f * 9.2, dur: 0.05, gain: 0.12 }); b.noise({ dur: 0.02, gain: 0.15, bp: 1800, q: 1 }); } },

  // ------------------------------------------------ electronics
  sub: { dark: true, seconds: 3.8, pitched: true, rms: 0.24, release: 0.08, build(b, f) { b.tone({ f, dur: 3.7, gain: 0.9, attack: 0.008, shape: 'hold', release: 0.1, drive: 1.3 }); b.tone({ f: f * 2, dur: 3.7, gain: 0.2, attack: 0.008, shape: 'hold', release: 0.1 }); } },
  bassSaw: { seconds: 0.8, pitched: true, peak: 0.9, release: 0.05, build(b, f) { b.tone({ type: 'sawtooth', f, dur: 0.75, gain: 0.7, attack: 0.003, lp: [[0, 3200], [0.09, 900], [0.5, 320]], q: 8, drive: 1.6 }); b.tone({ f, dur: 0.75, gain: 0.5, attack: 0.003 }); } },
  funkBass: {
    seconds: 0.9, pitched: true, peak: 0.9, release: 0.04, build(b, f) {
      b.tone({ type: 'sawtooth', f, dur: 0.85, gain: 0.6, attack: 0.002, lp: [[0, 4200], [0.05, 1500], [0.35, 480]], q: 9, drive: 1.6 });
      b.tone({ type: 'square', f, dur: 0.6, gain: 0.2, attack: 0.002, lp: 1200 });
      b.tone({ f, dur: 0.85, gain: 0.5, attack: 0.002 });
      b.noise({ dur: 0.016, gain: 0.25, bp: 2800, q: 1 });
    },
  },
  clav: { seconds: 0.4, stereo: true, pitched: true, peak: 0.75, release: 0.03, build(b, f) { b.tone({ type: 'square', f, dur: 0.38, gain: 0.8, hp: 260, lp: [[0, 6000], [0.05, 3000], [0.3, 1100]], q: 6, pan: -0.2 }); b.tone({ type: 'sawtooth', f, detune: 6, dur: 0.28, gain: 0.35, hp: 700, pan: 0.3 }); } },
  epiano: { seconds: 2.6, stereo: true, pitched: true, peak: 0.75, release: 0.18, build(b, f) { b.tone({ f, dur: 2.5, gain: 0.9, fm: [1, 1.1, 0.9], pan: -0.15 }); b.tone({ f, detune: 5, dur: 2, gain: 0.4, pan: 0.3 }); b.tone({ f, dur: 0.6, gain: 0.28, fm: [14, 0.22, 0.09], pan: 0.1 }); } },
  pluck: { seconds: 0.6, stereo: true, pitched: true, peak: 0.75, build(b, f) { b.ensemble(3, 10, { type: 'sawtooth', f, dur: 0.55, gain: 1, attack: 0.002, lp: [[0, 7000], [0.06, 2500], [0.35, 700]], q: 5 }); } },
  lead: { seconds: 2.2, stereo: true, pitched: true, rms: 0.15, release: 0.1, build(b, f) { b.ensemble(3, 8, { type: 'sawtooth', f, dur: 2.1, gain: 0.8, attack: 0.012, shape: 'hold', release: 0.1, lp: [[0, 1500], [0.05, 4200], [0.6, 2800]], q: 4, vib: [5.6, 15, 0.25] }); b.tone({ type: 'square', f, dur: 2.1, gain: 0.25, attack: 0.012, shape: 'hold', release: 0.1, lp: 2200, vib: [5.6, 15, 0.25] }); } },

  // ------------------------------------------------ the club under the parliament
  kickTech: { seconds: 0.6, peak: 0.98, build(b) { b.tone({ f: [[0, 260], [0.018, 105], [0.09, 55], [0.4, 43]], dur: 0.5, gain: 1.1, drive: 3.2 }); b.noise({ dur: 0.012, gain: 0.5, hp: 2400, attack: 0.0003 }); b.noise({ dur: 0.06, gain: 0.35, bp: 900, q: 0.8, drive: 2 }); } },
  acid: { seconds: 0.5, pitched: true, peak: 0.85, release: 0.04, build(b, f) { b.tone({ type: 'sawtooth', f, dur: 0.46, gain: 0.8, attack: 0.002, lp: [[0, Math.min(f * 26, 5200)], [0.07, f * 9], [0.4, f * 2.6]], q: 15, drive: 2.4 }); b.tone({ f, dur: 0.4, gain: 0.35, attack: 0.002 }); } },
  reese: { dark: true, seconds: 3.8, stereo: true, pitched: true, rms: 0.2, release: 0.09, build(b, f) { b.ensemble(3, 17, { type: 'sawtooth', f, dur: 3.7, gain: 0.9, attack: 0.012, shape: 'hold', release: 0.1, lp: [[0, 500], [0.25, 1100], [3.6, 420]], q: 3, drive: 1.8 }); b.tone({ f, dur: 3.7, gain: 0.7, attack: 0.012, shape: 'hold', release: 0.1 }); } },
  stab: { seconds: 0.7, stereo: true, pitched: true, peak: 0.75, release: 0.16, build(b, f) { b.ensemble(4, 14, { type: 'sawtooth', f, dur: 0.62, gain: 1, attack: 0.003, lp: [[0, 6500], [0.09, 2400], [0.5, 500]], q: 6, drive: 1.5 }); b.tone({ type: 'square', f: f / 2, dur: 0.4, gain: 0.25, attack: 0.003, lp: 1400 }); } },
  pad: { dark: true, seconds: 4.2, stereo: true, pitched: true, rms: 0.11, release: 0.9, build(b, f) { b.ensemble(5, 11, { type: 'sawtooth', f, dur: 4.1, gain: 0.8, attack: 0.7, shape: 'hold', release: 0.6, lp: [[0, f * 1.6], [1.6, Math.min(f * 5, 1900)], [4, f * 2.2]], q: 1, vib: [0.7, 6, 0.4] }); b.tone({ type: 'triangle', f, dur: 4.1, gain: 0.45, attack: 0.5, shape: 'hold', release: 0.6 }); } },
  blip: { seconds: 0.7, stereo: true, pitched: true, peak: 0.6, release: 0.03, build(b, f) { b.tone({ f, dur: 0.66, gain: 0.8, attack: 0.004, shape: 'hold', release: 0.03, fm: [2, 0.5, 0.2] }); b.tone({ f: f * 2, dur: 0.66, gain: 0.12, attack: 0.004, shape: 'hold', release: 0.03, pan: 0.3 }); } },
  // far away behind the houses, more a howl of the wind than an alarm
  siren: { dark: true, seconds: 4.2, stereo: true, pitched: true, rms: 0.1, release: 0.6, build(b, f) { b.ensemble(3, 9, { type: 'triangle', f: [[0, f * 0.75], [1.5, f], [2.6, f], [4.1, f * 0.75]], dur: 4.1, gain: 0.8, attack: 0.8, shape: 'hold', release: 0.8, lp: 1500, wet: 0.4 }); } },
  clock: { seconds: 0.3, variants: 2, peak: 0.7, build(b) { b.tone({ f: 2093, dur: 0.05, gain: 0.7, fm: [1.41, 1.2, 0.02] }); b.tone({ type: 'triangle', f: 523, dur: 0.07, gain: 0.5, wet: 0.2 }); b.noise({ dur: 0.012, gain: 0.7, bp: 4200, q: 1.2, wet: 0.15 }); } },
};

const GRID = 3;
/** Notes are rendered every three semitones and shifted by at most one, which is inaudible for these timbres. */
export const zoneOf = (id: InstrumentId, note: number): number => (INSTRUMENTS[id].pitched ? Math.round(note / GRID) * GRID : 0);
export const variantsOf = (id: InstrumentId): number => INSTRUMENTS[id].variants ?? 1;
export const instrumentKey = (id: InstrumentId, zone: number, variant: number): string => `${id}:${zone}:${variant}`;

export function renderInstrument(id: InstrumentId, zone: number, variant: number): Promise<AudioBuffer> {
  const d = INSTRUMENTS[id];
  return render(d.seconds, (b) => d.build(b, d.pitched ? hz(zone) : 0), { channels: d.stereo ? 2 : 1, peak: d.peak, rms: d.rms, room: 'room', rate: d.dark ? RATE / 2 : RATE, seed: zone * 7 + variant * 31 + id.length * 3 + 1 });
}
