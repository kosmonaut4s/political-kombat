/** How a fighter gets from one place to another: walking in guard, running, slipping away from a blow. All of it moves the pose, footing.ts plants the feet. */
import { type Motion, motionLength, recorded, sampleMotion } from './motion';
import { makePose, P, type Pose, POSE_SIZE } from './pose';

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/** The body that walks: its size as a multiple of 1.75 m, for a body of that size length of a leg and height of the hip above the ankle in metres, and whether it wears heels. */
export interface Stature { scale: number; leg: number; hip: number; heels: boolean }
/** Length of a leg as a share of the ones the gaits were recorded with: steps are longer or shorter in proportion. */
export const sizeOf = (legs: Stature): number => legs.leg / recorded().leg;

/** Whoever goes slower takes shorter steps as well as fewer of them: length of a step at `v` metres a second as a share of the one at the `usual` speed. */
export const stepAt = (v: number, usual: number, most = 1.12): number => clamp(Math.sqrt(v / usual), 0.45, most);

/** What swings with the steps and does so less when they are short. */
const SWINGS = [P.hipX, P.hipYaw, P.hipR, P.spP, P.spYaw, P.spR, P.lhX, P.lhY, P.lhZ, P.rhX, P.rhY, P.rhZ];
const known = new WeakMap<Motion, { mean: Pose; low: number }>();
/** The posture in the middle of all movement of a gait, and how low its hips come. */
export function habit(m: Motion): { mean: Pose; low: number } {
  let a = known.get(m);
  if (!a) {
    const q = makePose({}); known.set(m, a = { mean: makePose({}), low: Infinity });
    for (let i = 0; i < m.n; i++) { sampleMotion(q, m, (i / m.n) * motionLength(m)); a.low = Math.min(a.low, q[P.hipY]); for (let c = 0; c < POSE_SIZE; c++) a.mean[c] += q[c] / m.n; }
  }
  return a;
}

/**
 * A picture `phase` 0..1 of a recorded gait for legs of another length and for steps that are `s` times as long as usual. The knees stay the
 * same: a leg that reaches less far to the front and to the back leaves the hips higher. `rise` is the share of their way up and down between
 * two steps that is left: whoever creeps up on somebody stays low.
 */
export function step(p: Pose, m: Motion, phase: number, legs: Stature, s: number, rise = 1): void {
  sampleMotion(p, m, phase * motionLength(m));
  const { leg, hip } = recorded(), { mean, low } = habit(m), size = sizeOf(legs), mid = p[P.hipZ], rolls = 0.25 + 0.75 * s, tall = hip + low + (p[P.hipY] - low) * rise;
  p[P.hipY] = Math.sqrt(leg * leg - s * s * (leg * leg - tall * tall)) * size - legs.hip;
  for (const z of [P.lfZ, P.rfZ]) { p[z] = mid + (p[z] - mid) * s * size; p[z - 1] *= (0.5 + 0.5 * s) * size; p[z + 1] *= rolls; }
  if (s !== 1) for (const c of SWINGS) p[c] = mean[c] + (p[c] - mean[c]) * s;
}

/** Hips and legs. */
const LEGS = [P.hipX, P.hipY, P.hipZ, P.hipP, P.hipR, P.lfX, P.lfY, P.lfZ, P.lfP, P.lfYaw, P.lKn, P.rfX, P.rfY, P.rfZ, P.rfP, P.rfYaw, P.rKn];
/** how much of the side that a stance turns to the opponent is left in the hips and in the chest of somebody who walks, and at most in degrees */
const ASKEW = { hips: 0.3, most: 13, chest: 0.6 };
/** how far the guard swings along with the steps, as a share of hanging arms, and metres it sinks on the way */
const GUARD = { swing: 0.2, sinks: 0.04 };

/**
 * Puts the legs of somebody who walks, `g`, under a stance, `p`. The hands stay in front of the body and swing along a little with the shoulders,
 * the trunk is held as in the stance but not as deep. `mean` is the posture of the gait without its movement, `on` goes from -1, backwards, to 1.
 */
export function march(p: Pose, g: Pose, mean: Pose, on: number): void {
  const hips = p[P.hipYaw], chest = hips + p[P.spYaw], side = clamp(hips * ASKEW.hips, -ASKEW.most, ASKEW.most);
  for (const c of LEGS) p[c] = g[c];
  p[P.hipYaw] = side + g[P.hipYaw]; p[P.spYaw] = chest * ASKEW.chest - side + g[P.spYaw] * 0.8;
  p[P.spP] = p[P.spP] * 0.5 + g[P.spP] + 1.5 * on; p[P.spR] = p[P.spR] * 0.5 + g[P.spR]; p[P.chP] *= 0.6;
  for (const h of [P.lhX, P.rhX]) { for (const c of [h, h + 1, h + 2]) p[c] += (g[c] - mean[c]) * GUARD.swing; p[h + 1] -= GUARD.sinks; }
}

