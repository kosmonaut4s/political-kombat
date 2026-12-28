import { motion, sampleMotion } from './motion';
import { P, type Pose, POSE_SIZE, type PoseKey, type PosePatch } from './pose';
import { NEUTRAL } from './stances';

/**
 * How everybody stands while nothing is asked of them: in the menu, in front of whoever chooses, on the way in, in story scenes and after a
 * won match. Nobody stands on both legs alike. One leg carries and is all but straight, the hip above it is the higher one, the other knee
 * is loose and its foot a little ahead; the spine bends back over the leg that carries, so the shoulders lean the other way than the hips.
 * The arms hang from relaxed shoulders, a hand's breadth off the body at the elbow, never two alike. Lengths and angles as in pose.ts.
 */
interface Ease {
  pose: PosePatch;
  /** the leg that carries */
  on: 'l' | 'r';
}

/** Marks a pose that is drawn on top of `STAND`: spreading that takes the mark along. */
const DRAWN = Symbol('drawn on STAND');
type Marked = PosePatch & { [DRAWN]?: true };
/** The stand all scenes are drawn on. Nobody shows it as it is, see `stands`. */
export const STAND: Marked = {
  ...NEUTRAL, [DRAWN]: true,
  hipY: 0.014, hipZ: 0, hipP: 0, hipYaw: -18, spP: -2, spYaw: 6, hdP: 0, hdYaw: -6,
  lhX: 0.16, lhY: -0.572, lhZ: 0.045, lEl: 0, lRoll: 0, lWr: 0, lFist: 0.35, rhX: -0.19, rhY: -0.575, rhZ: 0.03, rEl: 0, rRoll: 0, rWr: 0, rFist: 0.35,
  lfX: 0.12, lfY: 0, lfZ: 0.06, lfP: 0, lfYaw: 10, lKn: 0, rfX: -0.12, rfY: 0, rfZ: -0.05, rfP: 0, rfYaw: -24, rKn: 0,
};

