import { type Tape, tape } from './roofMusic';

/** Beats a minute, the same for all of them. */
export const BPM = 120;
/** What each limb plays, in beats from the beginning of the loop. */
export interface Tune { beats: number; left: readonly number[]; right: readonly number[]; hat: readonly number[]; foot: readonly number[]; play(t: Tape, beat: number): void }
const range = (n: number, step = 1, from = 0) => Array.from({ length: n }, (_, i) => from + i * step);

/** `n` semitones above the lowest A of a piano's second octave (55 Hz). */
const hz = (n: number) => 55 * 2 ** (n / 12), TAU = Math.PI * 2, saw = (p: number) => 2 * (p - Math.floor(p + 0.5));
/** a pipe of a barrel organ: it breathes a little, and beside it stands one an octave higher */
const pipe = (f: number, long: number) => (t: number) => { const p = f * t + 0.0035 * Math.sin(TAU * 5.2 * t); return Math.min(1, t / 0.018) * Math.min(1, Math.max(0, (long - t) / 0.05)) * (Math.sin(TAU * p) + 0.34 * Math.sin(TAU * p * 3) + 0.3 * Math.sin(TAU * p * 2.003) + 0.12 * Math.sin(TAU * p * 5)); };
const buzz = (f: number, k: number) => (t: number) => Math.exp(-t * k) * (0.6 * saw(f * t) + 0.4 * saw(f * 1.004 * t) + 0.5 * Math.sin(TAU * f * t));
const bell = (f: number, k: number) => (t: number) => Math.exp(-t * k) * (Math.sin(TAU * f * t + 1.1 * Math.exp(-t * 5) * Math.sin(TAU * f * 2 * t)) + 0.25 * Math.sin(TAU * f * 4 * t) * Math.exp(-t * 9));
const bass = (f: number, k: number) => (t: number) => Math.min(1, t / 0.006) * Math.exp(-t * k) * (Math.sin(TAU * f * t) + 0.4 * Math.sin(TAU * f * 2 * t) + 0.12 * saw(f * t));
/** The drums, where the limbs of the one who plays them are. */
function drums(t: Tape, { left, right, hat, foot }: Omit<Tune, 'play'>, b: number) {
  const now = (list: readonly number[], f: (at: number) => void) => { for (const at of list) if (Math.floor(at) === b) f(at); };
  now(foot, (at) => t.at(at, 0.28, (s) => 0.5 * Math.exp(-s * 12) * Math.sin(TAU * (50 * s + 4.6 * (1 - Math.exp(-s * 36))))));
  now(left, (at) => t.at(at, 0.16, (s) => 0.16 * Math.exp(-s * 26) * t.noise() + 0.14 * Math.exp(-s * 30) * Math.sin(TAU * 205 * s)));
  now(right, (at) => t.at(at, 0.12, (s) => 0.09 * Math.exp(-s * 38) * t.noise() + 0.13 * Math.exp(-s * 26) * Math.sin(TAU * 290 * s)));
  now(hat, (at) => t.at(at, 0.7, (s) => 0.075 * Math.exp(-s * 5.5) * t.noise()));
}

