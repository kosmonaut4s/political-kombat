import type { Temper } from '@/game/characters/types';
import { motion, sampleMotion } from './motion';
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
export const STAND_IN: Record<string, string> = { robot: 'adjust', cheer: 'arms', squat: 'fistup', salsa: 'fistup', twist: 'fistup', chicken: 'arms', laugh: 'arms', hips: 'fold', strong: 'fold', chest: 'arms', explain: 'point', drunk: 'stand' };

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
export function standLife(p: Pose, t: number, gain = 1): void {
  const a = motion('sway1'), b = motion('sway2');
  if (a) sampleMotion(p, a, t * 0.9, 0.8 * gain);
  if (b) sampleMotion(p, b, t * 0.8, 0.5 * gain);
  breathe(p, t, (a ? 0.7 : 0.6) * gain);
}

/** The last third of the health bar costs strength: the guard sinks and the breath gets heavy. */
export function tire(p: Pose, t: number, k: number): void {
  if (k <= 0) return;
  const s = Math.sin(t * 4.1);
  p[P.spP] += (7 + 2.6 * s) * k; p[P.hdP] += (3 - 1.6 * s) * k; p[P.hipY] -= 0.02 * k;
  p[P.lhY] -= (0.05 + 0.01 * s) * k; p[P.rhY] -= (0.05 + 0.01 * s) * k; p[P.lhZ] -= 0.03 * k;
}