const OWN: Record<string, Ease> = {
  // feet side by side, solid, the shoulders a little rounded
  merkel: { on: 'r', pose: { hipX: -0.022, hipY: 0.008, hipP: 1, hipYaw: -6, hipR: -2.2, spP: 0, spYaw: 2, spR: 3, chP: 0, hdP: 1, hdYaw: -2, hdR: 1.5, lfX: 0.1, lfZ: 0.045, lfYaw: 14, rfX: -0.085, rfZ: -0.015, rfYaw: -12, lhX: 0.235, lhY: -0.551, lhZ: 0.129, lEl: -0.38, lRoll: -25, lWr: -4, lSide: -3, lFist: 0.36, rhX: -0.236, rhY: -0.577, rhZ: 0.092, rEl: -0.34, rRoll: -37, rWr: -6, rSide: 2, rFist: 0.3 } },
  // nothing sticks out: narrow, quiet, the weight almost in the middle
  scholz: { on: 'l', pose: { hipX: 0.026, hipY: 0.008, hipP: 0, hipYaw: -8, hipR: 3.5, spP: -1, spYaw: 3, spR: -4, chP: 0, hdP: 2, hdYaw: -2, hdR: -1.5, lfX: 0.085, lfZ: -0.01, lfYaw: 9, rfX: -0.09, rfZ: 0.04, rfYaw: -13, lhX: 0.268, lhY: -0.559, lhZ: 0.119, lEl: -0.5, lRoll: -24, lWr: -8, lSide: 2, lFist: 0.42, rhX: -0.258, rhY: -0.582, rhZ: 0.101, rEl: -0.5, rRoll: -17, rWr: -6, rSide: 2, rFist: 0.34 } },
  // tall, chest and chin up, one leg put out to the side
  merz: { on: 'l', pose: { hipX: 0.036, hipY: 0.008, hipP: 1, hipYaw: -12, hipR: 3.2, spP: -4, spYaw: 6, spR: -3.6, chP: -3, hdP: 1, hdYaw: -3, hdR: -1, lfX: 0.085, lfZ: -0.03, lfYaw: 8, rfX: -0.135, rfZ: 0.075, rfYaw: -22, rKn: 0, lhX: 0.264, lhY: -0.549, lhZ: 0.164, lEl: 0.25, lRoll: 33, lWr: -9, lSide: 6, lFist: 0.32, rhX: -0.27, rhY: -0.557, rhZ: 0.105, rEl: 0.26, rRoll: 22, rWr: -5, rSide: -1, rFist: 0.4 } },
  // hangs in the hip, head on one side
  habeck: { on: 'r', pose: { hipX: -0.04, hipY: 0.008, hipZ: 0.015, hipP: -2, hipYaw: 7, hipR: -4.5, spP: 0, spYaw: -4, spR: 5.5, chP: 1, chR: 1, hdP: 2, hdYaw: 2, hdR: -4, lfX: 0.12, lfZ: 0.095, lfYaw: 22, lKn: 0, rfX: -0.075, rfZ: -0.03, rfYaw: -10, lhX: 0.241, lhY: -0.58, lhZ: 0.113, lEl: -0.42, lRoll: -34, lWr: -2, lSide: -4, lFist: 0.3, rhX: -0.253, rhY: -0.563, rhZ: 0.111, rEl: -0.33, rRoll: -1, rWr: -11, rSide: 2, rFist: 0.38 } },
  // legs apart, chest out, takes the room of two
  soeder: { on: 'l', pose: { hipX: 0.028, hipY: 0.008, hipP: 2, hipYaw: -8, hipR: 1.8, spP: -5, spYaw: 4, spR: -2.4, chP: -5, hdP: 1, hdYaw: -2, hdR: -1, lfX: 0.13, lfZ: -0.01, lfYaw: 16, rfX: -0.15, rfZ: 0.05, rfYaw: -20, rKn: 0, lhX: 0.291, lhY: -0.556, lhZ: 0.11, lEl: 0.12, lRoll: -18, lWr: -11, lSide: -5, lFist: 0.5, rhX: -0.282, rhY: -0.537, rhZ: 0.133, rEl: 0.3, rRoll: 25, rWr: -7, rSide: 3, rFist: 0.42 } },
  // upright and cool, one foot in front of the other
  weidel: { on: 'r', pose: { hipX: -0.036, hipY: 0.008, hipP: 1, hipYaw: 10, hipR: -5.5, spP: -4, spYaw: -7, spR: 6, chP: -3, hdP: -2, hdYaw: 1, hdR: 1.5, lfX: 0.055, lfZ: 0.085, lfYaw: 14, lKn: -0.1, rfX: -0.075, rfZ: -0.03, rfYaw: -20, lhX: 0.248, lhY: -0.571, lhZ: -0.003, lEl: 0.35, lRoll: 39, lWr: -9, lSide: 2, lFist: 0.24, rhX: -0.272, rhY: -0.548, rhZ: 0.123, rEl: 0.11, rRoll: 13, rWr: -6, rSide: -3, rFist: 0.32 } },
  // hip out, always about to go
  baerbock: { on: 'l', pose: { hipX: 0.048, hipY: 0.008, hipP: 1, hipYaw: -10, hipR: 6, spP: -3, spYaw: 6, spR: -7, chP: -2, chR: -1, hdP: 0, hdYaw: -2, hdR: 3.5, lfX: 0.07, lfZ: -0.03, lfYaw: 6, rfX: -0.125, rfZ: 0.1, rfYaw: -30, rKn: 0.1, lhX: 0.253, lhY: -0.542, lhZ: 0.136, lEl: 0.11, lRoll: 11, lWr: -9, lSide: -2, lFist: 0.28, rhX: -0.244, rhY: -0.537, rhZ: 0.11, rEl: 0.1, rRoll: 21, rWr: -10, rSide: 3, rFist: 0.36 } },
  // turned a little to the side like on a poster, the weight on the leg behind
  lindner: { on: 'r', pose: { hipX: -0.038, hipY: 0.008, hipZ: -0.01, hipP: 0, hipYaw: -24, hipR: -5, spP: -3, spYaw: 9, spR: 5.5, chP: -3, hdP: -1, hdYaw: -7, hdR: 1, lfX: 0.095, lfZ: 0.11, lfYaw: 4, rfX: -0.09, rfZ: -0.06, rfYaw: -38, lhX: 0.263, lhY: -0.604, lhZ: 0.057, lEl: 0.15, lRoll: 29, lWr: -7, lSide: -2, lFist: 0.34, rhX: -0.228, rhY: -0.648, rhZ: 0.104, rEl: -0.2, rRoll: -21, rWr: -9, rSide: 1, rFist: 0.44 } },
  // straight as a post, both feet flat on the ground
  pistorius: { on: 'r', pose: { hipX: -0.018, hipY: 0.008, hipP: 1, hipYaw: -4, hipR: -3, spP: -4, spYaw: 2, spR: 3, chP: -4, hdP: 1, hdYaw: -1, hdR: 0.5, lfX: 0.115, lfZ: 0.03, lfYaw: 17, rfX: -0.115, rfZ: -0.01, rfYaw: -17, lhX: 0.264, lhY: -0.604, lhZ: -0.068, lEl: 0.65, lRoll: 49, lWr: -9, lSide: 1, lFist: 0.44, rhX: -0.292, rhY: -0.568, rhZ: 0.112, rEl: 0.19, rRoll: 24, rWr: -9, rSide: -1, rFist: 0.38 } },
  // narrow and long, the free foot turned out like a dancer's
  wagenknecht: { on: 'l', pose: { hipX: 0.04, hipY: 0.008, hipP: 1, hipYaw: -16, hipR: 5, spP: -4, spYaw: 8, spR: -5.5, chP: -3, hdP: -2, hdYaw: -4, hdR: 2.5, lfX: 0.065, lfZ: -0.04, lfYaw: 10, rfX: -0.065, rfZ: 0.09, rfYaw: -34, rKn: 0.05, lhX: 0.24, lhY: -0.55, lhZ: 0.15, lEl: 0.06, lRoll: 27, lWr: -8, lSide: 1, lFist: 0.22, rhX: -0.232, rhY: -0.537, rhZ: 0.133, rEl: 0.16, rRoll: 19, rWr: -3, rSide: -5, rFist: 0.32 } },
  // bent a little, the head comes to meet whoever is listening
  gysi: { on: 'r', pose: { hipX: -0.034, hipY: 0.008, hipZ: -0.015, hipP: 2, hipYaw: 4, hipR: -4.5, spP: 5, spYaw: -3, spR: 5, chP: 3, hdP: 1, hdYaw: 2, hdR: -3.5, lfX: 0.13, lfZ: 0.08, lfYaw: 22, lKn: 0.1, rfX: -0.095, rfZ: -0.02, rfYaw: -14, lhX: 0.257, lhY: -0.566, lhZ: 0.103, lEl: 0.03, lRoll: 11, lWr: -3, lSide: -4, lFist: 0.32, rhX: -0.235, rhY: -0.621, rhZ: 0.05, rEl: -0.3, rRoll: 8, rWr: -7, rSide: 4, rFist: 0.4 } },
  // narrow, neck and shoulders ahead of the rest, one foot turned in
  lauterbach: { on: 'l', pose: { hipX: 0.032, hipY: 0.008, hipZ: -0.01, hipP: 1, hipYaw: -8, hipR: 3, spP: 5, spYaw: 3, spR: -3.4, chP: 4, hdP: 3, hdYaw: -2, hdR: -4, lfX: 0.075, lfZ: -0.02, lfYaw: 4, rfX: -0.115, rfZ: 0.07, rfYaw: -8, rKn: 0, lhX: 0.228, lhY: -0.583, lhZ: 0.049, lEl: 0.3, lRoll: 31, lWr: -4, lSide: -6, lFist: 0.26, rhX: -0.24, rhY: -0.549, rhZ: 0.098, rEl: 0.23, rRoll: 2, rWr: -2, rSide: 2, rFist: 0.38 } },
  // leans into the picture out of the hips
  trump: { on: 'r', pose: { hipX: -0.03, hipY: 0.008, hipZ: -0.025, hipP: 5, hipYaw: -5, hipR: -3, spP: 0, spYaw: 2, spR: 3.5, chP: 2, hdP: -3, hdYaw: -1, hdR: 1.5, lfX: 0.135, lfZ: 0.04, lfYaw: 18, rfX: -0.125, rfZ: -0.02, rfYaw: -18, lhX: 0.276, lhY: -0.584, lhZ: 0.071, lEl: -0.28, lRoll: 6, lWr: -5, lSide: -2, lFist: 0.24, rhX: -0.268, rhY: -0.586, rhZ: 0.07, rEl: 0.47, rRoll: 50, rWr: -3, rSide: -5, rFist: 0.32 } },
  // quiet, both arms simply hang; the chin is low, the eyes come from below
  putin: { on: 'l', pose: { hipX: 0.022, hipY: 0.008, hipP: 0, hipYaw: -9, hipR: 2.5, spP: -2, spYaw: 4, spR: -3, chP: -2, hdP: 4, hdYaw: -3, hdR: -1.5, lfX: 0.105, lfZ: -0.015, lfYaw: 18, rfX: -0.12, rfZ: 0.045, rfYaw: -22, lhX: 0.279, lhY: -0.547, lhZ: 0.13, lEl: -0.07, lRoll: -4, lWr: -10, lSide: 0, lFist: 0.44, rhX: -0.24, rhY: -0.577, rhZ: 0.118, rEl: -0.46, rRoll: -20, rWr: -9, rSide: 4, rFist: 0.36 } },
  // planted, shoulders ready
  zelensky: { on: 'l', pose: { hipX: 0.036, hipY: 0.008, hipP: 2, hipYaw: -13, hipR: 4.5, spP: -3, spYaw: 6, spR: -5, chP: -1, hdP: 1, hdYaw: -4, hdR: -1, lfX: 0.12, lfZ: -0.03, lfYaw: 14, rfX: -0.125, rfZ: 0.06, rfYaw: -20, rKn: 0.05, lhX: 0.278, lhY: -0.563, lhZ: 0.12, lEl: -0.19, lRoll: -2, lWr: -7, lSide: -2, lFist: 0.5, rhX: -0.261, rhY: -0.573, rhZ: 0.078, rEl: -0.36, rRoll: -10, rWr: -6, rSide: 5, rFist: 0.42 } },
  // whoever has no stance of their own, that is the figure of the story: even and open; longer arms than the others, for a man's body and a woman's
  guard: { on: 'l', pose: { hipX: 0.03, hipY: 0.008, hipP: 0, hipYaw: -10, hipR: 3.8, spP: -2, spYaw: 5, spR: -4.4, chP: -1, hdP: 1, hdYaw: -3, hdR: -1.2, lfX: 0.1, lfZ: -0.02, lfYaw: 11, rfX: -0.11, rfZ: 0.06, rfYaw: -19, lhX: 0.306, lhY: -0.587, lhZ: 0.105, lEl: -0.31, lRoll: -50, lWr: -4, lSide: -2, lFist: 0.36, rhX: -0.285, rhY: -0.583, rhZ: 0.118, rEl: -0.3, rRoll: -44, rWr: -6, rSide: 1, rFist: 0.3 } },
};

