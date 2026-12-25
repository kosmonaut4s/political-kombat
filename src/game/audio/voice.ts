import { type Path, render, VOWELS } from './synth';

export type EffortKind = 'light' | 'heavy' | 'pain' | 'ko' | 'win';

interface Syllable {
  at: number;
  dur: number;
  /** multiples of the base pitch */
  pitch: readonly (readonly [number, number])[];
  from: keyof typeof VOWELS;
  to: keyof typeof VOWELS;
  /** audible breath before the tone */
  breath: number;
  growl?: number;
}
interface Effort { variants: number; level: number; syllables: readonly Syllable[] }

const EFFORTS: Record<EffortKind, Effort> = {
  light: { variants: 3, level: 0.52, syllables: [{ at: 0, dur: 0.17, pitch: [[0, 1.05], [0.04, 1.35], [0.17, 0.95]], from: 'uh', to: 'a', breath: 0.5 }] },
  heavy: { variants: 3, level: 0.62, syllables: [{ at: 0, dur: 0.36, pitch: [[0, 1.1], [0.09, 1.7], [0.36, 1.05]], from: 'a', to: 'a', breath: 0.6, growl: 0.45 }] },
  pain: { variants: 3, level: 0.55, syllables: [{ at: 0, dur: 0.27, pitch: [[0, 1.75], [0.05, 1.5], [0.27, 0.85]], from: 'a', to: 'u', breath: 0.25, growl: 0.3 }] },
  ko: { variants: 2, level: 0.7, syllables: [{ at: 0, dur: 1.15, pitch: [[0, 1.4], [0.12, 1.95], [0.5, 1.5], [1.15, 0.62]], from: 'a', to: 'o', breath: 0.4, growl: 0.35 }] },
  win: { variants: 2, level: 0.58, syllables: [
    { at: 0, dur: 0.16, pitch: [[0, 1.15], [0.16, 1.25]], from: 'e', to: 'a', breath: 0.5 },
    { at: 0.2, dur: 0.42, pitch: [[0, 1.4], [0.1, 1.75], [0.42, 1.3]], from: 'a', to: 'e', breath: 0.5, growl: 0.2 },
  ] },
};

export const EFFORT_KINDS = Object.keys(EFFORTS) as EffortKind[];
export const effortVariants = (kind: EffortKind): number => EFFORTS[kind].variants;
/** Voices are rendered in steps of 5 Hz; nobody hears less. */
export const effortPitch = (hz: number): number => Math.round(Math.min(400, Math.max(60, hz)) / 5) * 5;

/**
 * Robot-like exclamations: a sawtooth through three moving formants with a buzzing sub-octave.
 * The base pitch is the only thing that differs between fighters; no real voice is modelled.
 */
export function renderEffort(baseHz: number, kind: EffortKind, variant: number): Promise<AudioBuffer> {
  const e = EFFORTS[kind], last = e.syllables[e.syllables.length - 1];
  return render(last.at + last.dur + 0.3, (b) => {
    const r = b.rng, tract = 1 + 0.16 * Math.min(1, Math.max(0, (baseHz - 120) / 90)), lift = r.range(0.94, 1.07);
    for (const s of e.syllables) {
      const f: Path = s.pitch.map(([t, k]) => [t, baseHz * k * lift] as const);
      b.vocal({
        f, at: s.at, dur: s.dur, gain: 1, shape: 'swell', attack: Math.min(0.05, s.dur * 0.22), from: VOWELS[s.from], into: VOWELS[s.to], tract: tract * r.range(0.97, 1.03),
        am: s.growl ? [baseHz * 0.5, s.growl] : undefined, drive: 1.6, wet: 0.08,
      });
      b.noise({ at: s.at, dur: Math.min(0.09, s.dur * 0.5), gain: s.breath * 0.4, shape: 'swell', bp: 1500 * tract, q: 0.8 });
      b.noise({ at: s.at, dur: s.dur, gain: s.breath * 0.12, shape: 'swell', bp: VOWELS[s.to][1] * tract, q: 1.4 });
    }
  }, { peak: e.level, seed: Math.round(baseHz) * 17 + kind.length * 5 + variant * 71 });
}