/**
 * Slips away from a blow: `u` 0..1 of the whole evasion, forwards below the arm of the opponent, backwards out of their reach, or to the
 * side, `side` +1 towards the left hand of the figure. The feet push off, the hips go first, the head leaves the line last and never
 * loses the opponent.
 */
export function slip(p: Pose, u: number, dir: number, side: number): void {
  const go = ease(u / 0.2) * (1 - ease((u - 0.52) / 0.48)), first = ease(u / 0.14) * (1 - ease((u - 0.44) / 0.42)), late = ease((u - 0.05) / 0.22) * (1 - ease((u - 0.6) / 0.4)), push = Math.sin(Math.PI * clamp(u / 0.34));
  const to = (i: number, v: number, k: number) => { p[i] += (v - p[i]) * k; };
  if (side) {
    // the foot on that side reaches out, the other one follows; the trunk rolls round the line of attack
    const s = side, out = s > 0 ? P.lfX : P.rfX, stay = s > 0 ? P.rfX : P.lfX;
    p[P.hipY] -= 0.16 * go; p[P.hipX] += 0.05 * s * push - 0.03 * s * late; p[P.hipR] -= 7 * s * first; p[P.hipP] += 5 * go; p[P.hipYaw] += 16 * s * late;
    p[P.spP] += 16 * late; p[P.spR] -= 15 * s * late; p[P.spYaw] += 14 * s * late; p[P.hdR] += 6 * s * late; p[P.hdYaw] -= 4 * s * late;
    p[out] += s * 0.13 * push; p[stay] -= s * 0.09 * push; p[stay + 3] += 26 * push; p[out + 1] += 0.05 * push;
    to(P.lhY, -0.02, 0.7 * late); to(P.lhZ, 0.3, 0.7 * late); to(P.rhY, 0, 0.7 * late); to(P.rhZ, 0.2, 0.6 * late);
    return;
  }
  if (dir > 0) {
    p[P.hipY] -= 0.24 * go; p[P.hipX] += 0.07 * first; p[P.hipZ] += 0.07 * first; p[P.hipP] += 10 * go; p[P.hipYaw] += 26 * late; p[P.hipR] -= 5 * go;
    p[P.spP] += 27 * go; p[P.spYaw] += 14 * late; p[P.spR] -= 13 * go; p[P.hdP] -= 8 * go; p[P.hdYaw] -= 10 * late; p[P.hdR] += 7 * go;
    p[P.lfZ] += 0.2 * first; p[P.rfZ] -= 0.17 * go; p[P.rfP] += 30 * go; p[P.lfY] += 0.035 * push; p[P.lKn] += 0.15 * go;
    to(P.lhX, 0.13, late); to(P.lhY, -0.04, late); to(P.lhZ, 0.25, late); to(P.rhX, -0.13, late); to(P.rhY, -0.02, late); to(P.rhZ, 0.22, late); to(P.lFist, 1, late); to(P.rFist, 1, late); to(P.lWr, 0, late); to(P.rWr, 0, late);
    return;
  }
  p[P.hipY] -= 0.15 * go; p[P.hipZ] -= 0.09 * first; p[P.hipX] -= 0.04 * go; p[P.hipP] -= 13 * late; p[P.hipYaw] -= 17 * first; p[P.hipR] += 4 * go;
  p[P.spP] -= 9 * late; p[P.spYaw] -= 9 * late; p[P.spR] += 7 * late; p[P.hdP] += 9 * late; p[P.hdYaw] += 6 * late;
  p[P.lfZ] += 0.17 * go; p[P.rfZ] -= 0.2 * first; p[P.lfP] += 24 * push; p[P.rfY] += 0.04 * push; p[P.rfP] += 12 * go; p[P.rKn] += 0.15 * go;
  // the leading hand keeps the opponent off, the other one covers the chin
  to(P.lhX, 0.09, late); to(P.lhY, -0.03, late); to(P.lhZ, 0.45, late); to(P.lFist, 0.3, late); to(P.lWr, -30, late); to(P.rhX, -0.13, late); to(P.rhY, -0.02, late); to(P.rhZ, 0.17, late);
}

/** Close to the opponent the guard is held tighter and the feet stand closer, so that nobody's hands and shoes end up in the other one's. */
export function closeUp(p: Pose, k: number, right: boolean): void {
  if (k <= 0) return;
  for (const [x, z, far] of [[P.lhX, P.lhZ, 0.27], [P.rhX, P.rhZ, 0.2]]) { const d = p[z] - far; if (d > 0) p[z] -= d * 0.8 * k; p[x + 1] += Math.max(0, -0.1 - p[x + 1]) * 0.35 * k; }
  p[P.lfZ] -= 0.1 * k; p[P.rfZ] -= 0.05 * k; p[P.hipZ] -= 0.05 * k; p[P.lfX] += (right ? 0.07 : -0.05) * k;
}
