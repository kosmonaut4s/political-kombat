import type { Temper } from '@/game/characters/types';
import { type Motion, motion, sampleMotion } from './motion';
import { P, type Pose } from './pose';

/**
 * What makes a fighter live between the moves: recorded weight shifts of boxers and of people standing around, layered over
 * the drawn stances. The feet keep their place. The layers have different lengths, so their sum hardly ever repeats.
 */
const TEMPER: Record<Temper, { pace: number; layers: [clip: string, gain: number][] }> = {
  calm: { pace: 0.82, layers: [['calm1', 1.6], ['calm2', 0.6]] },
  steady: { pace: 0.95, layers: [['calm2', 1.4], ['spring1', 0.3]] },
  springy: { pace: 1, layers: [['spring1', 0.85], ['calm2', 0.6]] },
  restless: { pace: 1.04, layers: [['spring2', 0.8], ['calm1', 0.9]] },
};

/** Drawn scenes shown instead of recorded acts when the motion library could not be loaded. */
export const STAND_IN: Record<string, string> = { robot: 'adjust', cheer: 'arms', salsa: 'fistup', twist: 'fistup', chicken: 'arms', laugh: 'arms', strong: 'fold', chest: 'arms', explain: 'point', drunk: 'stand' };

const FOLDED: [index: number, value: number][] = [
  [P.lhX, -0.11], [P.lhY, -0.25], [P.lhZ, 0.25], [P.lEl, 0.85], [P.rhX, 0.11], [P.rhY, -0.045], [P.rhZ, 0.31], [P.rEl, 0.9],
];
/** A recorded gesture with what the recording does not contain: the fingers. */
export function sampleAct(p: Pose, m: Motion, seconds: number): void {
  sampleMotion(p, m, seconds * (m.speed ?? 1));
  p[P.lFist] = p[P.rFist] = m.fist ?? 0.3;
  if (m.stands) { p[P.hipX] += m.stands[0]; p[P.hipZ] += m.stands[1]; p[P.lfY] = Math.min(0, p[P.lfY]); p[P.rfY] = Math.min(0, p[P.rfY]); }
}

/** Seconds one kick of the squatting dance takes. */
const KICK = 0.48;
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x); };
/**
 * Squatting dance with folded arms. Drawn, because the dancer of the recording does not carry their own weight: it stays above the
 * ball of one foot here while the other leg shoots out to the front, and both change places in a small hop.
 */
function squatDance(p: Pose, seconds: number): void {
  const sink = ease(seconds / 0.5), beats = Math.max(0, seconds - 0.42) / KICK, n = Math.floor(beats), u = beats - n, first = n ? 1 : ease(beats * 1.4);
  // the leg shoots out faster than it comes back; the body is highest while the feet change places
  const out = Math.sin(Math.PI * u ** 0.8) ** 1.25 * first, up = 0.5 + 0.5 * Math.cos(2 * Math.PI * (u - 0.03)), hop = ease(1 - Math.min(u, 1 - u) / 0.15) * first * (n || u > 0.5 ? 1 : 0), side = n % 2 ? -1 : 1;
  p.fill(0);
  p[P.hipX] = -side * 0.05 * out; p[P.hipY] = -0.012 - sink * (0.49 - 0.12 * up * first); p[P.hipZ] = sink * (-0.1 - 0.05 * out);
  p[P.hipP] = 5 * sink; p[P.hipYaw] = -side * 9 * out; p[P.hipR] = side * 3 * out;
  p[P.spP] = sink * (20 - 9 * out - 5 * up); p[P.spYaw] = side * 14 * out; p[P.spR] = side * 4 * out;
  p[P.hdP] = sink * (-14 + 6 * out + 3 * up); p[P.hdYaw] = -side * 4 * out; p[P.hdR] = -side * 4 * out;
  for (const s of [1, -1]) {
    const o = s > 0 ? P.lfX : P.rfX, k = s === side ? out : 0;
    p[o] = s * (0.13 - 0.04 * sink + 0.05 * k); p[o + 1] = 0.05 * hop + 0.27 * k; p[o + 2] = 0.02 + 0.74 * k;
    p[o + 3] = sink * 38 * (1 - k) - 28 * k; p[o + 4] = s * (14 + 14 * sink * (1 - k)); p[o + 5] = 0.25 * sink * (1 - k);
  }
  for (const [i, v] of FOLDED) p[i] = v;
  p[P.lhY] += 0.02 * (up - 0.5) * first; p[P.rhY] += 0.02 * (up - 0.5) * first;
  p[P.lRoll] = p[P.rRoll] = 20; p[P.lWr] = p[P.rWr] = 30; p[P.lFist] = p[P.rFist] = 0.6;
}
/** Scenes that are neither recorded nor made of key poses. */
export const DANCES: Record<string, (p: Pose, seconds: number) => void> = { squat: squatDance };

function breathe(p: Pose, t: number, k: number) {
  const s = Math.sin(t * 2.7), c = Math.cos(t * 2.7);
  p[P.hipY] += (s - 1) * 0.006 * k; p[P.spP] += 1.3 * c * k; p[P.hdP] -= 0.9 * c * k;
  p[P.lhY] += 0.009 * s * k; p[P.rhY] += 0.008 * c * k; p[P.lhZ] += 0.006 * c * k;
}

/** Guard of a fighter who waits, walks or blocks. `gain` 1 is the full movement of the idle stance. */
export function guardLife(p: Pose, temper: Temper, t: number, gain = 1): void {
  const { pace, layers } = TEMPER[temper];
  let recorded = false;
  for (const [id, k] of layers) { const m = motion(id); if (m) { sampleMotion(p, m, t * pace, k * gain); recorded = true; } }
  if (recorded) { breathe(p, t, 0.4 * gain); return; }
  const b = Math.sin(t * 5.4);
  breathe(p, t, 1.25 * gain);
  p[P.hipX] += 0.008 * b * gain; p[P.hipY] -= 0.007 * Math.abs(b) * gain; p[P.hipYaw] += 1.4 * b * gain;
}

/** Someone who stands upright: slow shifts from one leg to the other. */
export function standLife(p: Pose, t: number, gain = 1, breath = gain): void {
  const a = motion('sway1'), b = motion('sway2');
  if (a) sampleMotion(p, a, t * 0.9, 0.8 * gain);
  if (b) sampleMotion(p, b, t * 0.8, 0.5 * gain);
  breathe(p, t, (a ? 0.7 : 0.6) * breath);
}

/** The last third of the health bar costs strength: the guard sinks and the breath gets heavy. */
export function tire(p: Pose, t: number, k: number): void {
  if (k <= 0) return;
  const s = Math.sin(t * 4.1);
  p[P.spP] += (7 + 2.6 * s) * k; p[P.hdP] += (3 - 1.6 * s) * k; p[P.hipY] -= 0.02 * k;
  p[P.lhY] -= (0.05 + 0.01 * s) * k; p[P.rhY] -= (0.05 + 0.01 * s) * k; p[P.lhZ] -= 0.03 * k;
}