const DEG = Math.PI / 180, TAU = Math.PI * 2;
const clamp = (v: number) => Math.min(1, Math.max(0, v)), ease = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x); };
/** pitch and turn of the trunk, what it does to the side because of the leg that carries, and the channels of hands and feet */
const TRUNK = ['hipY', 'hipZ', 'hipP', 'hdP'] as const, SPINE = ['spP', 'chP'] as const, TURN = ['hipYaw', 'spYaw', 'chYaw', 'hdYaw'] as const, SIDE = ['hipX', 'hipR', 'spR', 'chR', 'hdR'] as const;
const HAND = { l: ['lhX', 'lhY', 'lhZ', 'lEl', 'lRoll', 'lWr', 'lFist', 'lsUp', 'lsFw', 'lSide', 'lOpen', 'lFan'], r: ['rhX', 'rhY', 'rhZ', 'rEl', 'rRoll', 'rWr', 'rFist', 'rsUp', 'rsFw', 'rSide', 'rOpen', 'rFan'] } as const;
const FOOT = { l: ['lfX', 'lfY', 'lfZ', 'lfP', 'lfYaw', 'lKn'], r: ['rfX', 'rfY', 'rfZ', 'rfP', 'rfYaw', 'rKn'] } as const;
/** share of the own turn of the hips that is left where a scene turns them itself */
const TURNED = 0.3;

