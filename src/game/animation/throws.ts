import { type Ease, type Key, P, patch, type Pose, type PosePatch, sampleClip } from './pose';
import { NEUTRAL, STANCES } from './stances';

/**
 * Throws are played by two: thrower and held one run on the same clock, from the moment the hands close (0) to the one in which
 * they let go (`THROW_HIT` of the simulation). The simulation only knows that the held one stands 0.62 m in front of the thrower and
 * is then hurled away; where both really are in between, how they turn and what the hands hold on to is told here.
 */
export type ThrowId = 'handshake' | 'reap' | 'whirl' | 'lift' | 'shove';
type Spec = [frame: number, pose: PosePatch, ease?: Ease];
/** where a body is: metres in front of the place of the thrower and to the left of it (away from the camera) */
type Way = [frame: number, on: number, left: number];
/** `chest`, `waist` and `back` have a left and a right side, `hand` is the one that is shaken */
export type Hold = 'sleeve' | 'chest' | 'push' | 'waist' | 'back' | 'hips' | 'hand';
interface Grip { hand: 'l' | 'r'; from: number; to: number; at: Hold }
interface Throw {
  by: Spec[]; held: Spec[];
  /** the thrower's own steps, and where the held one is */
  steps: Way[]; way: Way[];
  grips: Grip[];
  /** how far the fall has got when the hands let go, 0..1 */
  fall: number;
}
/** joint a hand holds on to, metres beside it, towards the thrower and up; a `sleeve` is held below the elbow, a third of the way to the wrist */
export const HOLDS: Record<Hold, readonly [joint: string, wide: number, near: number, up: number]> = {
  sleeve: ['lowerarm', 0.05, 0, 0], chest: ['spine_03', 0.125, 0.17, 0.02], push: ['spine_03', 0.1, 0.3, 0], waist: ['spine_01', 0.17, 0.05, 0],
  back: ['spine_03', 0.05, 0, -0.17], hips: ['pelvis', 0.06, 0, -0.16], hand: ['hand', 0, 0, 0],
};

/** degrees by which the thrower has turned to the left while swinging somebody round: a short wind-up, then faster and faster */
const LET_GO = 44;
export function swung(t: number): number {
  if (t <= 5) return 0;
  if (t <= 14) { const u = (t - 5) / 9; return -26 * u * u * (3 - 2 * u); }
  if (t <= LET_GO) return -26 + 296 * ((t - 14) / (LET_GO - 14)) ** 1.45;
  const u = Math.min(1, (t - LET_GO) / 17);
  return 270 + 90 * (1 - (1 - u) ** 2.4);
}
const OPEN: PosePatch = { lWr: 0, rWr: 0, lRoll: 0, rRoll: 0 };
const PALMS: PosePatch = { lWr: -68, rWr: -68, lRoll: -20, rRoll: -20, lFist: 0, rFist: 0, lEl: 0.45, rEl: 0.45 };

