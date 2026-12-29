import { call, type Throat } from './speech';
import { render, VOWELS } from './synth';

export type EffortKind = 'light' | 'heavy' | 'pain' | 'ko' | 'win';

type Sound = keyof typeof VOWELS;
interface Syllable {
  at: number;
  dur: number;
  /** multiples of the base pitch */
  pitch: readonly (readonly [number, number])[];
  /** the vowels it can begin and end with: every voice has its own */
  from: readonly Sound[];
  to: readonly Sound[];
  breath?: number; puff?: number; growl?: number; lips?: boolean;
  level?: number;
}
interface Effort { level: number; /** they take turns */ ways: readonly (readonly Syllable[])[] }

const HOP: Syllable = { at: 0.03, dur: 0.17, pitch: [[0, 1.05], [0.05, 1.42], [0.17, 1.12]], from: ['o', 'uh', 'e'], to: ['a', 'o', 'e'], breath: 0.8, puff: 0.3 };
const HAUL: Syllable = { at: 0.04, dur: 0.4, pitch: [[0, 0.95], [0.2, 1.3], [0.32, 1.6], [0.4, 1.35]], from: ['uh', 'o', 'u'], to: ['a', 'e', 'o'], breath: 0.7, puff: 0.35, growl: 0.5 };
const OOF: Syllable = { at: 0.01, dur: 0.22, pitch: [[0, 1.28], [0.05, 1.2], [0.22, 0.78]], from: ['uh', 'o', 'u'], to: ['u', 'o'], puff: 1 };
const laugh = (from: number, n: number, high: number): Syllable[] => Array.from({ length: n }, (_, i) => ({ at: from + i * 0.15, dur: i === n - 1 ? 0.34 : 0.12, pitch: [[0, high - i * 0.07], [0.05, high + 0.12 - i * 0.07], [0.12, high - 0.1 - i * 0.07]], from: ['a', 'e', 'o'], to: ['a', 'e', 'o'], breath: 0.9, level: 1 - i * 0.08 }));

/** Slapstick: somebody lifts a heavy desk, sits down on nothing, or is far too pleased. Nobody is ever in pain. */
const EFFORTS: Record<EffortKind, Effort> = {
  light: { level: 0.58, ways: [[HOP], [{ ...HOP, dur: 0.13, lips: true, breath: 0.3 }], [{ ...HOP, dur: 0.2, pitch: [[0, 1.3], [0.06, 1.2], [0.2, 1.5]], breath: 1 }]] },
  heavy: { level: 0.7, ways: [[HAUL], [{ ...HAUL, dur: 0.34, pitch: [[0, 1.2], [0.1, 1.65], [0.34, 1.1]], lips: true }], [{ ...HAUL, dur: 0.18, pitch: [[0, 1], [0.18, 1.2]] }, { ...HAUL, at: 0.24, dur: 0.26, pitch: [[0, 1.45], [0.08, 1.7], [0.26, 1.2]], breath: 0.4 }]] },
  pain: { level: 0.68, ways: [[OOF], [{ ...OOF, dur: 0.3, pitch: [[0, 1.05], [0.1, 1.38], [0.3, 0.8]], from: ['o', 'uh'], to: ['e', 'u'], puff: 0.6 }], [{ ...OOF, dur: 0.12, lips: true }, { ...OOF, at: 0.17, dur: 0.17, pitch: [[0, 1], [0.17, 0.72]], level: 0.7 }]] },
  // down the stairs, step by step, and the air goes out
  ko: { level: 0.76, ways: [
    [{ ...OOF, at: 0.02, dur: 0.6, pitch: [[0, 1.3], [0.12, 1.5], [0.24, 1.22], [0.36, 1.34], [0.48, 1.02], [0.6, 0.9]], from: ['o', 'uh', 'a'], to: ['u', 'o'], breath: 0.5, puff: 0.2 }, { ...OOF, at: 0.68, dur: 0.4, pitch: [[0, 1], [0.4, 0.62]], growl: 0.4, level: 0.65 }],
    [0, 0.2, 0.4, 0.62].map((at, i) => ({ ...OOF, at: at + 0.02, dur: i === 3 ? 0.42 : 0.16, pitch: [[0, 1.42 - i * 0.18], [0.06, 1.5 - i * 0.2], [0.16, 1.14 - i * 0.16]] as const, puff: i === 3 ? 1 : 0.2, level: 1 - i * 0.12 })),
  ] },
  win: { level: 0.66, ways: [
    laugh(0.03, 4, 1.45),
    [{ at: 0.03, dur: 0.15, pitch: [[0, 1.1], [0.15, 1.3]], from: ['e', 'a'], to: ['a'], breath: 0.6, lips: true }, { at: 0.21, dur: 0.52, pitch: [[0, 1.35], [0.14, 1.75], [0.36, 1.62], [0.52, 1.3]], from: ['a', 'o'], to: ['e', 'a'], breath: 0.4, growl: 0.2 }],
  ] },
};