const same = (d: PosePatch, keys: readonly PoseKey[], n: number) => { for (let i = 0; i < n; i++) if (d[keys[i]] !== STAND[keys[i]]) return false; return true; };

/**
 * Carries a pose of a scene, `drawn` on the common stand, over to the way this figure stands: what the scene adds to the trunk is added to
 * their own, a foot or a hand that it leaves alone is where they have it, and a hand that does something goes along with their chest.
 * Poses that have nothing to do with standing stay as they are.
 */
export function stands(p: Pose, drawn: PosePatch, id: string): Pose {
  const own = OWN[id]?.pose;
  if (!own || !(drawn as Marked)[DRAWN]) return p;
  const more = (k: PoseKey) => (own[k] ?? STAND[k] ?? 0) - (STAND[k] ?? 0), feet = same(drawn, FOOT.l, 3) && same(drawn, FOOT.r, 3), turn = drawn.hipYaw === STAND.hipYaw ? 1 : TURNED;
  let pitch = 0, yaw = 0, roll = 0;
  for (const k of TRUNK) p[P[k]] += more(k);
  for (const k of SPINE) { p[P[k]] += more(k); pitch += more(k); }
  for (const k of TURN) { p[P[k]] += more(k) * turn; if (k !== 'hdYaw') yaw += more(k) * turn; }
  // whoever puts the feet somewhere else does not lean on one leg any more
  if (feet) for (const k of SIDE) { p[P[k]] += more(k); if (k !== 'hipX' && k !== 'hdR') roll += more(k); }
  pitch += more('hipP');
  for (const s of ['l', 'r'] as const) {
    if (same(drawn, FOOT[s], 5)) for (const k of FOOT[s]) p[P[k]] = own[k] ?? STAND[k] ?? 0;
    if (same(drawn, HAND[s], 3)) for (const k of HAND[s]) p[P[k]] = own[k] ?? STAND[k] ?? 0;
    else {
      const o = P[HAND[s][0]], [x, y, z] = [p[o], p[o + 1], p[o + 2]], a = pitch * DEG, b = yaw * DEG, c = roll * DEG;
      const y1 = y * Math.cos(a) - z * Math.sin(a), z1 = z * Math.cos(a) + y * Math.sin(a), x1 = x * Math.cos(b) + z1 * Math.sin(b);
      p[o + 2] = z1 * Math.cos(b) - x * Math.sin(b); p[o] = x1 * Math.cos(c) - y1 * Math.sin(c); p[o + 1] = y1 * Math.cos(c) + x1 * Math.sin(c);
    }
  }
  return p;
}
/** Is this pose drawn on top of the common stand? */
export const onStand = (drawn: PosePatch): boolean => !!(drawn as Marked)[DRAWN];