const THROWS: Record<ThrowId, Throw> = {
  // takes the hand, shakes it and does not let go of it, pulls the other one close and straight into the flat hand
  handshake: {
    fall: 0.08,
    by: [
      [0, {}],
      [7, { ...OPEN, hipYaw: -14, hipY: -0.03, spP: 7, hdP: -2, rhX: -0.03, rhY: -0.22, rhZ: 0.42, rEl: 0, rWr: -16, rSide: -28, rFist: 0.45, rGrip: 0.3, lhX: 0.25, lhY: -0.46, lhZ: 0.08, lFist: 0.4 }, 'out'],
      [11, { ...OPEN, hipYaw: -12, hipY: 0, spP: 0, hdP: 2, rhX: -0.03, rhY: -0.13, rhZ: 0.42, rEl: 0, rWr: -16, rSide: -28, rFist: 0.45, rGrip: 0.3, rsUp: 10, lhX: 0.27, lhY: -0.44, lhZ: 0.06, lFist: 0.4 }],
      [16, { ...OPEN, hipYaw: -16, hipY: -0.1, spP: 15, hdP: 4, rhX: -0.04, rhY: -0.36, rhZ: 0.42, rEl: 0, rWr: -16, rSide: -28, rFist: 0.45, rGrip: 0.3, lhX: 0.29, lhY: -0.4, lhZ: 0.1, lFist: 0.4 }],
      [20, { ...OPEN, hipYaw: -12, hipY: 0.005, spP: -3, hdP: 2, rhX: -0.03, rhY: -0.15, rhZ: 0.42, rEl: 0, rWr: -16, rSide: -28, rFist: 0.45, rGrip: 0.3, rsUp: 12, lhX: 0.27, lhY: -0.42, lhZ: 0.06, lFist: 0.3 }],
      [25, { ...OPEN, hipYaw: -18, hipY: -0.12, spP: 17, hdP: 4, rhX: -0.06, rhY: -0.38, rhZ: 0.4, rEl: 0, rWr: -16, rSide: -28, rFist: 0.45, rGrip: 0.3, lhX: 0.28, lhY: -0.36, lhZ: 0.04, lFist: 0.2 }],
      [32, { ...OPEN, hipYaw: -34, spYaw: -8, hipZ: -0.16, hipY: -0.12, spP: -8, hdP: 6, rhX: -0.24, rhY: -0.32, rhZ: 0.14, rEl: 0.15, rSide: -28, rFist: 0.45, rGrip: 0.3, rsFw: -14, lhX: 0.17, lhY: -0.18, lhZ: 0.15, lEl: 0.3, lWr: -50, lFist: 0, rfZ: -0.34, lfZ: 0.24, rfP: 6 }, 'in'],
      [36, { ...PALMS, hipYaw: -34, spYaw: -6, hipZ: -0.12, hipY: -0.15, spP: 0, hdP: 6, rhX: -0.25, rhY: -0.33, rhZ: 0.08, rEl: 0.15, rRoll: 0, rWr: 0, rFist: 0.8, rsFw: -12, lhX: 0.09, lhY: -0.15, lhZ: 0.24, rfZ: -0.34, lfZ: 0.24 }],
      [LET_GO, { ...PALMS, hipYaw: -46, spYaw: -11, chYaw: -5, hipZ: 0.2, hipY: -0.15, spP: 15, hdP: 4, lhX: 0.01, lhY: -0.13, lhZ: 0.7, lEl: 0.3, lsFw: 15, rhX: -0.26, rhY: -0.32, rhZ: 0.02, rRoll: 0, rWr: 0, rFist: 0.6, lfZ: 0.5, rfZ: -0.32, rfP: 38 }, 'in'],
      [50, { ...PALMS, hipYaw: -48, spYaw: -12, chYaw: -5, hipZ: 0.24, hipY: -0.17, spP: 20, hdP: 2, lhX: 0.03, lhY: -0.17, lhZ: 0.68, lEl: 0.3, lsFw: 12, rhX: -0.28, rhY: -0.34, rhZ: 0, rRoll: 0, rWr: 0, rFist: 0.6, lfZ: 0.5, rfZ: -0.3, rfP: 46 }, 'out'],
      [65, {}],
    ],
    held: [
      [0, {}],
      [7, { ...OPEN, hipYaw: -12, hipY: -0.02, spP: 7, hdP: 0, lhX: 0, lhY: -0.22, lhZ: 0.4, lEl: 0, lWr: -16, lSide: -28, lFist: 0.45, lGrip: 0.3, rhX: -0.25, rhY: -0.44, rhZ: 0.1, rFist: 0.4 }, 'out'],
      [11, { ...OPEN, hipYaw: -10, hipY: 0.005, spP: -5, hdP: -8, lhX: 0, lhY: -0.13, lhZ: 0.41, lEl: 0, lWr: -16, lsUp: 16, lSide: -28, lFist: 0.45, lGrip: 0.3, rhX: -0.3, rhY: -0.38, rhZ: 0.14, rFist: 0.3, lfP: 12, rfP: 22 }],
      [16, { ...OPEN, hipYaw: -16, hipY: -0.11, spP: 26, hdP: 16, lhX: 0, lhY: -0.36, lhZ: 0.43, lEl: 0, lWr: -16, lsUp: -4, lSide: -28, lFist: 0.45, lGrip: 0.3, rhX: -0.32, rhY: -0.4, rhZ: 0.02, rFist: 0.3 }],
      [20, { ...OPEN, hipYaw: -10, hipY: 0.01, spP: -8, hdP: -12, lhX: 0, lhY: -0.15, lhZ: 0.41, lEl: 0, lWr: -16, lsUp: 18, lSide: -28, lFist: 0.45, lGrip: 0.3, rhX: -0.36, rhY: -0.3, rhZ: 0.16, rFist: 0.2, lfP: 18, rfP: 28 }],
      [25, { ...OPEN, hipYaw: -18, hipY: -0.13, spP: 30, hdP: 18, lhX: -0.08, lhY: -0.33, lhZ: 0.44, lEl: 0, lWr: -16, lSide: -28, lFist: 0.45, lGrip: 0.3, rhX: -0.36, rhY: -0.36, rhZ: 0, rFist: 0.2 }],
      [32, { ...OPEN, hipYaw: -36, hipZ: 0.08, hipY: -0.08, spP: 30, hdP: -16, lhX: -0.2, lhY: -0.1, lhZ: 0.42, lEl: 0, lWr: -16, lsFw: 18, lSide: -28, lFist: 0.45, lGrip: 0.3, rhX: -0.46, rhY: -0.12, rhZ: -0.08, rEl: 0.7, rFist: 0.1, lfZ: 0.34, rfZ: -0.24, rfP: 52 }, 'in'],
      [38, { ...OPEN, hipYaw: -30, hipZ: 0.02, hipY: -0.07, spP: 10, hdP: 4, lhX: 0.28, lhY: -0.3, lhZ: 0.2, lFist: 0.2, rhX: -0.42, rhY: -0.06, rhZ: 0.1, rEl: 0.7, rFist: 0.1, lfZ: 0.3, rfZ: -0.2, rfP: 40 }],
      [LET_GO, { ...OPEN, hipYaw: -14, hipZ: -0.14, hipY: -0.04, rtP: -16, spP: 28, hdP: 30, lhX: 0.4, lhY: -0.1, lhZ: 0.34, lFist: 0.1, rhX: -0.24, rhY: -0.08, rhZ: 0.5, rFist: 0.1, lfY: 0.05, lfZ: 0.24, rfY: 0.03, rfZ: 0.06, rfP: 10 }, 'in'],
    ],
    steps: [[0, 0, 0]],
    way: [[0, 0.62, 0], [7, 0.84, 0], [25, 0.84, 0], [32, 0.54, 0], [38, 0.5, 0], [LET_GO, 0.7, 0]],
    grips: [{ hand: 'r', from: 3, to: 36, at: 'hand' }, { hand: 'l', from: 34, to: 47, at: 'push' }],
  },
  // steps in beside the other one, swings the leg past them and takes both of theirs away from under them
  reap: {
    fall: 0.42,
    by: [
      [0, {}],
      [7, { ...OPEN, hipYaw: -18, hipY: -0.06, hipZ: 0.05, spP: 8, lFist: 0.28, rFist: 0.28, lGrip: 0.22, rGrip: 0.22, lhX: 0.17, lhY: -0.12, lhZ: 0.44, rhX: -0.17, rhY: -0.1, rhZ: 0.44 }, 'out'],
      [16, { ...OPEN, hipYaw: 14, spYaw: -8, hipY: -0.12, hipZ: 0.1, spP: -2, hdP: 4, lFist: 0.28, rFist: 0.28, lGrip: 0.22, rGrip: 0.22, lhX: 0.2, lhY: -0.2, lhZ: 0.34, rhX: -0.17, rhY: -0.04, rhZ: 0.44, lfZ: 0.22, lfYaw: 16, rfZ: -0.28, rfP: 30 }],
      [25, { ...OPEN, hipYaw: 32, spYaw: -16, chYaw: -8, hipP: -10, hipY: -0.07, hipZ: 0.08, spP: -2, hdP: 4, lFist: 0.28, rFist: 0.28, lGrip: 0.22, rGrip: 0.22, lhX: 0.2, lhY: -0.24, lhZ: 0.32, rhX: -0.16, rhY: -0.06, rhZ: 0.46, rEl: 0.4, lfZ: 0.14, lfYaw: 22, lKn: 0.12, rfX: -0.12, rfY: 0.44, rfZ: 0.56, rfP: -4, rfYaw: 0 }, 'io'],
      [34, { ...OPEN, hipYaw: 32, spYaw: -10, chYaw: -5, hipP: 16, hipY: -0.12, hipZ: 0.12, spP: 22, hdP: 8, lFist: 0.28, rFist: 0.28, lGrip: 0.22, rGrip: 0.22, lhX: 0.2, lhY: -0.32, lhZ: 0.34, rhX: -0.24, rhY: -0.1, rhZ: 0.4, rEl: 0.8, lfZ: 0.14, lfYaw: 24, lKn: 0.14, rfX: -0.12, rfY: 0.22, rfZ: -0.02, rfP: 34, rfYaw: 0 }, 'in'],
      [LET_GO, { ...OPEN, hipYaw: 30, hipP: 44, hipY: -0.13, hipZ: 0.14, spP: 22, hdP: 24, lFist: 0.4, rFist: 0.3, lhX: 0.2, lhY: -0.34, lhZ: 0.42, rhX: -0.3, rhY: -0.14, rhZ: 0.36, rEl: 1, lfZ: 0.14, lfYaw: 26, lKn: 0.16, rfX: -0.12, rfY: 0.72, rfZ: -0.56, rfP: 74, rfYaw: 0 }, 'out'],
      [51, { ...OPEN, hipYaw: 16, hipP: 24, hipY: -0.13, hipZ: 0.12, spP: 22, hdP: 14, lFist: 0.4, rFist: 0.4, lhX: 0.26, lhY: -0.34, lhZ: 0.36, rhX: -0.2, rhY: -0.3, rhZ: 0.42, lfZ: 0.14, lfYaw: 20, rfX: -0.14, rfY: 0.3, rfZ: -0.42, rfP: 60 }],
      [65, {}],
    ],
    held: [
      [0, {}],
      [7, { ...OPEN, hipY: -0.05, hipYaw: -10, spP: 4, hdP: 0, lhX: 0.2, lhY: -0.18, lhZ: 0.34, rhX: -0.2, rhY: -0.18, rhZ: 0.34, lFist: 0.5, rFist: 0.5 }, 'out'],
      [16, { ...OPEN, hipY: -0.07, hipYaw: -4, hipZ: -0.08, hipP: -8, spP: -10, hipR: 6, spR: 8, hdP: 8, lhX: 0.36, lhY: -0.24, lhZ: 0.44, lEl: 0.1, rhX: -0.24, rhY: -0.1, rhZ: 0.36, lFist: 0.6, rFist: 0.6, lfY: 0.07, lfZ: 0.24, lfP: -16, rfZ: -0.2, rfP: 4 }],
      [25, { ...OPEN, hipY: -0.09, hipYaw: 0, hipZ: -0.12, hipP: -12, rtP: -12, spP: -6, spR: 8, hdP: 16, lhX: 0.44, lhY: -0.3, lhZ: 0.46, lEl: 0.1, rhX: -0.26, rhY: -0.02, rhZ: 0.4, lFist: 0.6, rFist: 0.6, lfY: 0.1, lfZ: 0.22, lfP: -20, rfZ: -0.1, rfP: -6 }],
      [34, { ...OPEN, hipY: -0.1, hipYaw: 0, hipZ: -0.08, rtP: -42, rtY: 0.03, spP: 14, hdP: 26, lhX: 0.5, lhY: -0.34, lhZ: 0.36, lEl: 0.2, rhX: -0.32, rhY: 0.02, rhZ: 0.4, lFist: 0.4, rFist: 0.4, lfY: 0.08, lfZ: 0.3, lfP: -10, rfY: 0.1, rfZ: 0.24, rfP: -10 }, 'in'],
      [LET_GO, { ...OPEN, hipY: -0.24, hipYaw: 0, hipZ: 0, rtP: -88, rtY: 0.06, spP: 22, hdP: 30, lhX: 0.46, lhY: 0.04, lhZ: 0.24, rhX: -0.46, rhY: 0.02, rhZ: 0.22, lEl: 0.7, rEl: 0.7, lFist: 0.1, rFist: 0.1, lfX: 0.14, lfY: 0.06, lfZ: 0.3, lfP: 0, rfX: -0.12, rfY: 0.16, rfZ: 0.36, rfP: 6 }, 'lin'],
    ],
    steps: [[0, 0, 0], [7, 0.02, 0.02], [17, 0.3, 0.24], [30, 0.34, 0.26], [LET_GO, 0.34, 0.24], [56, 0.12, 0.05], [65, 0, 0]],
    way: [[0, 0.62, 0], [7, 0.62, 0], [17, 0.64, -0.05], [28, 0.7, -0.06], [36, 0.74, -0.05], [LET_GO, 0.86, -0.02]],
    grips: [{ hand: 'l', from: 2, to: 33, at: 'sleeve' }, { hand: 'r', from: 2, to: 45, at: 'chest' }],
  },
  // takes hold of the shoulders and swings the other one all the way round, until the feet leave the ground
  whirl: {
    fall: 0,
    by: [
      [0, {}],
      [7, { ...OPEN, hipYaw: -10, hipY: -0.06, hipZ: 0.03, spP: 8, lFist: 0.28, rFist: 0.28, lGrip: 0.22, rGrip: 0.22, lhX: 0.17, lhY: -0.1, lhZ: 0.44, rhX: -0.17, rhY: -0.1, rhZ: 0.44 }, 'out'],
      [14, { ...OPEN, hipYaw: -12, spYaw: -6, hipY: -0.17, hipZ: -0.02, spP: 10, hdP: 0, hdYaw: 14, lFist: 0.28, rFist: 0.28, lGrip: 0.22, rGrip: 0.22, lhX: 0.17, lhY: -0.12, lhZ: 0.44, rhX: -0.17, rhY: -0.12, rhZ: 0.42, lfX: 0.18, lfZ: 0.18, rfX: -0.2, rfZ: -0.14 }],
      [24, { ...OPEN, hipYaw: 10, spYaw: 6, hipY: -0.15, hipZ: -0.13, hipP: -6, spP: -8, hdP: 0, hdYaw: 10, lFist: 0.28, rFist: 0.28, lGrip: 0.22, rGrip: 0.22, lhX: 0.17, lhY: -0.08, lhZ: 0.5, rhX: -0.17, rhY: -0.08, rhZ: 0.5, lfX: 0.18, lfZ: 0.1, lfYaw: 24, rfX: -0.18, rfZ: -0.06, rfYaw: -6, rfP: 14 }],
      [LET_GO, { ...OPEN, hipYaw: 12, spYaw: 8, hipY: -0.11, hipZ: -0.16, hipP: -8, spP: -12, hdP: -2, hdYaw: 6, lFist: 0.28, rFist: 0.28, lGrip: 0.22, rGrip: 0.22, lhX: 0.17, lhY: -0.04, lhZ: 0.54, rhX: -0.17, rhY: -0.04, rhZ: 0.54, lsFw: 12, rsFw: 12, lfX: 0.17, lfZ: 0.12, lfYaw: 24, rfX: -0.17, rfZ: -0.08, rfYaw: -6, rfP: 16 }],
      [51, { ...OPEN, hipYaw: 4, spYaw: 6, hipY: -0.12, hipZ: 0, spP: 12, hdP: 0, lFist: 0.1, rFist: 0.1, lhX: 0.3, lhY: -0.06, lhZ: 0.5, rhX: -0.3, rhY: -0.08, rhZ: 0.5, lfX: 0.17, lfZ: 0.16, rfX: -0.17, rfZ: -0.14, rfP: 24 }, 'out'],
      [65, {}],
    ],
    held: [
      [0, {}],
      [7, { ...OPEN, hipY: -0.05, hipYaw: -6, spP: 8, hdP: -4, lhX: 0.19, lhY: -0.16, lhZ: 0.36, rhX: -0.19, rhY: -0.16, rhZ: 0.36, lFist: 0.6, rFist: 0.6 }, 'out'],
      [14, { ...OPEN, hipY: -0.09, hipYaw: 0, spP: 16, hdP: -8, lhX: 0.19, lhY: -0.13, lhZ: 0.4, rhX: -0.19, rhY: -0.13, rhZ: 0.4, lFist: 0.7, rFist: 0.7, lfX: 0.14, rfX: -0.16, lfZ: 0.1, rfZ: -0.24, rfP: 34 }],
      [24, { ...OPEN, hipY: -0.03, hipYaw: 0, rtP: 24, rtR: 9, rtY: 0.05, spP: 4, hdP: -14, lhX: 0.18, lhY: -0.04, lhZ: 0.46, rhX: -0.18, rhY: -0.04, rhZ: 0.46, lsUp: 10, rsUp: 10, lFist: 0.8, rFist: 0.8, lfX: 0.12, lfZ: -0.06, lfY: 0.05, lfP: 40, rfX: -0.15, rfZ: -0.22, rfY: 0.08, rfP: 50 }],
      [34, { ...OPEN, hipY: 0, hipYaw: 0, rtP: 44, rtR: 12, rtY: 0.13, spP: -8, hdP: -20, lhX: 0.17, lhY: 0.03, lhZ: 0.5, rhX: -0.17, rhY: 0.03, rhZ: 0.5, lsUp: 14, rsUp: 14, lFist: 0.8, rFist: 0.8, lfX: 0.12, lfZ: -0.12, lfY: 0.03, lfP: 52, rfX: -0.17, rfZ: -0.22, rfY: 0.1, rfP: 56 }],
      [LET_GO, { ...OPEN, hipY: 0, hipYaw: 0, rtP: 52, rtR: 10, rtY: 0.2, spP: -14, hdP: -24, lhX: 0.17, lhY: 0.05, lhZ: 0.52, rhX: -0.17, rhY: 0.05, rhZ: 0.52, lsUp: 16, rsUp: 16, lFist: 0.6, rFist: 0.6, lfX: 0.16, lfZ: -0.14, lfY: 0.08, lfP: 54, rfX: -0.18, rfZ: -0.2, rfY: 0.02, rfP: 56 }],
    ],
    // both circle round their common centre of gravity; the way is worked out below
    steps: [[0, 0, 0]], way: [[0, 0.62, 0], [14, 0.62, 0], [26, 0.8, 0], [LET_GO, 0.96, 0]],
    grips: [{ hand: 'l', from: 2, to: 41, at: 'sleeve' }, { hand: 'r', from: 2, to: 41, at: 'sleeve' }],
  },
  // goes deep under the other one, straightens up with them above the head, waits a moment and hurls them away
  lift: {
    fall: 0.34,
    by: [
      [0, {}],
      [9, { ...OPEN, hipYaw: -8, hipY: -0.27, hipZ: 0.02, hipP: 12, spP: 24, hdP: -8, lFist: 0.35, rFist: 0.35, lhX: 0.19, lhY: -0.34, lhZ: 0.36, rhX: -0.19, rhY: -0.34, rhZ: 0.36, lEl: 0.5, rEl: 0.5, lfX: 0.18, lfZ: 0.18, rfX: -0.19, rfZ: -0.14, rfP: 12 }],
      [14, { ...OPEN, hipYaw: -4, hipY: -0.31, hipZ: 0.02, hipP: 12, spP: 20, hdP: -8, lFist: 0.4, rFist: 0.4, lhX: 0.19, lhY: -0.34, lhZ: 0.34, rhX: -0.19, rhY: -0.34, rhZ: 0.34, lEl: 0.5, rEl: 0.5, lfX: 0.18, lfZ: 0.18, rfX: -0.19, rfZ: -0.14 }],
      [23, { ...OPEN, hipYaw: 0, hipY: -0.1, hipZ: 0.03, hipP: 0, spP: -4, hdP: -16, lFist: 0.3, rFist: 0.3, lhX: 0.19, lhY: 0.06, lhZ: 0.36, rhX: -0.19, rhY: 0.06, rhZ: 0.36, lEl: 0.4, rEl: 0.4, lsUp: 12, rsUp: 12, lfX: 0.18, lfZ: 0.16, rfX: -0.19, rfZ: -0.12 }, 'in'],
      [33, { ...OPEN, hipYaw: 0, hipY: -0.03, hipZ: 0, hipP: -3, spP: -10, hdP: -26, lFist: 0.1, rFist: 0.1, lhX: 0.17, lhY: 0.52, lhZ: 0.16, rhX: -0.17, rhY: 0.52, rhZ: 0.12, lEl: 0.6, rEl: 0.6, lWr: -50, rWr: -50, lsUp: 26, rsUp: 26, lfX: 0.18, lfZ: 0.14, rfX: -0.19, rfZ: -0.12 }, 'out'],
      [39, { ...OPEN, hipYaw: -4, hipY: -0.11, hipZ: -0.05, hipP: -6, spP: -16, hdP: -24, lFist: 0.1, rFist: 0.1, lhX: 0.17, lhY: 0.5, lhZ: 0.1, rhX: -0.17, rhY: 0.5, rhZ: 0.06, lEl: 0.6, rEl: 0.6, lWr: -50, rWr: -50, lsUp: 24, rsUp: 24, lfX: 0.18, lfZ: 0.14, rfX: -0.19, rfZ: -0.16 }],
      [LET_GO, { ...OPEN, hipYaw: 6, hipY: -0.12, hipZ: 0.17, hipP: 10, spP: 22, hdP: -2, lFist: 0, rFist: 0, lhX: 0.19, lhY: 0.12, lhZ: 0.6, rhX: -0.18, rhY: 0.12, rhZ: 0.6, lEl: 0.4, rEl: 0.4, lWr: -50, rWr: -50, lsFw: 14, rsFw: 14, lfX: 0.18, lfZ: 0.36, rfX: -0.19, rfZ: -0.22, rfP: 38 }, 'in'],
      [51, { ...OPEN, hipYaw: 10, hipY: -0.2, hipZ: 0.2, hipP: 16, spP: 34, hdP: 4, lFist: 0.1, rFist: 0.1, lhX: 0.22, lhY: -0.3, lhZ: 0.5, rhX: -0.2, rhY: -0.32, rhZ: 0.5, lEl: 0.4, rEl: 0.4, lfX: 0.18, lfZ: 0.36, rfX: -0.19, rfZ: -0.24, rfP: 46 }, 'out'],
      [65, {}],
    ],
    held: [
      [0, {}],
      [9, { ...OPEN, hipY: -0.02, hipYaw: -8, spP: 14, hdP: 20, lhX: 0.28, lhY: -0.06, lhZ: 0.36, rhX: -0.28, rhY: -0.06, rhZ: 0.36, lFist: 0.2, rFist: 0.2 }, 'out'],
      [14, { ...OPEN, hipY: 0.01, hipYaw: -4, rtP: 5, spP: 20, hdP: 14, lhX: 0.34, lhY: -0.02, lhZ: 0.3, rhX: -0.34, rhY: 0, rhZ: 0.3, lFist: 0.1, rFist: 0.1, lfP: 30, rfP: 30 }],
      [23, { ...OPEN, hipY: 0, hipYaw: 0, rtP: -14, rtY: 0.46, spP: 12, hdP: 16, lhX: 0.44, lhY: 0, lhZ: 0.22, rhX: -0.44, rhY: 0.04, rhZ: 0.22, lEl: 0.8, rEl: 0.8, lFist: 0, rFist: 0, lfX: 0.14, lfY: 0.2, lfZ: 0.26, lfP: 20, rfX: -0.14, rfY: 0.06, rfZ: -0.12, rfP: 40 }, 'in'],
      [33, { ...OPEN, hipY: 0, hipYaw: 0, rtP: -80, rtY: 1.12, spP: -6, hdP: 6, lhX: 0.56, lhY: 0.06, lhZ: 0.06, rhX: -0.56, rhY: 0.08, rhZ: 0.04, lEl: 0.9, rEl: 0.9, lFist: 0, rFist: 0, lfX: 0.16, lfY: 0.3, lfZ: 0.34, lfP: 20, rfX: -0.14, rfY: 0.06, rfZ: 0, rfP: 30 }, 'out'],
      [39, { ...OPEN, hipY: 0, hipYaw: 0, rtP: -88, rtY: 1.13, spP: -8, hdP: 2, lhX: 0.56, lhY: 0.12, lhZ: 0, rhX: -0.56, rhY: 0.02, rhZ: 0.1, lEl: 0.9, rEl: 0.9, lFist: 0, rFist: 0, lfX: 0.16, lfY: 0.06, lfZ: 0.02, lfP: 30, rfX: -0.14, rfY: 0.32, rfZ: 0.36, rfP: 20 }],
      [LET_GO, { ...OPEN, hipY: -0.06, hipYaw: 0, rtP: -70, rtY: 0.74, spP: 16, hdP: 24, lhX: 0.46, lhY: 0.06, lhZ: 0.3, rhX: -0.46, rhY: 0.06, rhZ: 0.3, lEl: 0.8, rEl: 0.8, lFist: 0, rFist: 0, lfX: 0.15, lfY: 0.22, lfZ: 0.3, lfP: 20, rfX: -0.14, rfY: 0.18, rfZ: 0.24, rfP: 20 }, 'in'],
    ],
    steps: [[0, 0, 0], [12, 0.12, 0], [33, 0.12, 0], [LET_GO, 0.1, 0], [65, 0, 0]],
    way: [[0, 0.62, 0], [11, 0.5, 0], [23, 0.42, 0], [33, 0.2, 0], [39, 0.16, 0], [LET_GO, 0.66, 0]],
    grips: [{ hand: 'l', from: 5, to: 25, at: 'waist' }, { hand: 'r', from: 5, to: 25, at: 'waist' }, { hand: 'l', from: 27, to: 46, at: 'back' }, { hand: 'r', from: 27, to: 46, at: 'hips' }],
  },
  // pulls the other one up by the lapels, looks at them from very close by, and shows them the door with both hands
  shove: {
    fall: 0.06,
    by: [
      [0, {}],
      [7, { ...OPEN, hipYaw: -12, hipY: -0.05, hipZ: 0.04, spP: 8, lFist: 0.8, rFist: 0.8, lhX: 0.1, lhY: -0.14, lhZ: 0.44, rhX: -0.1, rhY: -0.14, rhZ: 0.44 }, 'out'],
      [16, { ...OPEN, hipYaw: -8, hipY: -0.02, hipZ: -0.02, spP: 2, hdP: 2, lFist: 0.95, rFist: 0.95, lhX: 0.11, lhY: -0.12, lhZ: 0.26, rhX: -0.11, rhY: -0.12, rhZ: 0.26, lEl: 0.6, rEl: 0.6, lsUp: 8, rsUp: 8 }],
      [25, { ...OPEN, hipYaw: -6, hipY: -0.03, hipZ: 0.05, spP: 9, hdP: -4, hdR: 5, lFist: 0.95, rFist: 0.95, lhX: 0.11, lhY: -0.12, lhZ: 0.26, rhX: -0.11, rhY: -0.12, rhZ: 0.26, lEl: 0.7, rEl: 0.7, lsUp: 10, rsUp: 10 }],
      [31, { ...OPEN, hipYaw: -8, hipY: -0.05, hipZ: 0.05, spP: 10, hdP: 2, hdR: -4, lFist: 0.8, rFist: 0.8, lhX: 0.11, lhY: -0.13, lhZ: 0.26, rhX: -0.11, rhY: -0.13, rhZ: 0.26, lEl: 0.6, rEl: 0.6 }],
      [37, { ...PALMS, hipYaw: -14, hipY: -0.17, hipZ: -0.12, spP: 2, hdP: 6, lhX: 0.14, lhY: -0.15, lhZ: 0.17, rhX: -0.14, rhY: -0.15, rhZ: 0.15, lsFw: -10, rsFw: -10, rfZ: -0.32, lfZ: 0.2 }],
      [LET_GO, { ...PALMS, hipYaw: -10, hipY: -0.16, hipZ: 0.24, spP: 18, hdP: 4, lhX: 0.13, lhY: -0.12, lhZ: 0.66, rhX: -0.13, rhY: -0.12, rhZ: 0.66, lsFw: 15, rsFw: 15, lfZ: 0.5, rfZ: -0.32, rfP: 40 }, 'in'],
      [50, { ...PALMS, hipYaw: -10, hipY: -0.18, hipZ: 0.27, spP: 23, hdP: 2, lhX: 0.16, lhY: -0.16, lhZ: 0.64, rhX: -0.16, rhY: -0.16, rhZ: 0.64, lsFw: 12, rsFw: 12, lfZ: 0.5, rfZ: -0.3, rfP: 46 }, 'out'],
      [65, {}],
    ],
    held: [
      [0, {}],
      [7, { ...OPEN, hipY: -0.03, hipYaw: -10, spP: 6, hdP: -2, lhX: 0.28, lhY: -0.12, lhZ: 0.3, rhX: -0.28, rhY: -0.12, rhZ: 0.3, lWr: -40, rWr: -40, lFist: 0, rFist: 0 }, 'out'],
      [16, { ...OPEN, hipY: 0.03, hipYaw: -8, hipZ: 0.05, spP: -6, hdP: -12, lsUp: 14, rsUp: 14, lhX: 0.34, lhY: -0.04, lhZ: 0.22, rhX: -0.34, rhY: -0.04, rhZ: 0.22, lWr: -50, rWr: -50, lFist: 0, rFist: 0, lfZ: 0.12, lfP: 34, rfZ: -0.12, rfP: 40 }],
      [25, { ...OPEN, hipY: 0.03, hipYaw: -10, hipZ: 0.04, spP: -12, hdP: -14, hdYaw: 22, hdR: -8, lsUp: 16, rsUp: 16, lhX: 0.36, lhY: 0.0, lhZ: 0.2, rhX: -0.36, rhY: 0.0, rhZ: 0.2, lWr: -50, rWr: -50, lFist: 0, rFist: 0, lfZ: 0.12, lfP: 36, rfZ: -0.12, rfP: 42 }],
      [33, { ...OPEN, hipY: 0.02, hipYaw: -10, hipZ: 0.02, spP: -8, hdP: -8, hdYaw: 6, lsUp: 12, rsUp: 12, lhX: 0.34, lhY: -0.04, lhZ: 0.24, rhX: -0.34, rhY: -0.04, rhZ: 0.24, lWr: -40, rWr: -40, lFist: 0, rFist: 0, lfZ: 0.12, lfP: 24, rfZ: -0.12, rfP: 30 }],
      [39, { ...OPEN, hipY: -0.06, hipYaw: -10, hipZ: -0.04, spP: 4, hdP: 2, lhX: 0.3, lhY: -0.1, lhZ: 0.3, rhX: -0.3, rhY: -0.1, rhZ: 0.3, lFist: 0, rFist: 0 }],
      [LET_GO, { ...OPEN, hipY: -0.05, hipYaw: -6, hipZ: -0.15, rtP: -16, spP: 28, hdP: 30, lsFw: 14, rsFw: 14, lhX: 0.24, lhY: -0.06, lhZ: 0.52, rhX: -0.24, rhY: -0.06, rhZ: 0.52, lFist: 0, rFist: 0, lfY: 0.05, lfZ: 0.24, rfY: 0.03, rfZ: 0.06, rfP: 10 }, 'in'],
    ],
    steps: [[0, 0, 0]],
    way: [[0, 0.62, 0], [7, 0.64, 0], [16, 0.53, 0], [33, 0.52, 0], [39, 0.56, 0], [LET_GO, 0.7, 0]],
    grips: [{ hand: 'l', from: 2, to: 34, at: 'chest' }, { hand: 'r', from: 2, to: 34, at: 'chest' }, { hand: 'l', from: 37, to: 47, at: 'push' }, { hand: 'r', from: 37, to: 47, at: 'push' }],
  },
};

