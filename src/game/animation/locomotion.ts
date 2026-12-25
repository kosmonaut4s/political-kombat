/** How a fighter gets from one place to another: walking in guard, slipping away from a blow. All of it moves the pose, footing.ts plants the feet. */
import { P, type Pose } from './pose';

const TAU = Math.PI * 2, clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v)), ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };

/**
 * Walk towards the opponent and away from them: metres a foot goes back under the body while it stands, and the share of the cycle in
 * which it does. The body therefore covers `far / DUTY` metres with every two steps.
 */
const DUTY = 0.6, FAR = { on: 0.64, back: 0.54 };
const between = (dir: number, on: number, back: number) => back + (on - back) * (0.5 + 0.5 * dir);
/** Metres of one full cycle, for a body of 1.75 m. `dir` goes from -1, backwards, to 1. */
export const strideOf = (dir: number): number => between(dir, FAR.on, FAR.back) / DUTY;
/** Phase in which the foot that has to go first leaves the ground: the one in the direction of the walk. */
export const firstStep = (dir: number): number => (dir < 0 ? 0.5 : DUTY);

/** One foot at phase `u` of its cycle: heel first, flat, over the ball, off the ground with the toes and through with the knee. */
function foot(p: Pose, z: number, u: number, far: number, base: number, w: number): void {
  const y = z - 1, pitch = z + 1;
  let at: number, up = 0, turn: number;
  if (u < DUTY) { const s = u / DUTY; at = 0.5 - s; turn = s < 0.16 ? -15 * (1 - s / 0.16) : 44 * ease((s - 0.56) / 0.44) ** 1.3; }
  else { const s = (u - DUTY) / (1 - DUTY); at = -0.5 + ease(s); up = 0.062 * Math.sin(Math.PI * s ** 0.8); turn = 44 * (1 - ease(s / 0.55)) - 15 * ease((s - 0.55) / 0.45); }
  p[z] += (base + at * far - p[z]) * w; p[y] += (up - p[y]) * w; p[pitch] += (turn - p[pitch]) * w;
}

/**
 * Steps in guard. `phase` 0..1 runs forwards or backwards with the way the body covers, `w` 0..1 fades the walk in. The pelvis goes
 * with the leg that swings, the ribs turn against it, the weight is always above the foot that stands.
 */
export function walk(p: Pose, phase: number, dir: number, w: number): void {
  const far = between(dir, FAR.on, FAR.back), a = phase * TAU, c = Math.cos(a), s = Math.sin(a - 0.31), open = between(dir, 0.55, 0.25);
  foot(p, P.lfZ, phase, far, 0.09, w); foot(p, P.rfZ, (phase + 0.5) % 1, far, -0.05, w);
  p[P.lfX] += (0.085 - p[P.lfX]) * w * 0.7; p[P.rfX] += (-0.095 - p[P.rfX]) * w * 0.7; p[P.rfYaw] += (-16 - p[P.rfYaw]) * open * w; p[P.rKn] *= 1 - 0.6 * w;
  p[P.hipYaw] += ((-12 - p[P.hipYaw]) * open - 8.5 * c) * w; p[P.spYaw] += (10.5 * c - 3 * open) * w; p[P.chYaw] += 3 * c * w;
  p[P.hipX] += 0.026 * s * w; p[P.hipR] += 3.6 * s * w; p[P.spR] -= 3.4 * s * w;
  // lowest when both feet carry, highest when the body passes over one of them
  p[P.hipY] += (-0.012 - 0.02 * Math.cos(a * 2 + 0.5)) * w; p[P.hipZ] += between(dir, 0.03, -0.015) * w; p[P.hipP] += between(dir, 3, -2) * w; p[P.spP] += (between(dir, 3.5, -3) + 1.4 * Math.cos(a * 2 - 0.4)) * w; p[P.hdP] -= 1.2 * Math.cos(a * 2 - 0.4) * w;
  // the guard swings against the legs, held back by the shoulders
  p[P.lhZ] -= 0.034 * c * w; p[P.rhZ] += 0.034 * c * w; p[P.lhY] += 0.014 * Math.cos(a * 2 - 0.9) * w; p[P.rhY] += 0.014 * Math.cos(a * 2 - 0.9) * w; p[P.lsFw] -= 4 * c * w; p[P.rsFw] += 4 * c * w;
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