/** How much of the arms lies on something: that is what all channels behind those of the hands say, see touch.ts. */
const held = (p: Pose) => { let a = 0; for (let i = P.rGrip + 1; i < POSE_SIZE; i++) a += Math.abs(p[i]); return a; };
/** always the same number between 0 and 1 for the same two */
const chance = (n: number, seed: number) => { const h = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453; return h - Math.floor(h); };
/** Seconds between two moments in which somebody may change to the other leg, and seconds they take for it. */
const CHANGE = { every: 7.4, takes: 1.7 };
/** How far the weight has gone over to the other leg after `t` seconds, 0..1: most of the time it stays, sometimes it is shared, sometimes all of it goes. */
function shifted(t: number, seed: number): number {
  const every = CHANGE.every * (0.85 + 0.5 * chance(1, seed)), n = Math.floor(t / every), at = (i: number) => { const c = i < 1 ? 0 : chance(i, seed + 0.5); return c < 0.5 ? 0 : c < 0.72 ? 0.42 : 0.94; };
  const a = at(n - 1), b = at(n);
  return a + (b - a) * ease((t - n * every) / CHANGE.takes);
}
/** how much an arm hangs whose hand is so far below the neck */
const hangs = (y: number) => ease((-y - 0.42) / 0.1);
/** a short movement now and then, 0..1..0 */
const flick = (t: number, every: number, seed: number) => { const n = Math.floor(t / every), u = t - n * every - chance(n, seed) * (every - 1.4); return ease(u / 0.35) * ease((1.3 - u) / 0.7); };

/**
 * What goes on in somebody who only stands there: breath in ribs and shoulders, the weight that wanders from one leg to the other and takes
 * the hips along, arms that come after, fingers that are never quite still. The hips do not go up and down with the breath, that would bend
 * both knees with every one. `since` is how many seconds they have stood like this: they begin on their own leg. Whatever holds on to
 * something keeps still.
 */