/** Who throws how. */
const OWN: Record<string, ThrowId> = {
  trump: 'handshake', lindner: 'handshake', scholz: 'handshake', merkel: 'reap', putin: 'reap', weidel: 'reap', gysi: 'reap',
  habeck: 'whirl', baerbock: 'whirl', zelensky: 'whirl', soeder: 'lift', pistorius: 'lift', merz: 'lift', wagenknecht: 'shove', lauterbach: 'shove',
};
export const throwOf = (id: string): ThrowId => OWN[id] ?? 'shove';
export const THROW_IDS = Object.keys(THROWS) as ThrowId[];

const cache = new Map<string, Key[]>();
const act = (p: PosePatch): PosePatch => (Object.keys(p).length ? { ...NEUTRAL, ...p } : p);
function keys(id: ThrowId, held: boolean, stance: string): Key[] {
  const name = `${id}|${held}|${stance}`;
  let k = cache.get(name);
  if (!k) { k = (held ? THROWS[id].held : THROWS[id].by).map(([f, p, ease]) => ({ f, pose: patch(STANCES[stance], act(p)), ease })); cache.set(name, k); }
  return k;
}
/** Works both sides out before they are needed. */
export function prepareThrow(id: ThrowId, by: string, held: string): void { keys(id, false, by); keys(id, true, held); }