const waltz: Tune = {
  beats: 24, foot: range(8, 3), left: [...range(8, 3, 1), 22.5], right: [...range(8, 3, 2), 11.5, 23, 23.5], hat: [0, 12],
  play(t, b) {
    // eight bars: the root on the first beat, the chord on the two others, and the tune above
    const bar = Math.floor(b / 3), n = b % 3, [root, ...chord] = [[3, 19, 22, 27], [3, 19, 22, 27], [-2, 17, 20, 26], [3, 19, 22, 27], [8, 17, 20, 24], [3, 19, 22, 27], [-2, 17, 20, 23], [3, 19, 22, 27]][bar];
    drums(t, this, b); if (!n) t.at(b, 0.45, (s) => 0.2 * bass(hz(root), 4)(s)); else for (const c of chord) t.at(b, 0.22, (s) => 0.035 * pipe(hz(c), 0.2)(s));
    const TUNE: readonly (readonly [number, number, number])[] = [[0, 34, 1], [1, 31, 1], [2, 34, 1], [3, 39, 2], [5, 34, 1], [6, 32, 1], [7, 29, 1], [8, 32, 1], [9, 31, 3], [12, 36, 1], [13, 32, 1], [14, 36, 1], [15, 34, 1], [16, 43, 1], [17, 39, 1], [18, 38, 0.5], [18.5, 41, 0.5], [19, 38, 1], [20, 34, 1], [21, 39, 2], [23, 34, 0.5], [23.5, 36, 0.5]];
    for (const [at, note, long] of TUNE) if (Math.floor(at) === b) t.at(at, long * 0.5, (s) => 0.1 * pipe(hz(note), long * 0.5 - 0.03)(s));
  },
};
const polka: Tune = {
  beats: 16, foot: range(16), left: [...range(16, 1, 0.5), 7.75, 14.75, 15.25, 15.75], right: [3.5, 3.75, 7, 11.5, 11.75, 14, 14.25, 15, 15.5], hat: [0, 8, 12],
  play(t, b) {
    const root = [0, 0, -5, 0, 5, 0, -5, 0][b >> 1], minor = root === -5 ? [19, 23, 26] : [24, 27, 31].map((c) => c + root);
    drums(t, this, b); t.at(b, 0.24, (s) => 0.19 * bass(hz(root + (b % 2 ? 7 : 12) - (b % 2 ? 0 : 12)), 8)(s)); for (const c of minor) t.at(b + 0.5, 0.15, (s) => 0.026 * buzz(hz(c), 14)(s));
    const TUNE = [36, 39, 43, 39, 36, 39, 38, 36, 35, 38, 43, 38, 36, 31, 36, -1, 41, 44, 48, 44, 43, 39, 36, 39, 38, 35, 31, 35, 36, -1, 48, -1];
    for (const k of [0, 1]) { const note = TUNE[b * 2 + k]; if (note >= 0) t.at(b + k / 2, 0.26, (s) => 0.07 * Math.min(1, s / 0.008) * buzz(hz(note), 9)(s)); }
  },
};
const night: Tune = {
  beats: 32, foot: range(8, 4).flatMap((a) => [a, a + 2.5]), left: [...range(8, 4, 2), 31, 31.5], right: range(32).filter((b) => b % 4 !== 2).map((b) => b + 0.5), hat: [0, 16],
  play(t, b) {
    const root = [0, -4, 3, -2][(b >> 2) % 4], chord = [[24, 27, 31, 34], [24, 27, 32, 36], [22, 27, 31, 34], [22, 26, 29, 34]][(b >> 2) % 4];
    drums(t, this, b); if (b % 4 === 0) { t.at(b, 1.3, (s) => 0.24 * bass(hz(root), 2.2)(s)); chord.forEach((c, i) => t.at(b + i * 0.03, 1.9, (s) => 0.045 * bell(hz(c), 1.7)(s))); } if (b % 4 === 2) t.at(b + 0.5, 0.5, (s) => 0.17 * bass(hz(root + 7), 5)(s)); if (b % 4 === 3) chord.slice(1).forEach((c) => t.at(b, 0.8, (s) => 0.024 * bell(hz(c), 4)(s)));
    const TUNE: readonly (readonly [number, number])[] = [[1, 43], [1.5, 46], [2, 48], [3.5, 46], [5, 43], [6, 39], [6.5, 41], [9, 43], [9.5, 46], [10, 51], [11.5, 48], [13, 46], [14, 41], [17, 48], [17.5, 51], [18, 55], [19.5, 51], [21, 48], [22, 46], [22.5, 48], [25, 43], [26, 46], [27, 39], [29, 41], [30, 38], [30.5, 41]];
    for (const [at, note] of TUNE) if (Math.floor(at) === b) t.at(at, 1.5, (s) => 0.075 * bell(hz(note), 2.6)(s));
  },
};
export const TUNES: readonly Tune[] = [waltz, polka, night];

/** Works out the loop of a tune, one beat after the other, so that nobody waits for it. */
export function* played({ beats, ...tune }: Tune, rate?: number): Generator<void, Float32Array<ArrayBuffer>> {
  const t = tape(beats, BPM, rate), own = { beats, ...tune }; for (let b = 0; b < beats; b++) { own.play(t, b); yield; }
  return t.done(1.2);
}