export const EFFORT_KINDS = Object.keys(EFFORTS) as EffortKind[];
export const effortVariants = (kind: EffortKind): number => EFFORTS[kind].ways.length;
/** Every figure has a pitch of its own in whole hertz, and that is the name of its voice. */
export const effortPitch = (hz: number): number => Math.round(Math.min(400, Math.max(60, hz)));

/** Those who have no name: the player's own figure comes first, and all of them walk the streets of Berlin. */
export const STREET = { m: [124, 88], f: [198, 236] } as const;

/** Throats as large and as old as the figures look (hands and height of the model), `[tract, age, rough]`. */
const THROATS: Readonly<Record<number, readonly [number, number, number]>> = {
  // men, from large to small
  98: [0.92, 0.4, 0.55], 112: [0.93, 0.75, 0.2], 101: [0.95, 0.95, 0.7], 95: [0.97, 0.65, 0.8], 118: [0.99, 0.5, 0.4], 128: [1, 0.3, 0.05], 140: [1.02, 0.7, 0.35], 104: [1.03, 0.35, 0.6], 108: [1.04, 0.75, 0.1], 116: [1.05, 0.75, 0.3], 135: [1.08, 0.95, 0.25],
  // women
  205: [1.11, 0.25, 0.1], 222: [1.16, 0.1, 0.15], 210: [1.18, 0.4, 0.05], 215: [1.2, 0.75, 0.2],
  // the street
  124: [1.01, 0.2, 0.2], 88: [0.9, 0.55, 0.6], 198: [1.12, 0.2, 0.15], 236: [1.21, 0.15, 0.05],
  // heroes: bear, dragon, machine, turned round, moonstruck; prompter, vampire; elf, lady on the column, doll, clown
  72: [0.8, 0.5, 1], 84: [0.84, 0.8, 0.9], 90: [0.96, 0, 0.7], 150: [1.06, 0.6, 0.3], 168: [1.14, 0.4, 0.2], 132: [1.03, 0.6, 0], 190: [1.05, 0.9, 0.35], 245: [1.24, 0, 0], 220: [1.09, 0.5, 0.3], 232: [1.27, 0.05, 0.1], 262: [1.3, 0.3, 0.5],
};
/** Whoever is not in the list gets what goes with the pitch. */
export function throat(hz: number): Throat {
  const [tract, age, rough] = THROATS[effortPitch(hz)] ?? [Math.min(1.3, Math.max(0.8, 1 + (hz - 115) * 0.0017)), 0.4, 0.3];
  return { tract, age, rough };
}

/** Exclamations without words. */
export function renderEffort(baseHz: number, kind: EffortKind, variant: number): Promise<AudioBuffer> {
  const { level, ways } = EFFORTS[kind], way = ways[variant], last = way[way.length - 1], who = throat(baseHz);
  return render(last.at + last.dur + 0.3, (b) => {
    const r = b.rng, lift = r.range(0.95, 1.06), slow = 0.94 + 0.16 * who.age;
    for (const s of way) call(b, {
      f: s.pitch.map(([t, k]) => [t * slow, baseHz * k * lift] as const), at: s.at * slow, dur: s.dur * slow, gain: s.level ?? 1, who, from: VOWELS[s.from[baseHz % s.from.length]], into: VOWELS[s.to[(baseHz >> 1) % s.to.length]],
      breath: s.breath, puff: s.puff, growl: Math.min(1, (s.growl ?? 0) + who.rough * 0.5), lips: s.lips, wet: 0.06,
    });
  }, { peak: level, rate: 24000, seed: baseHz * 17 + kind.length * 5 + variant * 71 });
}