export function atEase(p: Pose, id: string, t: number, since: number): void {
  const seed = ID(id), own = OWN[id]?.pose ?? STAND, still = 1 - clamp(held(p)), a = motion('sway1'), b = motion('sway2');
  const { hipY, hdYaw } = P, up = p[hipY], turn = p[hdYaw];
  // the small unrest of real people
  if (a) sampleMotion(p, a, t * 0.5, 0.17);
  if (b) sampleMotion(p, b, t * 0.42, 0.14);
  p[hipY] = up; p[hdYaw] = turn + (p[hdYaw] - turn) * 0.5;
  const w = t * 1.42 + seed * TAU, air = Math.sin(w), late = Math.sin(w - 0.7);
  p[P.chP] -= 1.1 * air; p[P.spP] -= 0.35 * air; p[P.hdP] += 0.75 * late;
  p[P.lsUp] += 0.75 + 0.75 * air; p[P.rsUp] += 0.75 + 0.75 * air;
  // only over the two footprints this stand has
  const placed = 1 - clamp((Math.hypot(p[P.lfX] - own.lfX!, p[P.lfZ] - own.lfZ!) + Math.hypot(p[P.rfX] - own.rfX!, p[P.rfZ] - own.rfZ!) + Math.abs(p[P.lfY]) + Math.abs(p[P.rfY]) - 0.02) / 0.06);
  if (placed > 0) {
    const u = shifted(since, seed) * placed, before = shifted(since - 0.3, seed) * placed, x = own.hipX! ?? 0, toX = -x * 0.85, dx = (toX - x) * u, z = ((own.lfZ! + own.rfZ!) * 0.5 - (own.hipZ ?? 0)) * 0.5 * u;
    p[P.hipX] += dx; p[P.hipZ] += z; p[P.hipR] -= 1.75 * (own.hipR ?? 0) * u; p[P.spR] -= 1.75 * (own.spR ?? 0) * u; p[P.chR] -= 1.75 * (own.chR ?? 0) * u; p[P.hdR] -= 1.3 * (own.hdR ?? 0) * u;
    p[P.hipYaw] += Math.sign(x) * 5 * u; p[P.spYaw] -= Math.sign(x) * 3.5 * u;
    // the arms that hang are the last to notice, but where the hip comes out the hand beside it makes room; a hand that is up goes with the chest
    const drag = (toX - x) * (before - u) * 0.55 * still, room = dx * 0.5 * still; p[P.lhX] += (drag + Math.max(0, room)) * hangs(p[P.lhY]); p[P.rhX] += (drag + Math.min(0, room)) * hangs(p[P.rhY]);
  }
  for (const [i, s] of (['l', 'r'] as const).entries()) {
    const f = t * (0.61 + 0.17 * i) + seed * 9 + i * 2.3, k = still, q = flick(t + i * 3.1, 6.3 + 1.9 * i, seed + i);
    p[P[`${s}Fist`]] = Math.max(0, p[P[`${s}Fist`]] + (p[P[`${s}Fist`]] < 0.95 ? (0.035 * Math.sin(f) + 0.13 * q) * k : 0)); p[P[`${s}Wr`]] += (2.2 * Math.sin(f * 0.83 + 1) - 5 * q) * k; p[P[`${s}Roll`]] += 2.6 * Math.sin(f * 0.71 + 2) * k; p[P[`${s}Side`]] += 1.6 * Math.sin(f * 0.57) * k;
    p[P[`${s}hZ`]] += (0.005 * Math.sin(f * 0.9) + 0.008 * q) * k;
  }
}
const seeds = new Map<string, number>();
/** a number for every figure, so that no two of them breathe together */
function ID(id: string): number { let n = seeds.get(id); if (n === undefined) { n = 0; for (let i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 997; seeds.set(id, n /= 997); } return n; }

/** Ways of standing about, as opposed to things that somebody does. */
export const RESTS: ReadonlySet<string> = new Set(['stand', 'fold', 'raute', 'clasp', 'wrist', 'hips', 'hip', 'waist', 'back', 'cuff', 'converse', 'accordion', 'expound', 'ponder', 'wait']);

/** The pose of somebody who just stands. `id` is the name of their stance, see `stanceOf`. */
export const standOf = (id: string): PosePatch => ({ ...STAND, ...OWN[id]?.pose });
/** The leg somebody stands on. */
export const carries = (id: string): 'l' | 'r' => OWN[id]?.on ?? 'r';