/** `t` frames after the hands have closed. */
export function throwPose(out: Pose, id: ThrowId, held: boolean, stance: string, t: number): Pose {
  sampleClip(out, keys(id, held, stance), t);
  if (id === 'whirl') { const a = swung(t); out[P.rtYaw] += held ? wrap(-a) : wrap(a); }
  // legs and arms of somebody in the air kick
  if (id === 'lift' && held && t > 18) { const k = Math.min(1, (t - 18) / 6), w = t * 0.62; out[P.lfZ] += 0.1 * k * Math.sin(w); out[P.rfZ] -= 0.1 * k * Math.sin(w); out[P.lhY] += 0.07 * k * Math.sin(w * 0.8); out[P.rhY] -= 0.07 * k * Math.sin(w * 0.8 + 0.6); }
  return out;
}
const wrap = (a: number) => a - 360 * Math.round(a / 360);
const D = Math.PI / 180, ease = (u: number) => u * u * (3 - 2 * u);
function along(way: Way[], t: number, out: { on: number; left: number }): void {
  let i = 1;
  while (i < way.length && t > way[i][0]) i++;
  const a = way[i - 1], b = way[Math.min(i, way.length - 1)], u = b[0] > a[0] ? ease(Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0])))) : 1;
  out.on = a[1] + (b[1] - a[1]) * u; out.left = a[2] + (b[2] - a[2]) * u;
}
/** Where a body is `t` frames after the hands have closed: metres ahead of the place of the thrower and to their left. */
export function throwWay(id: ThrowId, held: boolean, t: number, out: { on: number; left: number }): void {
  const w = THROWS[id];
  along(held ? w.way : w.steps, t, out);
  if (id !== 'whirl') return;
  const a = swung(t) * D, lean = 0.13 * ease(Math.max(0, Math.min(1, (t - 12) / 10))) * (1 - ease(Math.max(0, Math.min(1, (t - LET_GO) / 14)))), r = held ? out.on - lean : -lean;
  out.on = r * Math.cos(a); out.left = r * Math.sin(a);
}
/** How firmly the hand on this side holds what, 0..1. */
export function gripOf(id: ThrowId, hand: 'l' | 'r', t: number): { at: Hold; k: number } | null {
  let best: Grip | null = null, k = 0;
  for (const g of THROWS[id].grips) if (g.hand === hand) { const now = ease(Math.max(0, Math.min(1, (t - g.from) / 5))) * (1 - ease(Math.max(0, Math.min(1, (t - g.to) / 4)))); if (now > k) { k = now; best = g; } }
  return best && { at: best.at, k };
}
export const fallAfter = (id: ThrowId): number => THROWS[id].fall;
