import { bake, type Drawn, type Timing } from './kinetics';
import { onMotion } from './motion';
import { type Ease, type Key, P, patch, type Pose, POSE_SIZE, type PosePatch, sampleClip } from './pose';
import { basis, NEUTRAL, STANCES, type StanceId } from './stances';
import { onStand, STAND, stands } from './stands';
import { recordedStrike } from './strikes';

export { STANCES, type StanceId, type Timing };
type Spec = [frame: number, pose: PosePatch, ease?: Ease];
type ClipFn = (t: Timing) => Spec[];

const CROUCH: PosePatch = {
  ...NEUTRAL,
  hipY: -0.43, hipZ: -0.04, hipP: 10, hipYaw: -34, spP: 26, spYaw: 6, hdP: 0,
  lhX: 0.09, lhY: -0.06, lhZ: 0.32, lFist: 1, lWr: 0, rhX: -0.09, rhY: -0.08, rhZ: 0.22, rFist: 1,
  lfX: 0.13, lfZ: 0.26, lfYaw: 18, lKn: 0.35, rfX: -0.17, rfZ: -0.24, rfP: 42, rfYaw: -30, rKn: 0.3,
};
const AIR: PosePatch = {
  ...NEUTRAL,
  hipY: 0, spP: 16, hipP: 6, hdP: 8, lhX: 0.22, lhY: -0.1, lhZ: 0.3, rhX: -0.22, rhY: -0.12, rhZ: 0.22, lWr: 0, lFist: 1,
  lfX: 0.09, lfY: 0.4, lfZ: 0.14, lfP: 25, rfX: -0.11, rfY: 0.3, rfZ: -0.22, rfP: 35,
};
/** From here the hands settle on the body or on each other. */
const RAUTE: PosePatch = { spP: -1, lhX: 0.12, lhY: -0.36, lhZ: 0.24, rhX: -0.12, rhY: -0.36, rhZ: 0.24, lEl: 1, rEl: 1, lRoll: 32, rRoll: 32, lWr: 45, rWr: 45, lFist: 0.05, rFist: 0.05 };
const FOLD: PosePatch = { hipYaw: -24, spP: -5, hdP: 3, lhX: -0.12, lhY: -0.203, lhZ: 0.32, lEl: 0.25, lFist: 0.35, lRoll: 6, lWr: 27, rhX: 0.02, rhY: -0.313, rhZ: 0.23, rEl: 0.5, rFist: 0.55, rRoll: 95, rWr: 22 };
const CLASP: PosePatch = { spP: -1, lhX: 0.13, lhY: -0.42, lhZ: 0.24, lEl: 0.4, lRoll: -30, lFist: 0.25, rhX: -0.13, rhY: -0.41, rhZ: 0.27, rEl: 0.4, rRoll: -30, rFist: 0.15 };
const WRIST: PosePatch = { spP: -1, lhX: 0.08, lhY: -0.5, lhZ: 0.2, lEl: 0.5, lRoll: -50, lFist: 0.3, rhX: -0.12, rhY: -0.45, rhZ: 0.26, rEl: 0.5, rRoll: -50, rFist: 0.15 };
const HIPS: PosePatch = { spP: -3, lhX: 0.31, lhY: -0.44, lhZ: 0.02, lEl: 0.9, lRoll: -20, lWr: -30, lFist: 0.15, rhX: -0.31, rhY: -0.44, rhZ: 0.02, rEl: 0.9, rRoll: -20, rWr: -30, rFist: 0.15 };
const HIP: PosePatch = { spP: -2, lhX: 0.31, lhY: -0.44, lhZ: 0.02, lEl: 0.9, lRoll: -20, lWr: -30, lFist: 0.15 };
const WAIST: PosePatch = { spP: -1, rhX: -0.13, rhY: -0.37, rhZ: 0.25, rEl: 0.5, rRoll: -30, rFist: 0.3 };
const BACK: PosePatch = { spP: -4, lhX: 0.2, lhY: -0.47, lhZ: -0.2, lEl: 0, lRoll: -80, lFist: 0.3, rhX: -0.2, rhY: -0.47, rhZ: -0.22, rEl: 0, rRoll: -80, rFist: 0.3 };
const CUFF: PosePatch = { spP: -1, hdP: 6, lhX: 0.03, lhY: -0.35, lhZ: 0.28, lEl: 0.4, lRoll: -50, lFist: 0.4, rhX: -0.1, rhY: -0.3, rhZ: 0.36, rEl: 0.5, rRoll: -40, rFist: 0.3 };
const LYING: PosePatch = {
  ...NEUTRAL,
  rtP: -90, hipY: -0.815, hipP: 0, hipYaw: 0, spP: 4, spYaw: 0, hdP: -6, hdYaw: 25,
  lhX: 0.5, lhY: -0.18, lhZ: -0.05, lEl: 1, lFist: 0.3, lWr: 0, rhX: -0.42, rhY: -0.42, rhZ: -0.03, rEl: 1, rFist: 0.3,
  lfX: 0.15, lfY: -0.72, lfZ: -0.07, lfP: 24, lfYaw: 28, lKn: 0.1, rfX: -0.14, rfY: -0.5, rfZ: -0.06, rfP: 14, rfYaw: -16, rKn: 0.1,
};
const KNEEL: PosePatch = {
  ...NEUTRAL,
  hipY: -0.47, hipZ: -0.04, hipP: 6, hipYaw: -14, spP: 30, spYaw: 0, hdP: 34, lhX: 0.22, lhY: -0.52, lhZ: 0.24, lEl: 0.5, lFist: 0.3, lWr: 0, rhX: -0.22, rhY: -0.52, rhZ: 0.24, rEl: 0.5, rFist: 0.3,
  lfX: 0.12, lfY: 0.02, lfZ: -0.42, lfP: 72, lfYaw: 0, rfX: -0.12, rfY: 0.02, rfZ: -0.4, rfP: 72, rfYaw: 0,
};

const LOWER = [P.hipX, P.hipY, P.hipZ, P.hipP, P.hipYaw, P.hipR, P.lfX, P.lfZ, P.lfP, P.lfYaw, P.lKn, P.rfX, P.rfZ, P.rfP, P.rfYaw, P.rKn], MIDDLE = [P.spP, P.spYaw, P.spR], TOP = [P.hdP, P.hdYaw, P.hdR];
/**
 * Strength comes from the ground: hips and feet of a drawn blow run ahead, the chest follows, the hand arrives last and with the
 * frame in which it hits, the head comes round after it.
 */
function chain(keys: Key[], t: Timing): Key[] {
  const lead = Math.min(2.2, t.s * 0.17), out: Key[] = [], at = [new Float32Array(POSE_SIZE), new Float32Array(POSE_SIZE), new Float32Array(POSE_SIZE)];
  for (let f = 0; f <= t.T; f++) {
    const pose = sampleClip(new Float32Array(POSE_SIZE), keys, f);
    // at both ends the clip has to meet the stance
    const k = Math.min(1, f / Math.max(1, t.s * 0.4), (t.T - f) / Math.max(1, t.r * 0.4));
    sampleClip(at[0], keys, f + lead * k); sampleClip(at[1], keys, f + lead * 0.5 * k); sampleClip(at[2], keys, f - lead * 0.45 * k);
    for (const [n, list] of [LOWER, MIDDLE, TOP].entries()) for (const i of list) pose[i] = at[n][i];
    out.push({ f, pose, ease: 'lin' });
  }
  return out;
}

/**
 * A blow, drawn with the few poses that make it: gathered, loaded (a knee on its way up), the contact, how the body goes on after it,
 * and where a leg is drawn in to before it is put down. kinetics.ts makes the movement out of them.
 */
interface Blow {
  coil: PosePatch; load?: PosePatch; hit: PosePatch; on?: PosePatch; draw?: PosePatch;
  /** what the blow starts from and ends with, if that is not the stance */
  base?: PosePatch; end?: PosePatch;
  /** share of the startup after which the body is gathered */
  at?: number;
  /** 0..1: how much of its mass the body throws in */
  mass?: number;
}
/** When the wind-up ends. The blow itself takes four and a half frames at least, less would be a jump and not a movement. */
const windUp = (s: number, share = 0.55): number => Math.min(s * share, Math.max(s * 0.25, s - 4.5));
const atk = (coil: PosePatch, hit: PosePatch, on?: PosePatch, draw?: PosePatch): Blow => ({ coil, hit, on: on && { ...hit, ...on }, draw });

function beats(b: Blow, stance: Pose, t: Timing): Drawn[] {
  const pose = (p: PosePatch) => patch(stance, { ...b.base, ...p }), act = (p: PosePatch) => pose({ ...NEUTRAL, ...p }), at = b.at ? t.s * b.at : windUp(t.s), list: Drawn[] = [{ f: 0, pose: pose({}), beat: 'stance' }, { f: at, pose: act(b.coil), beat: 'coil' }];
  if (b.load) list.push({ f: at + (t.s - at) * 0.52, pose: act(b.load), beat: 'load' });
  list.push({ f: t.s, pose: act(b.hit), beat: 'hit' });
  if (b.on) list.push({ f: t.s + Math.max(2, t.a * 0.85), pose: act(b.on), beat: 'on' });
  if (b.draw) list.push({ f: t.s + t.a + t.r * 0.42, pose: act(b.draw), beat: 'draw' });
  list.push({ f: t.T, pose: pose(b.end ?? {}), beat: 'end' });
  return list;
}
const from = (base: PosePatch, fn: ClipFn): ClipFn => (t) => fn(t).map(([f, p, e]) => [f, { ...base, ...p }, e]);

/** closed fists, whatever the stance does with the hands */
const FISTS: PosePatch = { lWr: 0, rWr: 0, lFist: 1, rFist: 1 };
/**
 * The two straight punches. The push comes out of the rear foot, whose heel turns out, the pelvis turns by about ninety degrees with
 * the shoulder in front of the chin, and the other fist comes back to the cheek.
 */
const PUNCH_R: PosePatch = { ...FISTS, hipYaw: 32, spYaw: 18, chYaw: 8, hipZ: 0.15, hipY: -0.12, hipP: 5, spP: 13, spR: -3, rhX: 0, rhY: -0.04, rhZ: 0.75, rEl: 0.5, rRoll: 75, rsFw: 8, rsUp: 7, rfP: 48, rfYaw: -10, rfZ: -0.26, lfZ: 0.37, lKn: 0.1, lhX: 0.18, lhY: -0.06, lhZ: 0.06, lEl: 0, lsFw: 0, hdP: 10, hdYaw: -7, hdR: -5 };
const PUNCH_L: PosePatch = { ...FISTS, hipYaw: -54, spYaw: -13, chYaw: -5, hipZ: 0.1, hipY: -0.095, hipP: 5, spP: 9, spR: 2, lhX: 0, lhY: -0.035, lhZ: 0.73, lEl: 0.45, lRoll: 75, lsFw: 7, lsUp: 6, lfZ: 0.4, rfP: 28, rfZ: -0.27, rhX: -0.19, rhY: -0.05, rhZ: 0.07, rEl: 0, rsFw: 0, hdP: 10, hdYaw: 3, hdR: 3 };

const ATTACKS: Record<string, ClipFn | Blow> = {
  jab: { at: 0.32, mass: 0.2, coil: { ...FISTS, hipYaw: -33, spYaw: 2, hipZ: -0.025, hipY: -0.095, lhX: 0.11, lhY: -0.14, lhZ: 0.27, lEl: 0.1, lsFw: -10, rhX: -0.17, rhY: -0.02, rhZ: 0.15, rsFw: 4 }, hit: PUNCH_L },
  cross: { at: 0.4, mass: 0.45, coil: { ...FISTS, hipYaw: -56, spYaw: -7, chYaw: -6, hipZ: -0.045, hipY: -0.105, spP: 8, rhX: -0.2, rhY: -0.07, rhZ: 0.03, rEl: 0, rsFw: -10, lhX: 0.08, lhY: -0.07, lhZ: 0.42, rfP: 8, hdP: 5 }, hit: PUNCH_R },
  // the forearm folds up, the point of the elbow cuts across the jaw
  elbow: {
    at: 0.42, mass: 0.6,
    coil: { ...FISTS, hipYaw: -62, spYaw: -14, chYaw: -8, hipZ: -0.05, hipY: -0.13, spP: 10, rhX: -0.25, rhY: -0.03, rhZ: 0.04, rEl: 1, rsFw: -16, rsUp: 8, lhX: 0.09, lhY: -0.08, lhZ: 0.4, rfP: 10, lKn: 0.1 },
    // the fist stays in front of the chest while that comes round
    load: { ...FISTS, hipYaw: -11, spYaw: 5, chYaw: 1, hipZ: 0.06, hipY: -0.135, hipP: 2, spP: 11, spR: -2, rhX: 0.02, rhY: -0.1, rhZ: 0.17, rEl: 1.15, rRoll: 12, rsFw: -2, rsUp: 11, rfP: 31, lfZ: 0.38, lKn: 0.1, lhX: 0.14, lhY: -0.07, lhZ: 0.22, lEl: 0, hdP: 8, hdYaw: -10 },
    hit: { ...FISTS, hipYaw: 40, spYaw: 24, chYaw: 11, hipZ: 0.17, hipY: -0.14, hipP: 5, spP: 12, spR: -5, rhX: 0.13, rhY: -0.12, rhZ: 0.17, rEl: 1.3, rRoll: 25, rsFw: 12, rsUp: 14, rfP: 52, rfYaw: 0, rfZ: -0.24, lfZ: 0.42, lKn: 0.1, lhX: 0.19, lhY: -0.06, lhZ: 0.05, lEl: 0, lsFw: 0, hdP: 8, hdYaw: -14 },
    on: { ...FISTS, hipYaw: 48, spYaw: 29, chYaw: 13, hipZ: 0.19, hipY: -0.14, hipP: 5, spP: 15, spR: -8, rhX: 0.17, rhY: -0.14, rhZ: 0.13, rEl: 1.2, rRoll: 25, rsFw: 12, rsUp: 12, rfP: 56, rfYaw: 8, rfZ: -0.22, lfZ: 0.42, lKn: 0.1, lhX: 0.2, lhY: -0.08, lhZ: 0.02, lEl: 0, lsFw: 0, hdP: 8, hdYaw: -12 },
  },
  // sits down on the rear leg, then the whole body unwinds; the fist flies past and drags the shoulder after it
  hook: {
    at: 0.5, mass: 1,
    coil: { ...FISTS, hipYaw: -68, spYaw: -14, chYaw: -6, hipY: -0.17, hipZ: -0.09, hipX: -0.03, hipP: 6, spP: 14, spR: 5, rhX: -0.45, rhY: -0.2, rhZ: -0.08, rEl: 0.9, rsFw: -16, lhX: 0.05, lhY: -0.07, lhZ: 0.41, lsFw: 6, lfP: -5, rfP: 4, lKn: 0.1, rKn: 0.35, hdP: 4, hdYaw: 6 },
    hit: { ...FISTS, hipYaw: 25, spYaw: 12, chYaw: 4, hipZ: 0.15, hipY: -0.13, hipP: 5, spP: 12, spR: -6, rhX: 0.02, rhY: 0, rhZ: 0.62, rEl: 1, rRoll: 40, rsFw: 10, rsUp: 12, rfP: 52, rfYaw: -4, rfZ: -0.24, lfZ: 0.36, lhX: 0.19, lhY: -0.07, lhZ: 0.06, lEl: 0, lsFw: 0, hdP: 6, hdYaw: -8, hdR: -4 },
    on: { ...FISTS, hipYaw: 46, spYaw: 26, chYaw: 11, hipZ: 0.18, hipY: -0.14, hipP: 6, spP: 19, spR: -11, rhX: 0.23, rhY: -0.1, rhZ: 0.44, rEl: 0.9, rRoll: 40, rsFw: 12, rsUp: 6, rfP: 56, rfYaw: 6, rfZ: -0.21, lfZ: 0.36, lhX: 0.21, lhY: -0.15, lhZ: 0.03, lEl: 0, lsFw: 0, hdP: 10, hdYaw: 2, hdR: -8 },
  },
  // the knee first, then the heel goes through the opponent while the trunk lies back
  frontkick: {
    at: 0.42, mass: 0.5,
    coil: { ...FISTS, hipY: -0.03, hipP: -2, hipZ: -0.01, spP: 13, hdP: 4, lfX: 0.05, lfY: 0.62, lfZ: 0.3, lfP: 14, rfZ: -0.14, rfP: 4, rfYaw: -58, lhX: 0.17, lhY: -0.2, lhZ: 0.3, rhX: -0.2, rhY: -0.04, rhZ: 0.2 },
    hit: { ...FISTS, hipYaw: -50, hipY: -0.01, hipP: -26, hipZ: 0.14, spP: -8, hdP: 13, lfX: 0.02, lfY: 0.87, lfZ: 0.98, lfP: -14, lKn: 0, rfZ: -0.12, rfP: 12, rfYaw: -78, lhX: 0.36, lhY: -0.36, lhZ: 0.02, lEl: 0.6, lsFw: -8, rhX: -0.2, rhY: -0.07, rhZ: 0.24, rEl: 0.1 },
    draw: { ...FISTS, hipY: -0.03, hipP: -6, hipZ: 0.06, spP: 8, lfX: 0.05, lfY: 0.5, lfZ: 0.38, lfP: 16, rfZ: -0.13, rfYaw: -62, lhX: 0.22, lhY: -0.2, lhZ: 0.26, rhX: -0.2, rhY: -0.06, rhZ: 0.22 },
  },
  // turns on the ball of the standing foot until its heel points at the opponent; trunk and arms fall the other way as a counterweight
  roundhouse: {
    at: 0.32, mass: 1,
    coil: { ...FISTS, hipYaw: -60, spYaw: -15, chYaw: -6, hipY: -0.13, hipZ: 0.02, spP: 14, lfX: 0.07, lfZ: 0.24, lfYaw: 38, rhX: -0.27, rhY: -0.02, rhZ: 0.08, rsFw: -4, lhX: 0.03, lhY: -0.07, lhZ: 0.4, rfP: 34, rfZ: -0.32 },
    load: { ...FISTS, hipYaw: 26, hipR: -14, hipY: -0.03, hipZ: 0.08, spYaw: 12, spR: -8, spP: 8, lfX: 0.03, lfZ: 0.1, lfYaw: 82, lfP: 12, rfX: -0.3, rfY: 0.74, rfZ: 0.16, rfP: 42, rKn: -1.1, rhX: -0.29, rhY: -0.1, rhZ: 0.34, lhX: 0.13, lhY: -0.05, lhZ: 0.24, lEl: 0 },
    hit: { ...FISTS, hipY: 0, hipYaw: 88, hipR: -32, hipP: -3, hipZ: 0.17, spP: 3, spYaw: -24, spR: -20, hdP: -4, hdYaw: 10, hdR: -10, rfX: 0.05, rfY: 1.38, rfZ: 0.9, rfP: 48, rKn: -2.2, lfX: 0.02, lfZ: 0.05, lfYaw: 122, lfP: 18, rhX: -0.28, rhY: -0.17, rhZ: 0.5, rEl: 0.4, rsFw: -8, lhX: 0.18, lhY: -0.05, lhZ: 0.08, lEl: 0 },
    on: { ...FISTS, hipY: 0, hipYaw: 112, hipR: -30, hipP: -2, hipZ: 0.15, spP: 4, spYaw: -18, spR: -18, hdP: -2, hdYaw: 12, hdR: -8, rfX: 0.42, rfY: 1.26, rfZ: 0.74, rfP: 48, rKn: -2.1, lfX: 0.02, lfZ: 0.05, lfYaw: 134, lfP: 20, rhX: -0.28, rhY: -0.17, rhZ: 0.5, rEl: 0.4, rsFw: -10, lhX: 0.2, lhY: -0.08, lhZ: 0, lEl: 0 },
    draw: { ...FISTS, hipYaw: 34, hipR: -8, hipZ: 0.06, spYaw: 0, spR: -4, spP: 10, rfX: -0.22, rfY: 0.5, rfZ: 0.26, rfP: 28, rKn: -0.6, lfX: 0.05, lfZ: 0.1, lfYaw: 62, lfP: 6, lhX: 0.14, lhY: -0.1, lhZ: 0.28, rhX: -0.3, rhY: -0.2, rhZ: 0.12 },
  },
  crouchjab: { at: 0.32, mass: 0.2, base: CROUCH, coil: { hipYaw: -26, lhX: 0.12, lhY: -0.1, lhZ: 0.22, lsFw: -10, hipZ: -0.06 }, hit: { ...FISTS, hipYaw: -64, spYaw: -16, chYaw: -8, spP: 28, lhX: 0, lhY: 0, lhZ: 0.7, lEl: 0.45, lRoll: 75, lsFw: 7, lsUp: 6, hipZ: 0.05, lfZ: 0.3, rfP: 46, rhX: -0.13, rhY: -0.04, rhZ: 0.17, rsFw: -8 } },
  crouchkick: {
    at: 0.42, mass: 0.4, base: CROUCH,
    coil: { lfY: 0.2, lfZ: 0.28, lfP: 12, hipZ: -0.1, hipY: -0.45, spP: 30, rhX: -0.24, rhY: -0.36, rhZ: 0 },
    hit: { hipY: -0.5, hipZ: -0.16, hipP: -12, spP: 16, lfX: 0.03, lfY: 0.07, lfZ: 0.87, lfP: -10, lKn: 0, rhX: -0.3, rhY: -0.52, rhZ: -0.13, rFist: 0.1, rsFw: -8, lhX: 0.18, lhY: -0.07, lhZ: 0.28 },
    draw: { hipY: -0.46, hipZ: -0.1, spP: 26, lfX: 0.08, lfY: 0.16, lfZ: 0.42, lfP: 8, rhX: -0.24, rhY: -0.36, rhZ: 0 },
  },
  // sinks below the guard of the opponent and drives up out of both legs until only the toes touch the ground
  uppercut: {
    at: 0.46, mass: 1, base: CROUCH, end: { hipY: -0.075, spP: 9 },
    coil: { ...FISTS, hipY: -0.5, hipZ: -0.04, hipYaw: -64, spP: 32, spYaw: -14, chYaw: -8, rhX: -0.23, rhY: -0.55, rhZ: -0.03, rEl: 0.25, rRoll: -70, rsFw: -12, rsUp: -8, lhX: 0.08, lhY: -0.05, lhZ: 0.3 },
    hit: { ...FISTS, hipY: 0.03, hipP: -3, hipYaw: 36, hipZ: 0.15, spP: -5, spYaw: 25, chYaw: 11, hdP: -8, rhX: 0, rhY: 0.28, rhZ: 0.46, rEl: 0.1, rRoll: -80, rsUp: 12, rsFw: 6, rfP: 56, rfZ: -0.19, rfYaw: -6, lfP: 12, lhX: 0.24, lhY: -0.36, lhZ: 0.05, lsFw: -10 },
    on: { ...FISTS, hipY: 0.07, hipP: -9, hipYaw: 52, hipZ: 0.13, spP: -19, spYaw: 32, chYaw: 15, hdP: -20, rhX: 0.05, rhY: 0.46, rhZ: 0.23, rEl: 0.1, rRoll: -80, rsUp: 12, rsFw: 6, rfP: 61, rfZ: -0.17, rfYaw: 4, lfP: 19, lhX: 0.29, lhY: -0.43, lhZ: -0.07, lsFw: -14 },
  },
  // the rear leg swings round the outside, the body turns with it on the ball of the other foot and comes out in front again
  sweep: from(CROUCH, (t) => {
    // the ball of the left foot stays below the hips, around which the body turns: with the foot beside them it would have to run round in a circle and scrape
    const pivot = (yaw: number, heel: number): PosePatch => {
      const h = (yaw * Math.PI) / 180, p = (heel * Math.PI) / 180, back = 0.13 * Math.cos(p) - 0.1 * Math.sin(p);
      return { lfX: -back * Math.sin(h), lfZ: CROUCH.hipZ! - back * Math.cos(h), lfYaw: yaw, lfP: heel, lKn: 0.3 };
    };
    // the toes of the leg that swings point where its knee does
    const low: PosePatch = { hipY: -0.52, spP: 28, spYaw: -18, ...pivot(50, 34), rfYaw: 20, lhX: 0.32, lhY: -0.3, lhZ: 0.16, lFist: 0.3, lEl: 0.7, rhX: -0.36, rhY: -0.26, rhZ: 0.06, rEl: 0.8 };
    return [
      [0, {}],
      [t.s * 0.42, { hipY: -0.5, hipYaw: -52, spP: 32, ...pivot(18, 10), rfX: -0.34, rfY: 0.05, rfZ: -0.36, rfP: 26, rfYaw: -8, lhX: 0.2, lhY: -0.22, lhZ: 0.26, rhX: -0.24, rhY: -0.2, rhZ: 0.1 }, 'out'],
      [t.s * 0.72, { ...low, hipYaw: 8, ...pivot(20, 34), rfX: -0.68, rfY: 0.07, rfZ: 0.24, rfP: 26, rKn: -1 }, 'lin'],
      [t.s, { ...low, hipYaw: 62, rfX: 0.0, rfY: 0.06, rfZ: 0.98, rfP: 30, rKn: -1.5 }, 'lin'],
      [t.s + t.a, { ...low, hipYaw: 74, rtYaw: 62, rfX: 0.06, rfY: 0.06, rfZ: 0.94, rfP: 30, rKn: -1.5 }, 'lin'],
      [t.s + t.a + t.r * 0.42, { ...low, hipYaw: 20, spYaw: 0, rtYaw: 290, ...pivot(14, 24), rfX: -0.2, rfY: 0.07, rfZ: 0.36, rfP: 20, rfYaw: 0, rKn: 0 }, 'lin'],
      // the right foot comes down before the left one is set in front again
      [t.s + t.a + t.r * 0.64, { hipY: -0.46, rtYaw: 356, ...pivot(18, 14), rfZ: -0.2 }, 'out'],
      [t.T, { rtYaw: 360 }],
    ];
  }),
  airpunch: from(AIR, (t) => [
    [0, {}],
    [windUp(t.s), { rhX: -0.26, rhY: 0.04, rhZ: 0.06, hipYaw: -50, spP: 2 }, 'out'],
    [t.s, { rhX: 0.0, rhY: -0.34, rhZ: 0.6, hipYaw: 24, spYaw: 20, spP: 34, rEl: 0.5, rRoll: 60, rFist: 1, lfY: 0.5, rfZ: -0.3 }, 'in'],
    [t.T, { rhX: 0.0, rhY: -0.36, rhZ: 0.56, hipYaw: 26, spYaw: 20, spP: 34, rEl: 0.5, rRoll: 60, rFist: 1 }],
  ]),
  airkick: from(AIR, (t) => [
    [0, {}],
    [windUp(t.s), { rfY: 0.55, rfZ: 0.1, rfP: 10 }, 'out'],
    [t.s, { hipYaw: 30, hipP: -10, spP: 14, spYaw: -10, rfX: 0.0, rfY: 0.34, rfZ: 0.82, rfP: 8, lfX: 0.12, lfY: 0.62, lfZ: 0.02, lfP: 40, rhX: -0.36, rhY: -0.3, rhZ: -0.02 }, 'in'],
    [t.T, { hipYaw: 30, hipP: -8, spP: 14, spYaw: -10, rfX: 0.0, rfY: 0.32, rfZ: 0.8, rfP: 8, lfX: 0.12, lfY: 0.6, lfZ: 0.02, lfP: 40, rhX: -0.36, rhY: -0.3, rhZ: -0.02 }],
  ]),
  grab: atk({ lhX: 0.24, rhX: -0.24, lhZ: 0.24, lWr: 0, lFist: 0, rFist: 0 }, { hipYaw: -8, spYaw: 0, spP: 20, hipZ: 0.12, lhX: 0.15, lhY: -0.12, lhZ: 0.6, rhX: -0.15, rhY: -0.12, rhZ: 0.6, lEl: 0.6, rEl: 0.6, lRoll: 40, rRoll: 40, lWr: 0, lFist: 0.45, rFist: 0.45 }),
  // takes hold, goes down under the weight, lifts and hurls: the arms only stretch once the other one flies
  throw: (t) => {
    const grip: PosePatch = { lWr: 0, lFist: 0.75, rFist: 0.75, lEl: 0.5, rEl: 0.5 };
    return [
      [0, { ...grip, hipYaw: -8, spYaw: 0, spP: 8, hipZ: 0.03, lhX: 0.16, lhY: -0.1, lhZ: 0.42, rhX: -0.16, rhY: -0.1, rhZ: 0.42 }],
      [t.s * 0.42, { ...grip, hipYaw: -20, spYaw: -4, hipY: -0.2, hipZ: -0.07, spP: 5, lhX: 0.17, lhY: -0.2, lhZ: 0.36, rhX: -0.17, rhY: -0.2, rhZ: 0.36, lfZ: 0.32, rfZ: -0.32 }],
      [t.s * 0.8, { ...grip, hipYaw: -26, spYaw: -10, hipY: -0.02, hipZ: -0.05, spP: -6, hdP: 0, lhX: 0.17, lhY: 0.02, lhZ: 0.38, rhX: -0.17, rhY: 0.0, rhZ: 0.36, lfZ: 0.32, rfZ: -0.32, rfP: 24 }],
      [t.s, { ...grip, hipYaw: 4, spYaw: 6, hipY: -0.1, hipZ: 0.03, spP: 9, lhX: 0.16, lhY: -0.05, lhZ: 0.46, rhX: -0.15, rhY: -0.06, rhZ: 0.46, lfZ: 0.34, rfZ: -0.32, rfP: 34 }, 'in'],
      [t.s + 7, { hipYaw: 30, spYaw: 20, hipY: -0.16, hipZ: 0.2, spP: 27, hdP: 2, lhX: 0.17, lhY: -0.18, lhZ: 0.62, rhX: -0.02, rhY: -0.16, rhZ: 0.7, lEl: 0.5, rEl: 0.5, lWr: 0, lFist: 0.1, rFist: 0.1, lfZ: 0.36, rfZ: -0.34, rfP: 46, rfYaw: -24 }, 'out'],
      [t.s + t.r * 0.55, { hipYaw: 28, spYaw: 16, hipY: -0.15, hipZ: 0.17, spP: 23, lhX: 0.17, lhY: -0.24, lhZ: 0.52, rhX: -0.04, rhY: -0.24, rhZ: 0.56, lWr: 0, lFist: 0.2, rFist: 0.2, lfZ: 0.36, rfP: 40, rfYaw: -24 }],
      [t.T, {}],
    ];
  },
  // it begins in the middle of a guard: by way of the stance the hips would go forward for one picture and back again
  counter: (t) => [
    [0, { hipYaw: -58, hipZ: -0.08, hipY: -0.12, spP: 2, lhX: 0.02, lhY: 0.0, lhZ: 0.46, lEl: 0.3, lRoll: -20, lWr: -62, lFist: 0, rhX: -0.2, rhY: -0.34, rhZ: 0.06, rEl: 0.35, rRoll: -60, rFist: 0, hdP: 2 }],
    [t.s + t.a, { hipYaw: -60, hipZ: -0.09, hipY: -0.13, spP: 1, lhX: 0.03, lhY: 0.02, lhZ: 0.45, lEl: 0.3, lRoll: -20, lWr: -62, lFist: 0, rhX: -0.2, rhY: -0.34, rhZ: 0.05, rEl: 0.35, rRoll: -60, rFist: 0, hdP: 2 }],
    [t.T, {}],
  ],
  palm: {
    at: 0.42, mass: 0.7,
    coil: { hipYaw: -62, spYaw: -12, hipY: -0.16, hipZ: -0.04, spP: 6, rhX: -0.26, rhY: -0.34, rhZ: -0.03, rRoll: -50, rFist: 0, rsFw: -14, lhX: 0.02, lhY: -0.02, lhZ: 0.42, lWr: -50, lFist: 0 },
    hit: { hipYaw: 36, hipY: -0.2, hipZ: 0.25, spP: 15, spYaw: 25, chYaw: 9, rhX: 0, rhY: -0.1, rhZ: 0.71, rEl: 0.3, rRoll: -20, rWr: -72, rFist: 0, rsFw: 8, lhX: 0.22, lhY: -0.4, lhZ: 0, lWr: 0, lFist: 1, lsFw: -12, lfZ: 0.5, lKn: 0.1, rfP: 42, rfYaw: -16, rfZ: -0.35 },
  },
  // ---------------------------------------------------------------- specials
  cast: atk(
    { hipYaw: -66, spYaw: -20, hipY: -0.15, lhX: -0.2, lhY: -0.36, lhZ: 0.1, rhX: -0.28, rhY: -0.4, rhZ: 0.02, lFist: 0.1, rFist: 0.1, lWr: -20, rWr: -20 },
    { hipYaw: 10, spYaw: 4, hipY: -0.16, hipZ: 0.16, spP: 16, lhX: 0.09, lhY: -0.1, lhZ: 0.6, rhX: -0.07, rhY: -0.12, rhZ: 0.62, lEl: 0.4, rEl: 0.4, lRoll: -20, rRoll: -20, lWr: -68, rWr: -68, lFist: 0, rFist: 0, lfZ: 0.42, rfP: 35 },
  ),
  raute: (t) => [
    [0, {}],
    [t.s * 0.55, { hipYaw: -12, hipY: -0.03, spP: -2, spYaw: 0, hdP: 4, lhX: 0.12, lhY: -0.36, lhZ: 0.27, rhX: -0.12, rhY: -0.36, rhZ: 0.27, lEl: 1, rEl: 1, lRoll: 32, rRoll: 32, lWr: 45, rWr: 45, lFist: 0.05, rFist: 0.05 }, 'out'],
    [t.s * 0.8, { hipYaw: -12, hipY: -0.05, spP: -4, spYaw: 0, hdP: 6, lhX: 0.12, lhY: -0.33, lhZ: 0.24, rhX: -0.12, rhY: -0.33, rhZ: 0.24, lEl: 1, rEl: 1, lRoll: 32, rRoll: 32, lWr: 45, rWr: 45, lFist: 0.05, rFist: 0.05 }],
    [t.s, { hipYaw: -4, hipY: -0.13, hipZ: 0.14, spP: 14, spYaw: 0, lhX: 0.08, lhY: -0.2, lhZ: 0.58, rhX: -0.08, rhY: -0.2, rhZ: 0.58, lEl: 0.6, rEl: 0.6, lWr: -45, rWr: -45, lFist: 0.05, rFist: 0.05, rfP: 32 }, 'in'],
    [t.s + t.a + t.r * 0.3, { hipYaw: -4, hipY: -0.13, hipZ: 0.14, spP: 13, spYaw: 0, lhX: 0.09, lhY: -0.2, lhZ: 0.56, rhX: -0.09, rhY: -0.2, rhZ: 0.56, lEl: 0.6, rEl: 0.6, lWr: -45, rWr: -45, lFist: 0.05, rFist: 0.05, rfP: 32 }],
    [t.T, {}],
  ],
  point: atk(
    { hipYaw: -50, spYaw: -14, rhX: -0.3, rhY: 0.12, rhZ: 0.0, rEl: 0.5, rFist: 2, lWr: 0, lFist: 1, spP: 0 },
    { hipYaw: 22, spYaw: 20, hipZ: 0.14, spP: 14, hdP: 4, rhX: 0.02, rhY: 0.02, rhZ: 0.7, rEl: 0.3, rRoll: 40, rFist: 2, lhX: 0.2, lhY: -0.3, lhZ: 0.12, lWr: 0, lFist: 1, rfP: 38, rfYaw: -20 },
  ),
  shout: atk(
    { hipYaw: -30, spP: -14, hdP: -16, lhX: 0.2, lhY: -0.3, lhZ: 0.12, rhX: -0.2, rhY: -0.3, rhZ: 0.12, lWr: 0 },
    { hipYaw: -8, spYaw: 0, spP: 24, hipZ: 0.14, hdP: 0, lhX: 0.13, lhY: 0.06, lhZ: 0.24, rhX: -0.13, rhY: 0.06, rhZ: 0.24, lEl: 0.7, rEl: 0.7, lFist: 0.15, rFist: 0.15, lWr: 0, rfP: 30 },
  ),
  toss: atk(
    { hipYaw: -72, spYaw: -22, spP: -8, rhX: -0.32, rhY: 0.16, rhZ: -0.16, rEl: 0.8, rFist: 1, lhX: 0.04, lhY: 0.0, lhZ: 0.46, lWr: 0 },
    { hipYaw: 34, spYaw: 26, spP: 22, hipZ: 0.14, rhX: 0.02, rhY: -0.04, rhZ: 0.7, rEl: 0.4, rRoll: 60, rWr: 30, rFist: 1, rfP: 45, rfYaw: -12, lhX: 0.2, lhY: -0.3, lhZ: 0.06, lWr: 0 },
    // only now the fingers open: a stretched arm with an open hand would look like something else
    { rhX: 0.14, rhY: -0.3, rhZ: 0.56, rWr: 25, rFist: 0.12, spP: 28 },
  ),
  lowcast: atk(
    { hipY: -0.2, hipYaw: -64, spP: 20, rhX: -0.34, rhY: -0.42, rhZ: -0.24, rFist: 0.2, lWr: 0 },
    { hipY: -0.36, hipZ: 0.1, hipYaw: 20, spP: 46, spYaw: 20, hdP: 4, rhX: 0.0, rhY: -0.62, rhZ: 0.5, rEl: 0.4, rFist: 0.05, lfZ: 0.4, lKn: 0.2, rfP: 50, rfZ: -0.38, lhX: 0.24, lhY: -0.32, lhZ: 0.1, lWr: 0 },
  ),
  summon: (t) => [
    [0, {}],
    [t.s * 0.6, { hipYaw: -30, spP: -10, hdP: -14, hipY: -0.03, rhX: -0.21, rhY: 0.1, rhZ: 0.22, rEl: 0.2, rFist: 2, rWr: 0, lhX: 0.24, lhY: -0.4, lhZ: 0.1, lWr: 0, lFist: 0.6 }, 'out'],
    [t.s, { hipYaw: -30, spP: -12, hdP: -16, hipY: -0.02, rhX: -0.22, rhY: 0.15, rhZ: 0.22, rEl: 0.2, rFist: 2, rWr: 0, lhX: 0.24, lhY: -0.4, lhZ: 0.1, lWr: 0, lFist: 0.6 }],
    [t.s + t.a + 4, { hipYaw: 10, spYaw: 14, spP: 26, hipY: -0.18, rhX: -0.04, rhY: -0.42, rhZ: 0.46, rEl: 0.3, rFist: 1, lhX: 0.24, lhY: -0.36, lhZ: 0.02, lWr: 0, lFist: 1 }, 'in'],
    [t.s + t.a + t.r * 0.5, { hipYaw: 10, spYaw: 14, spP: 24, hipY: -0.16, rhX: -0.04, rhY: -0.42, rhZ: 0.44, rEl: 0.3, rFist: 1, lhX: 0.24, lhY: -0.36, lhZ: 0.02, lWr: 0, lFist: 1 }],
    [t.T, {}],
  ],
  slam: (t) => [
    [0, {}],
    [t.s * 0.35, { hipYaw: -58, spYaw: -10, hipY: -0.16, lhX: -0.1, lhY: -0.3, lhZ: 0.16, rhX: -0.28, rhY: -0.36, rhZ: 0.02, lWr: 0, lFist: 1, rFist: 1 }, 'out'],
    [t.s * 0.72, { hipYaw: -26, hipP: -8, hipY: 0.0, spP: -22, hdP: -8, lhX: 0.03, lhY: 0.36, lhZ: 0.04, rhX: -0.05, rhY: 0.32, rhZ: -0.1, lEl: 0.7, rEl: 0.7, lWr: 0, lFist: 1, rFist: 1, rfP: 30 }, 'out'],
    [t.s, { hipYaw: 4, spYaw: 6, hipY: -0.26, hipZ: 0.2, spP: 44, hdP: 6, lhX: 0.06, lhY: -0.3, lhZ: 0.56, rhX: -0.04, rhY: -0.34, rhZ: 0.42, lEl: 0.4, rEl: 0.4, lWr: 0, lFist: 1, rFist: 1, lfZ: 0.46, lKn: 0.2, rfP: 46, rfZ: -0.36 }, 'in'],
    [t.s + t.a + t.r * 0.4, { hipYaw: 4, spYaw: 6, hipY: -0.27, hipZ: 0.2, spP: 46, hdP: 4, lhX: 0.06, lhY: -0.31, lhZ: 0.55, rhX: -0.04, rhY: -0.35, rhZ: 0.41, lEl: 0.4, rEl: 0.4, lWr: 0, lFist: 1, rFist: 1, lfZ: 0.46, lKn: 0.2, rfP: 46, rfZ: -0.36 }],
    [t.T, {}],
  ],
  swing: atk(
    { hipYaw: -84, spYaw: -30, hipY: -0.12, lhX: -0.32, lhY: -0.14, lhZ: 0.12, rhX: -0.44, rhY: -0.12, rhZ: -0.06, lEl: 0.7, rEl: 0.8, lWr: 0, lFist: 1, rFist: 1 },
    { hipYaw: 22, spYaw: 20, hipZ: 0.14, hipY: -0.14, spP: 14, lhX: 0.14, lhY: -0.16, lhZ: 0.52, rhX: 0.0, rhY: -0.14, rhZ: 0.6, lEl: 0.5, rEl: 0.6, lWr: 0, lFist: 1, rFist: 1, rfP: 42, rfYaw: -12 },
    { hipYaw: 58, spYaw: 38, lhX: 0.42, lhZ: 0.2, rhX: 0.34, rhZ: 0.38 },
  ),
  // both hands on a club: far back, low through the ball, up over the shoulder
  golf: atk(
    { hipYaw: -96, spYaw: -34, hipY: -0.08, spP: 16, spR: -8, hdP: 18, hdYaw: -30, lhX: -0.3, lhY: 0.1, lhZ: -0.12, rhX: -0.36, rhY: 0.08, rhZ: -0.2, lEl: 0.7, rEl: 0.9, lWr: 0, lFist: 1, rFist: 1 },
    { hipYaw: -34, spYaw: 6, hipY: -0.08, hipZ: 0.1, spP: 16, spR: 14, hdP: 14, hdYaw: -20, lhX: 0.02, lhY: -0.4, lhZ: 0.36, rhX: -0.04, rhY: -0.44, rhZ: 0.3, lEl: 0.5, rEl: 0.3, lWr: 0, lFist: 1, rFist: 1, rfP: 30, rfYaw: -30 },
    { hipYaw: 20, spYaw: 34, spP: -4, lhX: 0.24, lhY: 0.24, lhZ: 0.14, rhX: 0.12, rhY: 0.22, rhZ: 0.06, lEl: 0.7, rEl: 0.9, rfP: 48 },
  ),
  slapshot: atk(
    { hipYaw: -84, spYaw: -30, hipY: -0.14, spP: 24, hdP: 16, hdYaw: -24, lhX: -0.26, lhY: -0.02, lhZ: 0.0, rhX: -0.36, rhY: 0.0, rhZ: -0.14, lEl: 0.6, rEl: 0.8, lWr: 0, lFist: 1, rFist: 1 },
    { hipYaw: -20, spYaw: 14, hipY: -0.17, hipZ: 0.14, spP: 28, spR: 10, hdP: 8, hdYaw: -10, lhX: 0.06, lhY: -0.36, lhZ: 0.42, rhX: 0.0, rhY: -0.46, rhZ: 0.34, lEl: 0.5, rEl: 0.3, lWr: 0, lFist: 1, rFist: 1, lfZ: 0.4, rfP: 36, rfYaw: -24 },
    { hipYaw: 16, spYaw: 30, lhX: 0.2, lhY: -0.12, lhZ: 0.46, rhX: 0.12, rhY: -0.2, rhZ: 0.44, rfP: 44 },
  ),
  rush: (t) => [
    [0, {}],
    [t.s * 0.5, { hipY: -0.2, hipYaw: -56, spP: 26, rhX: -0.26, rhY: -0.3, rhZ: -0.06, lWr: 0, lFist: 1, rfP: 46 }, 'out'],
    [t.s, { ...PUNCH_R, hipZ: 0.18, hipY: -0.18, spP: 24, lfZ: 0.46, rfZ: -0.42 }, 'in'],
    ...flurry(t, 7),
    [t.T, {}],
  ],
  coalition: (t) => [
    [0, {}],
    [t.s * 0.5, { hipY: -0.12, hipYaw: -20, spP: -4, lhX: 0.3, lhY: -0.1, lhZ: 0.26, rhX: -0.3, rhY: -0.1, rhZ: 0.24, lWr: 0, lFist: 0, rFist: 0 }, 'out'],
    [t.s, { ...PUNCH_R, hipZ: 0.16, spP: 20 }, 'in'],
    ...flurry(t, 7),
    [t.T, {}],
  ],
  lunge: {
    mass: 1,
    coil: { hipY: -0.21, hipYaw: -68, spYaw: -18, chYaw: -8, hipZ: -0.05, spP: 16, rhX: -0.28, rhY: -0.2, rhZ: -0.12, rsFw: -16, lhX: 0.02, lhY: -0.02, lhZ: 0.44, lWr: -40, lFist: 0, rKn: 0.3 },
    hit: { ...PUNCH_R, hipY: -0.24, hipZ: 0.28, spP: 21, lfZ: 0.58, lKn: 0.1, rfZ: -0.42, rfP: 50 },
  },
  shoulder: atk(
    { hipY: -0.2, hipYaw: -60, spP: 22, lhX: 0.02, lhY: -0.24, lhZ: 0.16, lWr: 0, lFist: 1, rfP: 40 },
    { hipY: -0.2, hipYaw: -92, spYaw: -10, spP: 16, spR: 14, hipZ: 0.26, hdP: 12, lhX: -0.1, lhY: -0.32, lhZ: 0.22, lEl: 1.4, lWr: 0, lFist: 1, rhX: -0.2, rhY: -0.26, rhZ: 0.12, lfZ: 0.5, rfZ: -0.4, rfP: 48 },
  ),
  rising: (t) => [
    [0, {}],
    [t.s * 0.6, { hipY: -0.34, spP: 32, hipYaw: -56, rhX: -0.18, rhY: -0.5, rhZ: 0.0, rRoll: -70, rFist: 1, lWr: 0, lFist: 1 }, 'out'],
    [t.s + 1, { hipY: 0.02, hipYaw: 30, spP: -12, spYaw: 26, hdP: -20, rhX: 0.02, rhY: 0.42, rhZ: 0.34, rEl: 0.1, rRoll: -80, rFist: 1, lhX: 0.2, lhY: -0.36, lhZ: 0.06, lWr: 0, rfY: 0.1, rfZ: -0.2, rfP: 50, lfY: 0.45, lfZ: 0.24, lfP: 30 }, 'in'],
    [t.s + t.a + t.r * 0.35, { hipY: 0.02, hipYaw: 26, spP: -10, spYaw: 22, hdP: -14, rtYaw: 130, rhX: 0.02, rhY: 0.44, rhZ: 0.24, rEl: 0.1, rRoll: -80, rFist: 1, lhX: 0.26, lhY: -0.4, lhZ: 0.04, lWr: 0, rfY: 0.16, rfZ: -0.16, rfP: 45, lfY: 0.38, lfZ: 0.18, lfP: 30 }, 'lin'],
    [t.T - 7, { hipY: -0.1, rtYaw: 330, spP: 14, lfY: 0.1, rfY: 0.05, lhX: 0.2, rhX: -0.2 }, 'lin'],
    [t.T, { rtYaw: 360 }, 'out'],
  ],
  spin: (t) => {
    const n = Math.max(1, Math.round((t.a - 1) / 9));
    const ext: PosePatch = { hipY: -0.03, hipYaw: 0, spP: 6, spYaw: 0, spR: 8, rfX: -0.12, rfY: 1.0, rfZ: 0.72, rfP: 40, rKn: -1.5, lfX: 0.0, lfZ: 0.0, lfYaw: 0, lfP: 24, lhX: 0.5, lhY: -0.12, lhZ: 0.05, rhX: -0.5, rhY: -0.1, rhZ: 0.05, lEl: 0.8, rEl: 0.8, lWr: 0, lFist: 0.2, rFist: 0.2 };
    return [
      [0, {}],
      [t.s * 0.6, { rtYaw: -50, hipY: -0.16, spP: 16, lhX: -0.1, lhZ: 0.2, rhX: -0.3, lWr: 0 }, 'out'],
      [t.s, { ...ext, rtYaw: 0 }, 'in'],
      [t.s + t.a, { ...ext, rtYaw: 360 * n }, 'lin'],
      // the leg is drawn in before it is put down
      [t.s + t.a + Math.max(4, t.r * 0.24), { ...ext, rtYaw: 360 * n + 16, hipYaw: -16, spP: 14, rfX: -0.24, rfY: 0.46, rfZ: 0.24, rfP: 26, rKn: -0.5, lhX: 0.4, rhX: -0.4 }, 'out'],
      [t.s + t.a + Math.max(9, t.r * 0.56), { rtYaw: 360 * n + 12, hipY: -0.16, spP: 18, lWr: 0, lhX: 0.3, rhX: -0.3 }, 'io'],
      [t.T, { rtYaw: 360 * n }],
    ];
  },
  // knees drawn up on the way there, then both legs reach for the shoulders of the opponent; the arms keep the balance to the sides
  stomp: from(AIR, (t) => [
    [0, { ...CROUCH }],
    [t.s * 0.3, { ...CROUCH, hipY: -0.36, spP: 30, lhX: 0.24, lhY: -0.42, lhZ: -0.12, rhX: -0.24, rhY: -0.42, rhZ: -0.14, lFist: 0.4, rFist: 0.4 }, 'out'],
    [t.s * 0.72, { hipY: 0, lfX: 0.12, lfY: 0.5, rfX: -0.12, rfY: 0.47, rfZ: 0.06, lfZ: 0.16, lfP: 10, rfP: 14, lhX: 0.46, lhY: -0.1, rhX: -0.46, rhY: -0.1, lhZ: 0.16, rhZ: 0.12, lEl: 0.5, rEl: 0.5, lFist: 0.3, rFist: 0.3, spP: 26 }, 'out'],
    [t.s * 1.1, { hipY: 0, lfX: 0.14, lfY: 0.16, lfZ: 0.18, lfP: -4, rfX: -0.14, rfY: 0.15, rfZ: 0.12, rfP: -4, spP: 18, hdP: 18, lhX: 0.5, lhY: -0.18, rhX: -0.5, rhY: -0.18, lhZ: 0.08, rhZ: 0.06, lEl: 0.5, rEl: 0.5, lFist: 0.3, rFist: 0.3 }],
    [t.s * 1.5, { hipY: 0, lfX: 0.13, lfY: 0.03, lfZ: 0.14, lfP: -2, rfX: -0.13, rfY: 0.02, rfZ: 0.04, rfP: -2, spP: 14, hdP: 14, lhX: 0.48, lhY: -0.2, rhX: -0.48, rhY: -0.2, lhZ: 0.08, rhZ: 0.06, lEl: 0.5, rEl: 0.5, lFist: 0.3, rFist: 0.3 }],
    [t.T, { hipY: -0.05, lfY: 0, rfY: 0, lfZ: 0.2, rfZ: -0.1, lfP: 0, rfP: 0 }],
  ]),
  // from the shoulders of the opponent into the air again, counted from the moment of landing on them
  bounce: from(AIR, (t) => [
    [0, { hipY: 0, hipZ: -0.05, lfX: 0.14, lfY: 0.05, lfZ: 0.12, lfP: 0, rfX: -0.14, rfY: 0.05, rfZ: 0.04, rfP: 0, spP: 30, hdP: 10, lhX: 0.46, lhY: -0.3, rhX: -0.46, rhY: -0.3, lhZ: -0.04, rhZ: -0.06, lEl: 0.5, rEl: 0.5, lFist: 0.3, rFist: 0.3 }],
    [5, { hipY: 0, lfX: 0.1, lfY: -0.04, lfZ: -0.04, lfP: 50, rfX: -0.1, rfY: -0.04, rfZ: -0.1, rfP: 54, spP: 4, hdP: 0, lhX: 0.4, lhY: 0.02, rhX: -0.4, rhY: 0.02, lhZ: 0.24, rhZ: 0.24, lEl: 0.4, rEl: 0.4, lFist: 0.3, rFist: 0.3 }, 'out'],
    [14, { hipY: 0, lfX: 0.12, lfY: 0.46, lfZ: 0.12, lfP: 20, rfX: -0.12, rfY: 0.34, rfZ: -0.12, rfP: 40, spP: 24, hdP: 12, lhX: 0.42, lhY: -0.1, rhX: -0.42, rhY: -0.12, lhZ: 0.2, rhZ: 0.14, lEl: 0.5, rEl: 0.5, lFist: 0.3, rFist: 0.3 }, 'io'],
    [t.T - t.s, { hipY: -0.05, lfY: 0, rfY: 0, lfZ: 0.2, rfZ: -0.1, lfP: 0, rfP: 0 }],
  ]),
  vanish: (t) => [
    [0, {}],
    [t.s * 0.35, { hipY: -0.2, hipYaw: -20, spP: 22, hdP: 24, lhX: 0.12, lhY: -0.2, lhZ: 0.18, rhX: -0.12, rhY: -0.2, rhZ: 0.18, lWr: 0, lFist: 0 }, 'out'],
    [t.s * 0.66, { hipYaw: -70, spYaw: -20, hipY: -0.18, rhX: -0.4, rhY: -0.1, rhZ: -0.06, rEl: 0.8, lWr: 0, lFist: 1 }],
    [t.s, { ...PUNCH_R, rhY: 0.0, rEl: 0.9, hipZ: 0.16 }, 'in'],
    [t.s + t.a + t.r * 0.25, { ...PUNCH_R, hipYaw: 46, spYaw: 34, rhX: 0.2, rhZ: 0.5, rEl: 0.9, hipZ: 0.16 }, 'out'],
    [t.T, {}],
  ],
  drink: (t) => [
    [0, {}],
    [t.s * 0.4, { ...STAND, rhX: -0.14, rhY: -0.3, rhZ: 0.36, rEl: 0.3, rRoll: -10, rFist: 0.9 }, 'out'],
    [t.s * 0.75, { ...STAND, spP: -12, hdP: -24, rhX: -0.05, rhY: 0.02, rhZ: 0.24, rEl: 0.75, rRoll: -10, rFist: 0.9 }],
    [t.s + t.a, { ...STAND, spP: -16, hdP: -32, rhX: -0.05, rhY: 0.08, rhZ: 0.22, rEl: 0.85, rRoll: -10, rFist: 0.9 }],
    [t.s + t.a + t.r * 0.5, { ...STAND, rhX: -0.3, rhY: 0.0, rhZ: 0.34, rEl: 0.5, rRoll: -10, rFist: 0.9, hdP: 6 }],
    [t.T, {}],
  ],
  powerup: (t) => [
    [0, {}],
    [t.s * 0.6, { hipY: -0.2, hipYaw: -14, spP: 34, spYaw: 0, hdP: 26, lhX: 0.1, lhY: -0.36, lhZ: 0.24, rhX: -0.1, rhY: -0.36, rhZ: 0.24, lEl: 0.7, rEl: 0.7, lWr: 0, lFist: 1 }, 'out'],
    [t.s, { hipY: -0.1, hipYaw: -10, spP: -20, spYaw: 0, hdP: -20, lhX: 0.46, lhY: -0.3, lhZ: 0.06, rhX: -0.46, rhY: -0.3, rhZ: 0.06, lEl: 0.7, rEl: 0.7, lRoll: -50, rRoll: -50, lWr: 0, lFist: 0.4, rFist: 0.4 }, 'in'],
    [t.s + t.a + t.r * 0.4, { hipY: -0.1, hipYaw: -10, spP: -18, spYaw: 0, hdP: -18, lhX: 0.47, lhY: -0.29, lhZ: 0.06, rhX: -0.47, rhY: -0.29, rhZ: 0.06, lEl: 0.7, rEl: 0.7, lRoll: -50, rRoll: -50, lWr: 0, lFist: 0.4, rFist: 0.4 }],
    [t.T, {}],
  ],
  // fury of a boss: gathers itself, lifts a knee and stamps so hard that the ground answers
  fury: (t) => {
    const coil: PosePatch = { hipY: -0.2, hipYaw: -12, spP: 36, spYaw: 0, hdP: 30, lhX: 0.09, lhY: -0.3, lhZ: 0.24, rhX: -0.09, rhY: -0.3, rhZ: 0.24, lEl: 0.7, rEl: 0.7, lWr: 0, lFist: 1, rFist: 1 };
    const burst: PosePatch = { hipY: -0.16, hipYaw: -6, hipZ: 0.05, spP: 4, spYaw: 0, hdP: -14, lhX: 0.5, lhY: -0.4, lhZ: 0.14, rhX: -0.5, rhY: -0.4, rhZ: 0.14, lEl: 0.8, rEl: 0.8, lRoll: 20, rRoll: 20, lWr: 0, lFist: 1, rFist: 1, lfX: 0.17, lfZ: 0.24, rfX: -0.2, rfZ: -0.16, rfP: 0, rfYaw: -30, lKn: 0.3, rKn: 0.3 };
    return [
      [0, {}],
      [t.s * 0.3, coil, 'out'],
      [t.s * 0.4, { ...coil, spR: 3 }], [t.s * 0.48, { ...coil, spR: -3 }], [t.s * 0.56, { ...coil, spR: 2, hipY: -0.18 }],
      [t.s * 0.82, { ...burst, hipY: 0, spP: -22, hdP: -30, rfY: 0.44, rfZ: 0.12, rfP: 10, rfYaw: -20, lhX: 0.44, lhY: 0.1, rhX: -0.44, rhY: 0.1 }, 'out'],
      [t.s, burst, 'in'],
      [t.s + t.a, { ...burst, hipY: -0.19, spP: 8 }, 'out'],
      [t.s + t.a + t.r * 0.4, { ...burst, hipY: -0.14, hdP: -8 }],
      [t.T, {}],
    ];
  },
};

/** Pictures between the blows of an ultimate, see characters/ultimates.ts: the body gives another push for each of them. */
const PULSE = 14;
/**
 * What the body does while the effect of an ultimate rages: it lets go a little and leans into every further blow, the last one gets
 * everything that is left. `hold` is the pose of the first blow, `ease` the one between two blows, `last` the final effort.
 */
function channel(t: Timing, hold: PosePatch, ease: PosePatch, last: PosePatch, drop: PosePatch = {}): Spec[] {
  const at = (n: number) => t.s + PULSE * n;
  return [
    [t.s, hold, 'in'], [t.s + 5, { ...hold, ...drop }, 'out'],
    [at(1) - 5, ease, 'io'], [at(1), hold, 'in'], [at(2) - 5, ease, 'io'], [at(2), hold, 'in'],
    [at(3) - 7, { ...ease, hipY: (ease.hipY ?? -0.075) - 0.05 }, 'io'], [at(3), last, 'in'], [at(3) + 6, { ...last, ...drop }, 'out'], [t.s + t.a + t.r * 0.3, last, 'io'],
    [t.T, {}, 'io'],
  ];
}
const OPEN: PosePatch = { lWr: 0, rWr: 0, lFist: 0.08, rFist: 0.08 }, CLOSED: PosePatch = { lWr: 0, rWr: 0, lFist: 1, rFist: 1 };

/** The eight ultimates of the effect lab, named as there. Their preparation is long: each part of it has to be a movement of its own. */
const GREAT: Record<string, ClipFn> = {
  // lifts six columns out of the ground with both arms and pushes what the gate has gathered at the opponent
  torDerEinheit: (t) => {
    const push: PosePatch = { ...OPEN, hipY: -0.19, hipZ: 0.2, hipYaw: -14, spYaw: 4, spP: 22, hdP: 4, lhX: 0.13, lhY: -0.135, lhZ: 0.62, rhX: -0.11, rhY: -0.15, rhZ: 0.63, lEl: 0.45, rEl: 0.45, lRoll: -20, rRoll: -20, lWr: -66, rWr: -66, lfZ: 0.48, rfZ: -0.36, rfP: 42, rfYaw: -28 };
    return [
      [0, {}],
      [t.s * 0.1, { ...OPEN, hipY: -0.19, hipYaw: -22, spYaw: 0, spP: 24, hdP: 12, lhX: 0.23, lhY: -0.5, lhZ: 0.26, rhX: -0.23, rhY: -0.5, rhZ: 0.24, lEl: 0.5, rEl: 0.5, lRoll: 80, rRoll: 80, lfX: 0.15, lfZ: 0.24, rfX: -0.18, rfZ: -0.24 }, 'io'],
      [t.s * 0.2, { ...OPEN, lFist: 0.55, rFist: 0.55, hipY: -0.33, hipYaw: -20, spYaw: 0, spP: 36, hdP: 8, lhX: 0.24, lhY: -0.62, lhZ: 0.3, rhX: -0.24, rhY: -0.62, rhZ: 0.28, lEl: 0.4, rEl: 0.4, lRoll: 90, rRoll: 90, lKn: 0.25, rKn: 0.3, lfX: 0.17, lfZ: 0.25, rfX: -0.2, rfZ: -0.25, rfP: 24 }, 'io'],
      // the weight resists before it comes
      [t.s * 0.32, { ...OPEN, lFist: 0.6, rFist: 0.6, hipY: -0.29, hipYaw: -20, spYaw: 0, spP: 28, hdP: 2, lhX: 0.25, lhY: -0.52, lhZ: 0.33, rhX: -0.25, rhY: -0.52, rhZ: 0.31, lEl: 0.4, rEl: 0.4, lRoll: 90, rRoll: 90, lKn: 0.25, rKn: 0.3, lfX: 0.17, lfZ: 0.25, rfX: -0.2, rfZ: -0.25, rfP: 20 }, 'io'],
      [t.s * 0.64, { ...OPEN, hipY: -0.03, hipP: -6, hipYaw: -20, spYaw: 0, spP: -10, hdP: -14, lhX: 0.3, lhY: 0.08, lhZ: 0.36, rhX: -0.3, rhY: 0.08, rhZ: 0.34, lEl: 0.35, rEl: 0.35, lRoll: 75, rRoll: 75, lWr: -30, rWr: -30, lfX: 0.17, lfZ: 0.25, rfX: -0.2, rfZ: -0.25, rfP: 14 }, 'io'],
      [t.s * 0.87, { ...OPEN, hipY: -0.02, hipP: -8, hipZ: -0.06, hipYaw: -24, spYaw: 0, spP: -16, hdP: -8, lhX: 0.27, lhY: 0.13, lhZ: 0.2, rhX: -0.27, rhY: 0.13, rhZ: 0.17, lEl: 0.5, rEl: 0.5, lWr: -40, rWr: -40, lfX: 0.15, lfZ: 0.24, lfP: 8, rfX: -0.19, rfZ: -0.28, rfP: 20 }, 'out'],
      ...channel(t, push, { ...push, hipZ: 0.12, spP: 14, lhZ: 0.52, rhZ: 0.52, lhY: -0.13, rhY: -0.145 }, { ...push, hipZ: 0.27, hipY: -0.24, spP: 30, lfZ: 0.56, lhY: -0.165, rhY: -0.18, rfP: 50 }, { hipZ: 0.24, spP: 26 }),
    ];
  },
  // folds itself up, opens the arms like wings and beats them forward
  bundesadler: (t) => {
    const beat: PosePatch = { ...OPEN, hipY: -0.17, hipZ: 0.17, hipYaw: -10, spYaw: 0, spP: 26, hdP: 2, lhX: 0.36, lhY: -0.16, lhZ: 0.5, rhX: -0.36, rhY: -0.18, rhZ: 0.5, lEl: 0.75, rEl: 0.75, lRoll: -30, rRoll: -30, lWr: -48, rWr: -48, lfX: 0.12, lfZ: 0.42, rfX: -0.16, rfZ: -0.34, rfP: 40, rfYaw: -26 };
    const wings: PosePatch = { ...OPEN, hipY: -0.02, hipP: -5, hipYaw: -14, spYaw: 0, spP: -15, hdP: -14, lhX: 0.56, lhY: 0.05, lhZ: 0.02, rhX: -0.56, rhY: 0.05, rhZ: 0.0, lEl: 0.55, rEl: 0.55, lWr: 26, rWr: 26, lfX: 0.15, lfZ: 0.22, lfP: 12, rfX: -0.17, rfZ: -0.24, rfP: 24 };
    return [
      [0, {}],
      [t.s * 0.24, { hipY: -0.26, hipYaw: -14, spYaw: 0, spP: 38, hdP: 34, lhX: 0.09, lhY: -0.2, lhZ: 0.26, rhX: -0.09, rhY: -0.23, rhZ: 0.25, lEl: 0.25, rEl: 0.25, lWr: 0, lFist: 0.7, rFist: 0.7, lfX: 0.15, lfZ: 0.22, rfX: -0.17, rfZ: -0.24, rfP: 24 }, 'io'],
      [t.s * 0.4, { hipY: -0.28, hipYaw: -14, spYaw: 0, spP: 40, hdP: 36, lhX: 0.09, lhY: -0.19, lhZ: 0.25, rhX: -0.09, rhY: -0.22, rhZ: 0.24, lEl: 0.25, rEl: 0.25, lWr: 0, lFist: 0.9, rFist: 0.9, lfX: 0.15, lfZ: 0.22, rfX: -0.17, rfZ: -0.24, rfP: 24 }],
      [t.s * 0.6, { ...wings, hipY: -0.1, spP: -4, lhY: -0.3, rhY: -0.3, lhX: 0.5, rhX: -0.5, lWr: 0, rWr: 0 }, 'io'],
      [t.s * 0.82, wings, 'io'], [t.s * 0.88, { ...wings, spP: -18, lhZ: -0.06, rhZ: -0.08 }],
      ...channel(t, beat, { ...wings, hipY: -0.1, hipZ: 0.08, spP: 2, lhY: -0.02, rhY: -0.04, lhZ: 0.2, rhZ: 0.18, hdP: 0, lfZ: 0.42, rfZ: -0.34, rfP: 30 }, { ...beat, hipZ: 0.23, hipY: -0.22, spP: 32, lhX: 0.24, rhX: -0.24, lhZ: 0.58, rhZ: 0.58, lfZ: 0.5, rfP: 48 }, { spP: 30, lhY: -0.24, rhY: -0.26 }),
    ];
  },
  // asks for the floor with a raised finger, then every stroke of the hand calls votes down on the opponent
  misstrauensvotum: (t) => {
    const down: PosePatch = { hipY: -0.15, hipZ: 0.15, hipYaw: 14, spYaw: 16, spP: 22, hdP: 4, rhX: -0.02, rhY: -0.14, rhZ: 0.64, rEl: 0.4, rRoll: 30, rWr: 0, rFist: 2, lhX: 0.22, lhY: -0.4, lhZ: 0.06, lEl: 0.6, lWr: 0, lFist: 0.8, lfZ: 0.42, rfZ: -0.33, rfP: 40, rfYaw: -20 };
    const up: PosePatch = { hipY: -0.03, hipYaw: -34, spYaw: -4, spP: -8, hdP: -8, rhX: -0.35, rhY: 0.24, rhZ: 0.13, rEl: 0.6, rRoll: -30, rWr: 0, rFist: 2, lhX: 0.23, lhY: -0.43, lhZ: 0.1, lEl: 0.6, lWr: 0, lFist: 0.6 };
    return [
      [0, {}],
      [t.s * 0.16, { ...up, hipY: -0.1, spP: 8, hdP: 4, rhY: -0.2, rhZ: 0.24 }, 'io'],
      [t.s * 0.34, up, 'out'],
      // looks round the house and insists
      [t.s * 0.46, { ...up, hdYaw: 16, hipX: 0.02, rhY: 0.21 }, 'io'], [t.s * 0.6, { ...up, hdYaw: -22, hipX: -0.02, rhY: 0.27 }, 'io'],
      [t.s * 0.72, { ...up, hipY: -0.02, rhY: 0.29, spP: -10 }, 'io'], [t.s * 0.88, { ...up, hipYaw: -52, spYaw: -14, hipY: -0.06, spP: -14, hdP: 0, rhX: -0.38, rhY: 0.24, rhZ: 0.02, rEl: 0.7, rfP: 24 }, 'out'],
      ...channel(t, down, { ...down, hipYaw: -16, spYaw: -2, hipZ: 0.08, spP: 4, rhX: -0.32, rhY: 0.2, rhZ: 0.24, rEl: 0.55 }, { ...down, hipYaw: 26, spYaw: 24, hipZ: 0.22, hipY: -0.21, spP: 31, rhY: -0.24, rhZ: 0.62, lfZ: 0.5, rfP: 50 }, { rhY: -0.22, spP: 27 }),
    ];
  },
  // both fists into the ground, again and again until the benches fly
  bundestagsbeben: (t) => {
    const wide: PosePatch = { lfX: 0.2, lfZ: 0.22, lfYaw: 14, lKn: 0.4, rfX: -0.22, rfZ: -0.22, rfYaw: -34, rKn: 0.45 };
    const slam: PosePatch = { ...CLOSED, ...wide, hipY: -0.5, hipZ: -0.08, hipP: 24, hipYaw: -12, spYaw: 0, spP: 58, hdP: 2, lhX: 0.12, lhY: -0.6, lhZ: 0.22, rhX: -0.12, rhY: -0.6, rhZ: 0.22, lEl: 0.45, rEl: 0.45, rfP: 42 };
    const high: PosePatch = { ...CLOSED, ...wide, hipY: 0, hipP: -8, hipYaw: -12, spYaw: 0, spP: -20, hdP: -12, lhX: 0.13, lhY: 0.31, lhZ: 0.1, rhX: -0.13, rhY: 0.31, rhZ: 0.08, lEl: 0.65, rEl: 0.65, lfP: 16, rfP: 26 };
    return [
      [0, {}],
      [t.s * 0.24, { ...CLOSED, ...wide, hipY: -0.27, hipYaw: -14, spYaw: 0, spP: 32, hdP: 14, lhX: 0.2, lhY: -0.44, lhZ: 0.2, rhX: -0.2, rhY: -0.44, rhZ: 0.18, lEl: 0.55, rEl: 0.55, rfP: 24 }, 'io'],
      [t.s * 0.4, { ...CLOSED, ...wide, hipY: -0.31, hipYaw: -14, spYaw: 0, spP: 35, hdP: 12, lhX: 0.2, lhY: -0.45, lhZ: 0.18, rhX: -0.2, rhY: -0.45, rhZ: 0.16, lEl: 0.55, rEl: 0.55, rfP: 26 }, 'io'],
      [t.s * 0.72, high, 'io'], [t.s * 0.85, { ...high, hipY: 0.02, spP: -24, lhY: 0.33, rhY: 0.33, lhZ: 0.02, rhZ: 0, lfP: 24, rfP: 34 }, 'out'],
      ...channel(t, slam, { ...slam, hipY: -0.33, hipP: 8, spP: 20, hdP: -2, lhY: -0.12, rhY: -0.12, lhZ: 0.34, rhZ: 0.34, rfP: 30 }, { ...slam, hipY: -0.54, spP: 62 }, { hipY: -0.53 }),
    ];
  },
  // scoops up what lies on the ground, swings it round and keeps stirring until it whirls by itself
  sondervermoegen: (t) => {
    const cast: PosePatch = { ...OPEN, hipY: -0.13, hipZ: 0.14, hipYaw: 18, spYaw: 18, spP: 16, hdP: 2, rhX: -0.02, rhY: 0.02, rhZ: 0.58, rEl: 0.45, rRoll: -20, rWr: -30, lhX: 0.28, lhY: -0.3, lhZ: 0.24, lEl: 0.6, lfZ: 0.4, rfZ: -0.32, rfP: 40, rfYaw: -20 };
    // one round of the stirring hand above the shoulder
    const stir = (a: number): PosePatch => ({ ...OPEN, rFist: 2, hipY: -0.08, hipX: 0.025 * Math.cos(a), hipZ: 0.08 + 0.025 * Math.sin(a), hipYaw: -10 + 9 * Math.cos(a), spYaw: 2 + 6 * Math.cos(a), spP: 6 + 6 * Math.sin(a), spR: -5 * Math.cos(a), hdP: -4, rhX: -0.2 + 0.13 * Math.cos(a), rhY: 0.15, rhZ: 0.32 + 0.12 * Math.sin(a), rEl: 0.5, lhX: 0.3, lhY: -0.28, lhZ: 0.26, lEl: 0.6, lfZ: 0.38, rfZ: -0.3, rfP: 26 });
    const out: Spec[] = [
      [0, {}],
      [t.s * 0.22, { ...OPEN, hipY: -0.32, hipYaw: -34, spYaw: -8, spP: 40, hdP: 14, lhX: 0.12, lhY: -0.62, lhZ: 0.32, rhX: -0.22, rhY: -0.62, rhZ: 0.24, lEl: 0.4, rEl: 0.4, lKn: 0.25, rKn: 0.3, lfX: 0.15, rfX: -0.18, rfP: 24 }, 'io'],
      [t.s * 0.36, { ...OPEN, lFist: 0.4, rFist: 0.4, hipY: -0.3, hipYaw: -46, spYaw: -14, spP: 34, hdP: 10, lhX: 0.02, lhY: -0.5, lhZ: 0.38, rhX: -0.28, rhY: -0.48, rhZ: 0.22, lEl: 0.4, rEl: 0.4, lKn: 0.25, rKn: 0.3, lfX: 0.15, rfX: -0.18, rfP: 26 }, 'io'],
      [t.s * 0.56, { ...OPEN, hipY: -0.12, hipYaw: 14, spYaw: 16, spP: 8, hdP: -2, lhX: 0.42, lhY: -0.2, lhZ: 0.2, rhX: 0.1, rhY: -0.16, rhZ: 0.48, lEl: 0.6, rEl: 0.6, lfZ: 0.34, rfP: 32, rfYaw: -24 }, 'io'],
      [t.s * 0.82, { ...OPEN, hipY: -0.13, hipYaw: -64, spYaw: -20, spP: -4, hdP: 0, lhX: -0.02, lhY: -0.1, lhZ: 0.42, rhX: -0.4, rhY: 0.0, rhZ: -0.02, lEl: 0.5, rEl: 0.75, lfZ: 0.34, rfP: 22 }, 'io'],
      [t.s, cast, 'in'],
    ];
    for (let i = 0; i <= 12; i++) out.push([t.s + 7 + i * 2.4, stir(-Math.PI / 2 + (i / 12) * Math.PI * 4), i ? 'lin' : 'io']);
    const pull: PosePatch = { ...cast, hipYaw: 30, spYaw: 24, spP: 30, hipY: -0.2, rhX: 0.04, rhY: -0.34, rhZ: 0.5, rFist: 1, rWr: 0, lfZ: 0.46, rfP: 48 };
    out.push([t.s + PULSE * 3, pull, 'in'], [t.s + t.a + t.r * 0.3, { ...pull, spP: 26 }, 'out'], [t.T, {}, 'io']);
    return out;
  },
  // holds together what wants to part, forces it into one and tears it to pieces
  koalitionsbruch: (t) => {
    const apart: PosePatch = { ...CLOSED, hipY: -0.13, hipZ: 0.1, hipYaw: -10, spYaw: 0, spP: -8, hdP: -4, lhX: 0.52, lhY: -0.2, lhZ: 0.14, rhX: -0.52, rhY: -0.2, rhZ: 0.12, lEl: 0.6, rEl: 0.6, lfX: 0.15, lfZ: 0.38, rfX: -0.18, rfZ: -0.32, rfP: 34 };
    const clap: PosePatch = { ...CLOSED, hipY: -0.17, hipZ: 0.12, hipYaw: -12, spYaw: 0, spP: 20, hdP: 6, lhX: 0.06, lhY: -0.15, lhZ: 0.42, rhX: -0.06, rhY: -0.16, rhZ: 0.41, lEl: 0.65, rEl: 0.65, lfX: 0.14, lfZ: 0.38, rfX: -0.17, rfZ: -0.32, rfP: 34 };
    const strain = (k: number, tilt: number): PosePatch => ({ ...OPEN, lFist: 0.35, rFist: 0.35, hipY: -0.16, hipYaw: -14, spYaw: 0, spP: 8, spR: tilt, hdP: 4, hdR: tilt * 0.6, hipX: tilt * 0.004, lhX: 0.1 + 0.34 * k, lhY: -0.16, lhZ: 0.44 - 0.14 * k, rhX: -0.1 - 0.34 * k, rhY: -0.17, rhZ: 0.43 - 0.14 * k, lEl: 0.65, rEl: 0.65, lWr: -20, rWr: -20, lfX: 0.15, lfZ: 0.28, rfX: -0.18, rfZ: -0.28, rfP: 22 });
    return [
      [0, {}],
      [t.s * 0.28, { ...strain(1, 0), spP: -6, hdP: -4, hipY: -0.08 }, 'io'],
      // it pulls to one side, then to the other
      [t.s * 0.42, strain(0.8, 7), 'io'], [t.s * 0.54, strain(0.62, -7), 'io'], [t.s * 0.66, strain(0.46, 5), 'io'], [t.s * 0.76, strain(0.36, -4), 'io'],
      [t.s * 0.87, { ...strain(0.8, 0), spP: -10, hdP: -6, hipY: -0.1, lhZ: 0.24, rhZ: 0.22 }, 'out'],
      [t.s, clap, 'in'], [t.s + 7, apart, 'out'],
      [t.s + PULSE - 1, { ...apart, spP: -11, lhX: 0.54, rhX: -0.54 }, 'out'], [t.s + PULSE * 2 - 5, { ...apart, spP: 2, lhX: 0.4, rhX: -0.4, lhZ: 0.24, rhZ: 0.22 }, 'io'], [t.s + PULSE * 2, { ...apart, hipY: -0.16 }, 'in'],
      [t.s + PULSE * 3 - 7, { ...clap, lhX: 0.17, rhX: -0.17, lhZ: 0.24, rhZ: 0.23, spP: 4, hipZ: 0.02, hipY: -0.2 }, 'io'],
      [t.s + PULSE * 3, { ...OPEN, hipY: -0.21, hipZ: 0.24, hipYaw: -12, spYaw: 0, spP: 28, hdP: 2, lhX: 0.14, lhY: -0.13, lhZ: 0.61, rhX: -0.13, rhY: -0.145, rhZ: 0.62, lEl: 0.45, rEl: 0.45, lRoll: -20, rRoll: -20, lWr: -66, rWr: -66, lfZ: 0.52, rfZ: -0.36, rfP: 48, rfYaw: -26 }, 'in'],
      [t.s + t.a + t.r * 0.3, { ...OPEN, hipY: -0.2, hipZ: 0.22, hipYaw: -12, spYaw: 0, spP: 25, hdP: 2, lhX: 0.15, lhY: -0.115, lhZ: 0.59, rhX: -0.14, rhY: -0.13, rhZ: 0.59, lEl: 0.45, rEl: 0.45, lRoll: -20, rRoll: -20, lWr: -60, rWr: -60, lfZ: 0.52, rfZ: -0.36, rfP: 46, rfYaw: -26 }, 'out'],
      [t.T, {}, 'io'],
    ];
  },
  // grips the lid of the ballot box, throws it open and hauls the votes in like a rope, hand over hand
  neuwahlen: (t) => {
    const open: PosePatch = { ...OPEN, hipY: -0.09, hipZ: 0.05, hipYaw: -12, spYaw: 0, spP: -10, hdP: -6, lhX: 0.48, lhY: -0.02, lhZ: 0.24, rhX: -0.48, rhY: -0.02, rhZ: 0.22, lEl: 0.55, rEl: 0.55, lWr: 20, rWr: 20, lfX: 0.15, lfZ: 0.34, rfX: -0.18, rfZ: -0.3, rfP: 30 };
    const haul = (l: boolean): PosePatch => ({ ...CLOSED, hipY: -0.16, hipZ: l ? -0.05 : 0.02, hipYaw: l ? 6 : -46, spYaw: l ? 10 : -14, spP: 8, hdP: 4, lhX: l ? 0.2 : 0.06, lhY: l ? -0.26 : -0.12, lhZ: l ? 0.14 : 0.56, rhX: l ? -0.05 : -0.24, rhY: l ? -0.12 : -0.26, rhZ: l ? 0.56 : 0.08, lEl: 0.4, rEl: 0.4, lfX: 0.14, lfZ: 0.34, rfX: -0.17, rfZ: -0.32, rfP: 24 });
    const shut: PosePatch = { ...OPEN, hipY: -0.32, hipZ: 0.12, hipYaw: -12, spYaw: 0, spP: 40, hdP: 10, lhX: 0.14, lhY: -0.5, lhZ: 0.42, rhX: -0.14, rhY: -0.5, rhZ: 0.42, lEl: 0.45, rEl: 0.45, lWr: -50, rWr: -50, lfX: 0.16, lfZ: 0.4, lKn: 0.3, rfX: -0.19, rfZ: -0.32, rfP: 40, rKn: 0.3 };
    return [
      [0, {}],
      [t.s * 0.24, { ...OPEN, hipY: -0.28, hipYaw: -14, spYaw: 0, spP: 36, hdP: 12, lhX: 0.2, lhY: -0.5, lhZ: 0.38, rhX: -0.2, rhY: -0.5, rhZ: 0.36, lEl: 0.5, rEl: 0.5, lfX: 0.15, lfZ: 0.26, lKn: 0.25, rfX: -0.18, rfZ: -0.26, rfP: 24, rKn: 0.3 }, 'io'],
      [t.s * 0.4, { ...CLOSED, lFist: 0.8, rFist: 0.8, hipY: -0.31, hipYaw: -14, spYaw: 0, spP: 38, hdP: 8, lhX: 0.21, lhY: -0.51, lhZ: 0.35, rhX: -0.21, rhY: -0.51, rhZ: 0.33, lEl: 0.5, rEl: 0.5, lfX: 0.15, lfZ: 0.26, lKn: 0.25, rfX: -0.18, rfZ: -0.26, rfP: 26, rKn: 0.3 }, 'io'],
      // jerks at it twice
      [t.s * 0.49, { ...CLOSED, hipY: -0.22, hipYaw: -14, spYaw: 0, spP: 24, hdP: 0, lhX: 0.22, lhY: -0.36, lhZ: 0.34, rhX: -0.22, rhY: -0.36, rhZ: 0.32, lEl: 0.6, rEl: 0.6, lfX: 0.15, lfZ: 0.26, rfX: -0.18, rfZ: -0.26, rfP: 20 }, 'out'],
      [t.s * 0.6, { ...CLOSED, hipY: -0.31, hipYaw: -14, spYaw: 0, spP: 36, hdP: 8, lhX: 0.21, lhY: -0.5, lhZ: 0.34, rhX: -0.21, rhY: -0.5, rhZ: 0.32, lEl: 0.5, rEl: 0.5, lfX: 0.15, lfZ: 0.26, lKn: 0.25, rfX: -0.18, rfZ: -0.26, rfP: 26, rKn: 0.3 }, 'io'],
      [t.s * 0.84, { ...CLOSED, hipY: -0.06, hipYaw: -14, spYaw: 0, spP: 2, hdP: -6, lhX: 0.2, lhY: 0.02, lhZ: 0.34, rhX: -0.2, rhY: 0.02, rhZ: 0.32, lEl: 0.65, rEl: 0.65, lfX: 0.15, lfZ: 0.28, rfX: -0.18, rfZ: -0.28, rfP: 22 }, 'in'],
      [t.s, open, 'out'], [t.s + 5, { ...open, spP: -13 }, 'out'],
      [t.s + PULSE, haul(true), 'io'], [t.s + PULSE * 2, haul(false), 'io'],
      [t.s + PULSE * 3 - 6, { ...open, ...CLOSED, spP: -12, hipY: -0.05, lhX: 0.22, lhY: 0.16, lhZ: 0.24, rhX: -0.22, rhY: 0.16, rhZ: 0.22, rfP: 34, lfP: 10 }, 'io'],
      [t.s + PULSE * 3, shut, 'in'], [t.s + t.a + t.r * 0.3, { ...shut, hipY: -0.29, spP: 37 }, 'out'], [t.T, {}, 'io'],
    ];
  },
  // opens the book in both hands, reads, shuts it and sets it down so hard that the dome stands
  artikelEins: (t) => {
    const read: PosePatch = { ...OPEN, hipY: -0.03, hipYaw: -14, spYaw: 0, spP: 6, hdP: 26, lhX: 0.13, lhY: -0.28, lhZ: 0.34, rhX: -0.13, rhY: -0.28, rhZ: 0.33, lEl: 0.45, rEl: 0.45, lRoll: 100, rRoll: 100, lWr: -8, rWr: -8, lfX: 0.12, lfZ: 0.16, rfX: -0.14, rfZ: -0.16, rfP: 6 };
    const dome: PosePatch = { ...OPEN, hipY: -0.2, hipZ: 0.03, hipYaw: -12, spYaw: 0, spP: 6, hdP: -2, lhX: 0.4, lhY: -0.42, lhZ: 0.26, rhX: -0.4, rhY: -0.42, rhZ: 0.24, lEl: 0.65, rEl: 0.65, lRoll: -20, rRoll: -20, lWr: -60, rWr: -60, lfX: 0.2, lfZ: 0.2, lKn: 0.3, rfX: -0.22, rfZ: -0.2, rKn: 0.35, rfP: 16 };
    return [
      [0, {}],
      [t.s * 0.22, read, 'io'], [t.s * 0.34, { ...read, hdYaw: 7, hdP: 28 }, 'io'], [t.s * 0.5, { ...read, hdYaw: -7, hdP: 27, spP: 7 }, 'io'],
      // looks up at the opponent, the hands close
      [t.s * 0.62, { ...read, hdP: 0, spP: 0, lhX: 0.07, rhX: -0.07, lhY: -0.24, rhY: -0.24, lRoll: 10, rRoll: 10, lFist: 0.4, rFist: 0.4 }, 'io'],
      [t.s * 0.86, { ...CLOSED, hipY: 0.01, hipP: -5, hipYaw: -14, spYaw: 0, spP: -14, hdP: -4, lhX: 0.09, lhY: 0.2, lhZ: 0.24, rhX: -0.09, rhY: 0.2, rhZ: 0.23, lEl: 0.65, rEl: 0.65, lfX: 0.14, lfZ: 0.18, lfP: 14, rfX: -0.16, rfZ: -0.18, rfP: 24 }, 'out'],
      ...channel(t, dome, { ...dome, hipY: -0.13, spP: 0, lhX: 0.34, rhX: -0.34, lhY: -0.34, rhY: -0.34 }, { ...dome, hipY: -0.26, spP: 11, lhX: 0.44, rhX: -0.44, lhY: -0.46, rhY: -0.46 }, { hipY: -0.23 }),
    ];
  },
};
Object.assign(ATTACKS, GREAT);

/** Alternating punches for multi-hit rushes: one contact every `gap` frames after the first. The trunk only turns as far as it gets in that time. */
function flurry(t: Timing, gap: number): Spec[] {
  const out: Spec[] = [], n = Math.round((t.a - 4) / gap), run: PosePatch = { hipZ: 0.16, hipY: -0.14, spP: 18 };
  const left: PosePatch = { ...PUNCH_L, ...run, hipYaw: -34, spYaw: -14, lhZ: 0.66, rhX: -0.2, rhY: -0.08, rhZ: 0.2, lfZ: 0.5, rfZ: -0.24 }, right: PosePatch = { ...PUNCH_R, ...run, hipYaw: 14, spYaw: 18, rhZ: 0.68, lhX: 0.17, lhZ: 0.24, lfZ: 0.34, rfZ: -0.42 };
  for (let i = 1; i <= n; i++) out.push([t.s + i * gap, i % 2 ? left : right, 'io']);
  out.push([t.s + n * gap + 6, n % 2 ? left : right, 'out']);
  return out;
}

/** On the back as the recorded fall leaves somebody, so that nothing slides when they begin to stir. */
const LAIN: PosePatch = {
  ...NEUTRAL,
  rtP: -98, hipX: 0, hipY: -0.71, hipZ: -0.12, hipP: 0, hipYaw: 0, hipR: -4, spP: 7, spYaw: 0, spR: -5, hdP: -13, hdYaw: 8, hdR: 6,
  lhX: 0.43, lhY: -0.18, lhZ: 0.07, lEl: 0.06, lRoll: 11, lWr: -9, lFist: 0.3, rhX: -0.36, rhY: -0.22, rhZ: 0.1, rEl: 0.35, rRoll: -16, rWr: -9, rFist: 0.3,
  lfX: 0.23, lfY: -0.7, lfZ: -0.29, lfP: 17, lfYaw: -2, lKn: -0.09, rfX: -0.36, rfY: -0.61, rfZ: -0.3, rfP: -11, rfYaw: -9, rKn: 0.1,
};
/** Sitting on the ground, one leg drawn up further than the other, both hands behind. The head has to nod 35 degrees to look straight ahead. */
const SIT: PosePatch = {
  ...NEUTRAL,
  rtP: -35, hipX: 0, hipY: -0.7, hipZ: -0.12, hipP: 6, hipYaw: 0, hipR: 0, spP: 38, spYaw: 0, spR: 0, hdP: 24, hdYaw: 0, hdR: 0,
  lhX: 0.24, lhY: -0.4, lhZ: -0.42, lEl: -1.6, lRoll: 0, lWr: -60, lFist: 0.1, rhX: -0.24, rhY: -0.4, rhZ: -0.42, rEl: -1.6, rRoll: 0, rWr: -60, rFist: 0.1,
  lfX: 0.14, lfY: -0.36, lfZ: 0.24, lfP: 20, lfYaw: 10, lKn: 0.3, rfX: -0.14, rfY: -0.13, rfZ: -0.02, rfP: 5, rfYaw: -8, rKn: 0.3,
};
/** The arms rest on the knees. */
const SAG: PosePatch = { ...SIT, lhX: 0.17, lhY: -0.4, lhZ: 0.33, lEl: 0.4, lWr: 24, lFist: 0.25, rhX: -0.15, rhY: -0.37, rhZ: 0.32, rEl: 0.4, rWr: 24, rFist: 0.25, spP: 50, hdP: 50 };
/** Flat on the face, where somebody ends whose knees have given way. */
const FLAT: PosePatch = {
  ...KNEEL,
  rtP: 88, hipY: -0.81, hipP: 0, spP: 0, hdP: -16, hdYaw: 60, lhX: 0.38, lhY: 0.22, lhZ: 0.02, lEl: 0.6, rhX: -0.34, rhY: -0.3, rhZ: 0, rEl: 1,
  lfX: 0.16, rfX: -0.13, lfY: -0.82, lfZ: 0, rfY: -0.82, rfZ: 0, lfP: 64, rfP: 64,
};
/** Lying, on the elbows, sitting: how everybody comes round, until picture 52. */
const comeRound = (): Spec[] => [
  [0, LAIN], [14, { ...LAIN, hdP: 26, spP: 20, lhY: -0.3, rhY: -0.32, lhZ: -0.04, rhZ: -0.02 }],
  [34, { ...SIT, rtP: -56, hipY: -0.69, spP: 34, hdP: 30, hdYaw: 6, lhY: -0.36, rhY: -0.36, lfX: 0.2, rfX: -0.22, lfY: -0.46, lfZ: 0.14, rfY: -0.24, rfZ: 0.06 }], [52, SIT],
];
/** Both palms up, then the head shakes and hangs. */
const lament = (t: number): Spec[] => [
  [t + 26, { ...KNEEL, hipY: -0.5, spP: 6, hdP: -14, lsUp: 10, rsUp: 10, lhX: 0.4, lhY: -0.2, lhZ: 0.22, lRoll: 100, lWr: -20, rhX: -0.4, rhY: -0.2, rhZ: 0.22, rRoll: 100, rWr: -20 }],
  [t + 52, { ...KNEEL, hipY: -0.5, spP: 4, hdP: -18, hdYaw: -14, lsUp: 13, rsUp: 13, lhX: 0.42, lhY: -0.17, lhZ: 0.21, lRoll: 100, lWr: -24, rhX: -0.42, rhY: -0.17, rhZ: 0.21, rRoll: 100, rWr: -24 }],
  [t + 80, { ...KNEEL, hipY: -0.53, spP: 34, hdP: 40 }], [t + 94, { ...KNEEL, hipY: -0.53, spP: 34, hdP: 38, hdYaw: -24 }], [t + 106, { ...KNEEL, hipY: -0.53, spP: 34, hdP: 38, hdYaw: 20 }],
  [t + 120, { ...KNEEL, hipY: -0.53, spP: 36, hdP: 42, hdYaw: -12 }], [t + 150, { ...KNEEL, hipY: -0.54, spP: 40, hdP: 50 }],
];
/** What somebody makes of having lost, see `beaten` in cinematic/manners.ts. Nobody is hurt; everybody is offended. */
const BEATEN: Record<string, Spec[]> = {
  // shakes the head, then lets it hang
  sulk: [
    ...comeRound(), [64, { ...SIT, hdYaw: -30, hdP: 28 }], [75, { ...SIT, hdYaw: 26, hdP: 30 }], [86, { ...SIT, hdYaw: -24, hdP: 30 }], [98, { ...SIT, hdYaw: 10, hdP: 34 }],
    [122, SAG], [140, { ...SAG, spP: 44, hdP: 40, lsUp: 8, rsUp: 8 }], [168, { ...SAG, spP: 54, hdP: 60 }],
  ],
  // the fist comes down on the ground, twice
  pound: [
    ...comeRound(), [64, { ...SIT, spYaw: 10, spR: 5, hdYaw: -20, rhX: -0.36, rhY: -0.06, rhZ: 0.2, rEl: 0.6, rWr: 0, rFist: 1 }], [70, { ...SIT, spYaw: -6, spR: -5, spP: 44, hdYaw: -14, hdP: 34, rhX: -0.47, rhY: -0.52, rhZ: -0.2, rEl: 0, rWr: 0, rFist: 1 }, 'in'],
    [74, { ...SIT, spYaw: -6, spR: -5, spP: 43, hdYaw: -14, hdP: 33, rhX: -0.47, rhY: -0.51, rhZ: -0.19, rEl: 0, rWr: 0, rFist: 1 }],
    [86, { ...SIT, spYaw: 12, spR: 6, hdYaw: -20, hdP: 18, rhX: -0.36, rhY: 0, rhZ: 0.18, rEl: 0.6, rWr: 0, rFist: 1 }], [92, { ...SIT, spYaw: -7, spR: -5, spP: 45, hdYaw: -8, hdP: 38, rhX: -0.47, rhY: -0.52, rhZ: -0.2, rEl: 0, rWr: 0, rFist: 1 }, 'in'],
    [104, { ...SIT, spYaw: -6, spR: -5, spP: 46, hdP: 42, rhX: -0.47, rhY: -0.51, rhZ: -0.19, rEl: 0, rWr: 0, rFist: 1 }], [118, { ...SIT, spP: 46, hdYaw: -20, hdP: 40, lhX: 0.33, lhY: -0.34, lhZ: 0.02, lEl: -0.4, lWr: 0, lFist: 0.6, rhX: -0.44, rhY: -0.32, rhZ: 0.14, rEl: 0.2, rWr: 0, rFist: 0.9 }], [134, { ...SAG, hdYaw: -34, hdP: 38, lFist: 0.8, rFist: 0.8 }], [170, { ...SAG, hdYaw: -30, hdP: 44, lFist: 0.8, rFist: 0.8 }],
  ],
  // both hands over the head, rocking
  despair: [
    ...comeRound(), [76, { ...SIT, spP: 46, hdP: 34, lfY: -0.2, lfZ: 0, lhX: 0.12, lhY: 0.16, lhZ: 0.14, lEl: 0.7, lWr: 10, rhX: -0.12, rhY: 0.16, rhZ: 0.14, rEl: 0.7, rWr: 10 }],
    [98, { ...SIT, rtP: -30, spP: 54, hdP: 52, lfY: -0.2, lfZ: 0, lhX: 0.12, lhY: 0.13, lhZ: 0.18, lEl: 0.7, lWr: 10, rhX: -0.12, rhY: 0.13, rhZ: 0.18, rEl: 0.7, rWr: 10 }],
    [122, { ...SIT, rtP: -37, spP: 44, hdP: 26, lfY: -0.2, lfZ: 0, lhX: 0.12, lhY: 0.17, lhZ: 0.12, lEl: 0.7, lWr: 10, rhX: -0.12, rhY: 0.17, rhZ: 0.12, rEl: 0.7, rWr: 10 }],
    [148, { ...SIT, rtP: -30, spP: 55, hdP: 54, lfY: -0.2, lfZ: 0, lhX: 0.12, lhY: 0.13, lhZ: 0.18, lEl: 0.7, lWr: 10, rhX: -0.12, rhY: 0.13, rhZ: 0.18, rEl: 0.7, rWr: 10 }], [184, { ...SAG, hdP: 56 }],
  ],
  // both palms up: has nobody seen that? first to the audience, then to whoever has won
  unfair: [
    ...comeRound(), [68, { ...SIT, spP: 36, hdYaw: -44, hdP: 24, hdR: -8, lsUp: 12, rsUp: 12, lhX: 0.44, lhY: -0.3, lhZ: 0.12, lEl: 0.4, lRoll: 100, lWr: -20, rhX: -0.42, rhY: -0.14, rhZ: 0.22, rEl: 0.4, rRoll: 100, rWr: -20 }, 'out'],
    [96, { ...SIT, spP: 34, hdYaw: -50, hdP: 20, hdR: -10, lsUp: 16, rsUp: 16, lhX: 0.47, lhY: -0.26, lhZ: 0.1, lEl: 0.4, lRoll: 100, lWr: -24, rhX: -0.45, rhY: -0.1, rhZ: 0.2, rEl: 0.4, rRoll: 100, rWr: -24 }],
    [112, { ...SIT, spP: 38, spYaw: -6, hdYaw: 6, hdP: 28, lhX: 0.3, lhY: -0.37, lhZ: 0.27, lEl: 0.4, lRoll: 100, lWr: -16, rhX: -0.38, rhY: -0.24, rhZ: 0.24, rEl: 0.4, rRoll: 100, rWr: -16 }],
    [138, { ...SIT, spP: 40, spYaw: -8, hdYaw: 8, hdP: 30, lhX: 0.32, lhY: -0.33, lhZ: 0.29, lEl: 0.4, lRoll: 100, lWr: -20, rhX: -0.38, rhY: -0.27, rhZ: 0.22, rEl: 0.4, rRoll: 100, rWr: -16 }], [170, { ...SAG, hdYaw: -12, hdP: 42 }],
  ],
  // the dust goes from the sleeve before anything else; the hand that has propped the body up comes round the side of it
  dust: [
    ...comeRound(), [61, { ...SIT, spYaw: -6, hdYaw: 12, hdP: 32, rhX: -0.34, rhY: -0.26, rhZ: 0.02, rEl: 0.1, rRoll: 20, rWr: -10, rFist: 0.2 }, 'in'],
    [71, { ...SIT, spYaw: -10, hdYaw: 20, hdP: 34, rhX: 0.2, rhY: -0.16, rhZ: 0.2, rEl: 0.5, rRoll: 50, rWr: -10, rFist: 0.1 }], [78, { ...SIT, spYaw: -8, hdYaw: 18, hdP: 37, rhX: 0.23, rhY: -0.3, rhZ: 0.2, rEl: 0.5, rRoll: 50, rWr: 6, rFist: 0.1 }],
    [85, { ...SIT, spYaw: -10, hdYaw: 20, hdP: 34, rhX: 0.2, rhY: -0.16, rhZ: 0.21, rEl: 0.5, rRoll: 50, rWr: -10, rFist: 0.1 }], [92, { ...SIT, spYaw: -8, hdYaw: 18, hdP: 37, rhX: 0.23, rhY: -0.31, rhZ: 0.2, rEl: 0.5, rRoll: 50, rWr: 6, rFist: 0.1 }],
    [108, { ...SAG, spP: 42, hdYaw: 0, hdP: 28 }], [130, { ...SAG, spP: 42, hdP: 24 }], [142, { ...SAG, spP: 44, hdP: 40 }], [156, { ...SAG, spP: 42, hdP: 28 }],
  ],
  // on the knees: what has one done to deserve this?
  lament: [[0, KNEEL], ...lament(0)],
  // the same after a fall on the face: first the hands push the ground away
  scramble: [
    [0, FLAT], [18, { ...FLAT, spP: -12, hdP: -38, hdYaw: 20, lhX: 0.32, lhY: -0.12, lhZ: 0.16, lWr: -60, rhX: -0.32, rhY: -0.12, rhZ: 0.16, rWr: -60 }],
    [46, { ...KNEEL, rtP: 30, hipY: -0.5, spP: 30, hdP: 0, lhX: 0.22, lhY: -0.5, lhZ: 0.28, lWr: -40, rhX: -0.22, rhY: -0.5, rhZ: 0.28, rWr: -40, lfY: -0.16, lfZ: -0.32, lfP: 42, rfY: -0.16, rfZ: -0.3, rfP: 42 }],
    [70, KNEEL], ...lament(66),
  ],
};

const SEATED: PosePatch = {
  ...NEUTRAL, hipY: -0.4, hipZ: 0, hipP: -6, hipYaw: 0, spP: 4, spYaw: 0, hdP: 2, hdYaw: 0,
  lhX: 0.13, lhY: -0.42, lhZ: 0.26, lEl: 0.3, lRoll: 0, lWr: 0, lFist: 0.3, rhX: -0.13, rhY: -0.42, rhZ: 0.26, rEl: 0.3, rRoll: 0, rWr: 0, rFist: 0.3,
  lfX: 0.14, lfY: 0, lfZ: 0.42, lfP: 0, lfYaw: 8, lKn: 0.1, rfX: -0.14, rfY: 0, rfZ: 0.4, rfP: 0, rfYaw: -8, rKn: 0.1,
};
/** Both hands on a handlebar. */
const bars = (x: number, y: number, z: number): PosePatch => ({ lhX: x, lhY: y, lhZ: z, lEl: 0.5, lFist: 0.8, rhX: -x, rhY: y, rhZ: z, rEl: 0.5, rFist: 0.8 });

/** Somebody who rides: picture 0 steers to the left, 10 straight on and 20 to the right. The bars turn, the trunk and the head go into the bend, and a knee comes out on a fast machine. */
const ride = (p: PosePatch, x: number, y: number, z: number, knee = 0.02): Spec[] => [-1, 0, 1].map((k): Spec => [(k + 1) * 10, { ...p, ...bars(x, y, z), lhZ: z + 0.05 * k, rhZ: z - 0.05 * k, spYaw: -7 * k, hdYaw: -20 * k, lfX: (p.lfX ?? 0) + (k < 0 ? knee : 0), rfX: (p.rfX ?? 0) - (k > 0 ? knee : 0) }]);

/** Clips that are not tied to attack timing. The last key holds, `loop` clips are handled in Animator. */
const SCENES: Record<string, Spec[]> = {
  // the open world: on a bench, and on what can be ridden there. Heights are those of the seats and handlebars in cars.glb
  bench: [[0, SEATED]],
  scooter: ride({ ...SEATED, hipY: 0.1, hipZ: -0.14, hipP: 4, spP: 7, hdP: -4, lfX: 0.05, lfY: 0.14, lfZ: 0.08, lfYaw: 4, rfX: -0.05, rfY: 0.14, rfZ: -0.24, rfYaw: -14 }, 0.21, -0.43, 0.36),
  bike: ride({ ...SEATED, hipY: 0.03, hipZ: -0.26, hipP: 14, spP: 16, hdP: -12, lfX: 0.12, lfY: 0.34, lfZ: 0.12, lfP: 6, lfYaw: 0, rfX: -0.12, rfY: 0.16, rfZ: -0.02, rfP: 12, rfYaw: 0 }, 0.24, -0.46, 0.32),
  moto: ride({ ...SEATED, hipY: 0.03, hipZ: -0.44, hipP: 22, spP: 30, hdP: -20, lfX: 0.25, lfY: 0.36, lfZ: -0.3, lfP: 18, lfYaw: 4, rfX: -0.25, rfY: 0.36, rfZ: -0.3, rfP: 18, rfYaw: -4 }, 0.28, -0.3, 0.42, 0.1),
  hover: ride({ ...SEATED, hipY: 0.05, hipZ: -0.42, hipP: 20, spP: 27, hdP: -18, lfX: 0.27, lfY: 0.39, lfZ: -0.3, lfP: 16, lfYaw: 4, rfX: -0.27, rfY: 0.39, rfZ: -0.3, rfP: 16, rfYaw: -4 }, 0.33, -0.34, 0.44, 0.1),
  car: ride({ ...SEATED, hipP: -14, spP: -2, hdP: 2, lfX: 0.17, lfZ: 0.75, lfP: -38, lfYaw: 6, rfX: -0.1, rfZ: 0.8, rfP: -34, rfYaw: -4 }, 0.17, -0.2, 0.4, 0),
  // hit reactions
  // what the muscles do after a blow; which way head, trunk and arms are thrown comes from the blow itself, see reflex.ts
  hitHigh: [[0, {}], [3, { spP: -3, hipP: -3, hdP: -8, hipZ: -0.06, hipY: -0.09, lhX: 0.18, lhY: -0.2, lhZ: 0.3, rhX: -0.2, rhY: -0.2, rhZ: 0.2, lWr: 0, rWr: 0, lFist: 0.6, rFist: 0.6, rfZ: -0.33 }, 'out'], [11, { spP: 9, hdP: 6, hipZ: -0.05, hipY: -0.12, lhX: 0.13, lhY: -0.15, rhX: -0.17, rhY: -0.13, lWr: 0, rWr: 0, lFist: 0.8, rFist: 0.8, rfZ: -0.33 }], [22, {}]],
  hitMid: [[0, {}], [3, { spP: 24, hipP: 10, hipZ: -0.16, hipY: -0.13, hdP: 14, lsFw: 8, rsFw: 8, lhX: 0.09, lhY: -0.36, lhZ: 0.2, rhX: -0.07, rhY: -0.4, rhZ: 0.17, lWr: 0, rWr: 0, lFist: 0.5, rFist: 0.4, lfZ: 0.3, rfZ: -0.36 }, 'out'], [12, { spP: 27, hipP: 7, hipZ: -0.11, hipY: -0.16, hdP: 6, lsFw: 6, rsFw: 6, lhX: 0.07, lhY: -0.34, lhZ: 0.2, rhX: -0.05, rhY: -0.4, rhZ: 0.16, lWr: 0, rWr: 0, lFist: 0.5, rFist: 0.4, rfZ: -0.34 }], [22, {}]],
  hitChest: [[0, {}], [3, { spP: 2, chP: 8, hipP: -3, hipZ: -0.13, hipY: -0.11, hdP: 8, lsFw: 6, rsFw: 6, lhX: 0.2, lhY: -0.22, lhZ: 0.36, rhX: -0.2, rhY: -0.22, rhZ: 0.32, lWr: 0, rWr: 0, lFist: 0.5, rFist: 0.5, rfZ: -0.36 }, 'out'], [11, { spP: 14, chP: 4, hipZ: -0.09, hipY: -0.13, hdP: 8, lhY: -0.22, lhZ: 0.3, rhY: -0.2, lWr: 0, rWr: 0, lFist: 0.7, rFist: 0.7, rfZ: -0.36 }], [22, {}]],
  // in the middle of an ultimate: bent back like a tree in a storm, the forearms before the face
  storm: [
    [0, { hipY: -0.13, hipZ: -0.13, hipP: -8, spP: -14, spYaw: -4, hdP: -6, lhX: 0.15, lhY: 0.1, lhZ: 0.29, rhX: -0.16, rhY: 0.05, rhZ: 0.25, lEl: 0.45, rEl: 0.5, lWr: 0, rWr: 0, lFist: 0.3, rFist: 0.3, lfZ: 0.36, lfP: -8, rfZ: -0.42, rfP: 6, lKn: 0.1, rKn: 0.3 }],
    [5, { hipY: -0.15, hipZ: -0.17, hipP: -10, spP: -20, spYaw: -10, hdP: -16, hdYaw: -14, lhX: 0.21, lhY: 0.13, lhZ: 0.27, rhX: -0.27, rhY: 0.06, rhZ: 0.17, lEl: 0.55, rEl: 0.6, lWr: 0, rWr: 0, lFist: 0.2, rFist: 0.2, lfZ: 0.38, lfP: -14, rfZ: -0.44, rfP: 4, lKn: 0.1, rKn: 0.35 }, 'out'],
    [14, { hipY: -0.19, hipZ: -0.08, hipP: 4, spP: 12, spYaw: 2, hdP: 18, lhX: 0.13, lhY: 0.05, lhZ: 0.32, rhX: -0.14, rhY: 0.02, rhZ: 0.28, lEl: 0.35, rEl: 0.4, lWr: 0, rWr: 0, lFist: 0.5, rFist: 0.5, lfZ: 0.36, rfZ: -0.42, rfP: 18, lKn: 0.2, rKn: 0.3 }, 'io'],
    [24, { hipY: -0.13, spP: 14, hdP: 12, lfZ: 0.32, rfZ: -0.36 }], [34, {}],
  ],
  // the struck leg gives way, the arms fly out to keep the balance
  hitLeg: [[0, {}], [4, { hipY: -0.24, hipX: 0.05, hipR: 9, hipP: 10, spP: 26, spR: -10, hdP: 14, hdR: -8, lKn: -0.35, lfP: 20, lfZ: 0.24, lhX: 0.34, lhY: -0.3, lhZ: 0.24, rhX: -0.38, rhY: -0.2, rhZ: 0.1, lWr: 0, lFist: 0.4, rFist: 0.4 }, 'out'], [13, { hipY: -0.17, hipX: 0.02, hipR: 4, spP: 20, spR: -5, hdP: 8, lhX: 0.2, lhY: -0.24, rhX: -0.28, rhY: -0.18, rhZ: 0.14, lWr: 0, lFist: 0.6 }], [24, {}]],
  // the weight falls onto the rear leg, the front foot comes up, the guard is gone; then the trunk swings forward over bent knees and catches itself
  hitHeavy: [
    [0, {}],
    [4, { spP: -8, hipP: -8, hipY: -0.1, hipZ: -0.17, hdP: -10, lhX: 0.3, lhY: -0.26, lhZ: 0.3, rhX: -0.37, rhY: -0.28, rhZ: 0.12, lEl: 0.5, rEl: 0.6, lWr: 0, rWr: 0, lFist: 0.2, rFist: 0.2, lfZ: 0.27, lfP: -12, rfZ: -0.44, rfP: 4, rKn: 0.35 }, 'out'],
    [10, { spP: 2, hipP: -4, hipY: -0.17, hipZ: -0.16, hdP: -2, lhX: 0.3, lhY: -0.36, lhZ: 0.24, rhX: -0.34, rhY: -0.4, rhZ: 0.1, lEl: 0.4, rEl: 0.5, lWr: 0, rWr: 0, lFist: 0.25, rFist: 0.25, lfZ: 0.26, lfP: -5, rfZ: -0.44, rfP: 8, rKn: 0.35 }],
    [18, { spP: 22, hipP: 7, hipY: -0.18, hipZ: -0.07, hdP: 8, lhX: 0.2, lhY: -0.3, lhZ: 0.26, rhX: -0.25, rhY: -0.28, rhZ: 0.16, lWr: 0, rWr: 0, lFist: 0.6, rFist: 0.6, rfZ: -0.4, rfP: 18, rKn: 0.3 }],
    [28, {}],
  ],
  // the opponent's hand has closed around fist or foot: a start, then the body is pulled after its own limb
  heldArmR: [
    [0, { ...PUNCH_R, hipZ: 0.11, hdP: -4, rhZ: 0.64, rsFw: 4, lhX: 0.18, lhY: -0.1, lhZ: 0.2, lFist: 0.8 }],
    [4, { hipYaw: 28, spYaw: 17, chYaw: 6, hipZ: 0.05, hipY: -0.1, spP: 3, hdP: -14, rhX: 0, rhY: -0.04, rhZ: 0.62, rEl: 0.5, rRoll: 75, rFist: 1, rfP: 32, rfYaw: -18, lhX: 0.26, lhY: -0.18, lhZ: 0.2, lWr: 0, lFist: 0.5 }, 'out'],
    [12, { hipYaw: 34, spYaw: 30, hipZ: 0.1, hipY: -0.19, spP: 24, hdP: -18, rhX: 0.02, rhY: -0.2, rhZ: 0.62, rEl: 0.5, rRoll: 60, rFist: 0.8, rfP: 48, rfYaw: -14, lfZ: 0.34, lhX: 0.36, lhY: -0.16, lhZ: 0.1, lWr: 0, lFist: 0.3 }],
    [21, { hipYaw: 0, spYaw: 6, hipZ: 0.08, hipY: -0.14, spP: 18, hdP: -6, rhX: -0.1, rhY: -0.2, rhZ: 0.36, lhX: 0.22, lhY: -0.16, lhZ: 0.22, lWr: 0, lFist: 0.6 }], [34, {}],
  ],
  heldArmL: [
    [0, { ...PUNCH_L, hipZ: 0.07, hdP: -4, lhZ: 0.63, rhX: -0.18, rhY: -0.1, rhZ: 0.17 }],
    [4, { hipYaw: -58, spYaw: -10, hipZ: 0.03, spP: 1, hdP: -13, lhX: 0, lhY: -0.04, lhZ: 0.62, lEl: 0.45, lRoll: 75, lWr: 0, lFist: 1, lfZ: 0.34, rhX: -0.27, rhY: -0.2, rhZ: 0.14, rFist: 0.5 }, 'out'],
    [12, { hipYaw: -72, spYaw: -24, hipZ: 0.09, hipY: -0.18, spP: 22, hdP: -18, lhX: -0.02, lhY: -0.2, lhZ: 0.6, lEl: 0.45, lRoll: 60, lWr: 0, lFist: 0.8, lfZ: 0.38, rhX: -0.38, rhY: -0.18, rhZ: 0.02, rFist: 0.3, rfP: 44 }],
    [21, { hipZ: 0.07, hipY: -0.13, spP: 17, hdP: -6, lhX: 0.08, lhY: -0.18, lhZ: 0.36, lWr: 0, lFist: 0.7, rhX: -0.24, rhY: -0.18, rhZ: 0.16 }], [34, {}],
  ],
  heldLegR: [
    [0, { hipY: -0.01, hipYaw: 84, hipR: -22, hipP: -5, hipZ: 0.12, spP: 4, spYaw: -24, spR: -14, hdP: 0, hdYaw: 8, hdR: -6, rfX: 0.04, rfY: 1.08, rfZ: 0.86, rfP: 32, rKn: -1.7, lfX: 0.02, lfZ: 0.05, lfYaw: 114, lfP: 12, lhX: 0.28, lhY: -0.08, lhZ: 0.24, lWr: 0, lFist: 0.4, rhX: -0.42, rhY: -0.3, rhZ: 0, rEl: 0.8, rFist: 0.4 }],
    [5, { hipY: -0.04, hipYaw: 72, hipR: -8, hipP: -8, hipZ: 0.06, spP: 10, spYaw: -22, spR: 4, hdP: 0, hdYaw: 6, rfX: 0.04, rfY: 1.02, rfZ: 0.82, rfP: 24, rKn: -1.3, lfX: 0.02, lfZ: 0.04, lfYaw: 100, lfP: 10, lhX: 0.44, lhY: -0.02, lhZ: 0.14, lWr: 0, lFist: 0.2, rhX: -0.46, rhY: -0.08, rhZ: 0.1, rEl: 0.9, rFist: 0.2 }, 'out'],
    [12, { hipY: -0.07, hipYaw: 66, hipR: -6, hipP: -12, hipZ: 0.12, spP: -2, spYaw: -18, hdP: 14, rfX: 0.04, rfY: 0.94, rfZ: 0.8, rfP: 16, rKn: -1, lfX: 0.02, lfZ: 0.12, lfYaw: 74, lfP: 30, lhX: 0.4, lhY: 0.1, lhZ: 0.1, lWr: 0, lFist: 0.1, rhX: -0.46, rhY: 0.06, rhZ: 0.06, rEl: 0.9, rFist: 0.1 }],
    [22, { hipYaw: 20, hipY: -0.1, spP: 14, rfX: -0.12, rfY: 0.3, rfZ: 0.3, rfP: 16, lfYaw: 40, lhX: 0.26, lhY: -0.12, lhZ: 0.2, lWr: 0, lFist: 0.5, rhX: -0.28, rhY: -0.12, rhZ: 0.16 }], [34, {}],
  ],
  heldLegL: [
    [0, { hipY: -0.015, hipP: -22, hipZ: 0.09, spP: -4, hdP: 10, lfX: 0.02, lfY: 0.86, lfZ: 0.9, lfP: -10, rfZ: -0.13, rfYaw: -65, lhX: 0.26, lhY: -0.2, lhZ: 0.2, lWr: 0, lFist: 0.5, rhX: -0.3, rhY: -0.2, rhZ: 0.16, rFist: 0.5 }],
    [5, { hipY: -0.05, hipP: -16, hipZ: 0.01, spP: 8, hdP: 4, lfX: 0.02, lfY: 0.86, lfZ: 0.84, lfP: -4, rfZ: -0.12, rfYaw: -65, lhX: 0.42, lhY: -0.04, lhZ: 0.12, lWr: 0, lFist: 0.2, rhX: -0.44, rhY: -0.08, rhZ: 0.1, rFist: 0.2 }, 'out'],
    [12, { hipY: -0.08, hipP: -18, hipZ: 0.1, spP: -6, hdP: 16, lfX: 0.02, lfY: 0.84, lfZ: 0.86, lfP: 0, rfZ: -0.02, rfP: 26, rfYaw: -60, lhX: 0.42, lhY: 0.1, lhZ: 0.08, lWr: 0, lFist: 0.1, rhX: -0.46, rhY: 0.08, rhZ: 0.06, rFist: 0.1 }],
    [22, { hipY: -0.12, spP: 14, lfY: 0.24, lfZ: 0.36, lhX: 0.26, lhY: -0.12, lhZ: 0.2, lWr: 0, lFist: 0.5, rhX: -0.28, rhY: -0.12, rhZ: 0.16 }], [34, {}],
  ],
  hitLow: [[0, {}], [3, { ...CROUCH, hipY: -0.34, spP: 38, hdP: 22, lhY: -0.3, rhY: -0.32, lFist: 0.5, rFist: 0.5 }, 'out'], [22, { ...CROUCH }]],
  blockStand: [[0, {}], [2, { hipY: -0.12, hipYaw: -26, spP: 18, hipZ: -0.05, hdP: 18, lhX: 0.075, lhY: 0.05, lhZ: 0.27, rhX: -0.075, rhY: 0.03, rhZ: 0.23, lEl: 0.05, rEl: 0.05, lRoll: 0, rRoll: 0, lWr: 0, lFist: 1, rFist: 1 }, 'out']],
  blockCrouch: [[0, { ...CROUCH }], [2, { ...CROUCH, spP: 32, lhX: 0.075, lhY: 0.06, lhZ: 0.27, rhX: -0.075, rhY: 0.04, rhZ: 0.23, lEl: 0.05, rEl: 0.05 }, 'out']],
  crouch: [[0, { ...CROUCH }]],
  // held at the shoulders: dragged down, lifted off the ground, hurled away; the hands clutch at the arms that hold
  grabbed: [
    [0, {}],
    [4, { hipY: -0.05, hipZ: 0.02, hipYaw: -8, spP: 10, spYaw: 0, hdP: -8, lhX: 0.2, lhY: -0.2, lhZ: 0.32, rhX: -0.2, rhY: -0.2, rhZ: 0.32, lFist: 0.4, rFist: 0.4, lWr: 0 }, 'out'],
    [10, { hipY: -0.17, hipZ: 0.03, hipYaw: -8, spP: 20, spYaw: 0, hdP: -16, lhX: 0.22, lhY: -0.18, lhZ: 0.33, rhX: -0.22, rhY: -0.18, rhZ: 0.33, lFist: 0.6, rFist: 0.6, lWr: 0, lfZ: 0.22, rfZ: -0.36, rfP: 40 }],
    [19, { hipY: 0.1, hipZ: -0.02, hipYaw: -8, spP: -5, spYaw: 0, hdP: -10, lfX: 0.1, lfY: 0.12, lfZ: 0.08, lfP: 34, rfX: -0.12, rfY: 0.13, rfZ: -0.24, rfP: 48, lhX: 0.24, lhY: -0.12, lhZ: 0.3, rhX: -0.24, rhY: -0.12, rhZ: 0.3, lWr: 0, lFist: 0.5, rFist: 0.5 }],
    [24, { hipY: 0.07, hipZ: -0.05, hipYaw: -8, spP: 6, spYaw: 0, hdP: 4, lfX: 0.1, lfY: 0.1, lfZ: 0.02, lfP: 36, rfX: -0.12, rfY: 0.1, rfZ: -0.26, rfP: 50, lhX: 0.28, lhY: -0.1, lhZ: 0.34, rhX: -0.28, rhY: -0.1, rhZ: 0.34, lWr: 0, lFist: 0.2, rFist: 0.2 }, 'in'],
  ],
  knockdown: [[0, { ...LYING, hipY: -0.8 }], [5, { ...LYING, hipY: -0.72, lfZ: 0.16, rfZ: 0.24, spP: 14, hdP: 14 }, 'out'], [12, LYING, 'in']],
  getup: [
    [0, LYING],
    [7, { ...LYING, rtP: -62, hipY: -0.74, spP: 42, hdP: 26, rfY: -0.4, rfZ: 0.12, lfY: -0.5, lfZ: 0.12, lhX: 0.34, lhY: -0.5, lhZ: -0.24, rhX: -0.32, rhY: -0.5, rhZ: -0.24 }, 'out'],
    [13, { ...CROUCH, hipY: -0.55, rtP: -10, spP: 44, hdP: 20, lhX: 0.22, lhY: -0.5, lhZ: 0.2, rhX: -0.26, rhY: -0.55, rhZ: 0.06, lFist: 0.2, rFist: 0.2 }],
    [22, {}],
  ],
  // forward collapse after dizziness
  collapse: [
    [0, {}],
    [18, { ...KNEEL, spP: 14, hdP: 20 }, 'in'],
    [32, { ...KNEEL, spP: 22, hdP: 30, hdR: 10 }],
    [48, { ...KNEEL, rtP: 74, hipY: -0.74, hipP: 0, spP: 2, hdP: -20, hdYaw: 50, lhX: 0.38, lhY: 0.2, lhZ: 0.03, lEl: 0.6, rhX: -0.34, rhY: -0.28, rhZ: 0.02, rEl: 1, lfY: -0.62, lfZ: -0.04, rfY: -0.6, rfZ: -0.04, lfP: 60, rfP: 60 }, 'in'],
    [53, FLAT, 'out'],
  ],
  kneel: [[0, {}], [22, { ...KNEEL, spP: 12, hdP: 14 }, 'io'], [50, KNEEL]],
  // intros and victories
// hands that lie on something: where exactly is up to the figure, see touch.ts. What is drawn here is the place from which they settle there
  raute: [[0, STAND], [14, STAND], [30, { ...STAND, ...RAUTE }], [44, { ...STAND, ...RAUTE, tRaute: 1 }]],
  adjust: [[0, STAND], [22, { ...STAND, rhX: -0.02, rhY: -0.16, rhZ: 0.17, rEl: 0.8, rFist: 0.6, lhX: 0.05, lhY: -0.34, lhZ: 0.2, lEl: 0.6, lFist: 0.5, hdP: 8 }], [44, { ...STAND, rhX: -0.02, rhY: -0.12, rhZ: 0.16, rEl: 0.85, rFist: 0.6, lhX: 0.05, lhY: -0.36, lhZ: 0.2, lEl: 0.6, lFist: 0.5, hdP: -4, hdR: 6 }], [62, { ...STAND, rhX: -0.02, rhY: -0.16, rhZ: 0.17, rEl: 0.8, rFist: 0.6, lhX: 0.05, lhY: -0.34, lhZ: 0.2, lEl: 0.6, lFist: 0.5, hdR: -6 }], [88, STAND]],
  point: [[0, STAND], [26, { ...STAND, rhX: -0.26, rhY: -0.1, rhZ: 0.02, rEl: 0.6, rFist: 2 }], [40, { ...STAND, hipYaw: 4, spYaw: 14, spP: 6, rhX: -0.02, rhY: 0.0, rhZ: 0.7, rEl: 0.3, rRoll: 35, rFist: 2 }, 'in'], [92, { ...STAND, hipYaw: 4, spYaw: 14, spP: 6, rhX: -0.02, rhY: 0.01, rhZ: 0.69, rEl: 0.3, rRoll: 35, rFist: 2 }]],
  // one sleeve after the other: the hand takes hold on top of the other forearm and pushes towards the elbow
  sleeves: [
    [0, STAND],
    [22, { ...STAND, hipYaw: -12, lhX: 0.13, lhY: -0.33, lhZ: 0.35, lEl: 0.4, lFist: 0.9, rhX: 0.03, rhY: -0.22, rhZ: 0.38, rEl: 0.75, rFist: 0.5, hdP: 14, hdYaw: 6 }],
    [38, { ...STAND, hipYaw: -14, lhX: 0.12, lhY: -0.33, lhZ: 0.37, lEl: 0.4, lFist: 1, rhX: 0.1, rhY: -0.22, rhZ: 0.27, rEl: 0.85, rFist: 0.65, hdP: 14, hdYaw: 10 }, 'io'],
    [51, { ...STAND, hipYaw: -18, lhX: 0.17, lhY: -0.3, lhZ: 0.35, lEl: 0.4, lFist: 0.5, rhX: -0.15, rhY: -0.31, rhZ: 0.34, rEl: 0.4, rFist: 0.6, hdP: 12 }],
    [64, { ...STAND, hipYaw: -24, rhX: -0.13, rhY: -0.33, rhZ: 0.35, rEl: 0.4, rFist: 0.9, lhX: -0.03, lhY: -0.22, lhZ: 0.38, lEl: 0.75, lFist: 0.5, hdP: 14, hdYaw: -14 }],
    [80, { ...STAND, hipYaw: -22, rhX: -0.12, rhY: -0.33, rhZ: 0.37, rEl: 0.4, rFist: 1, lhX: -0.1, lhY: -0.22, lhZ: 0.27, lEl: 0.85, lFist: 0.65, hdP: 10, hdYaw: -16 }, 'io'],
    [108, STAND],
  ],
  arms: [[0, STAND], [28, { ...STAND, spP: 6, lhX: 0.2, lhY: -0.4, lhZ: 0.2, rhX: -0.2, rhY: -0.4, rhZ: 0.2 }], [48, { ...STAND, hipYaw: -6, spP: -14, hdP: -10, lhX: 0.6, lhY: -0.1, lhZ: 0.12, lEl: 0.6, lRoll: -70, lFist: 0.05, rhX: -0.6, rhY: -0.1, rhZ: 0.12, rEl: 0.6, rRoll: -70, rFist: 0.05 }, 'out'], [92, { ...STAND, hipYaw: -6, spP: -15, hdP: -12, lhX: 0.6, lhY: -0.06, lhZ: 0.12, lEl: 0.6, lRoll: -70, lFist: 0.05, rhX: -0.6, rhY: -0.06, rhZ: 0.12, rEl: 0.6, rRoll: -70, rFist: 0.05 }]],
  salute: [[0, STAND], [30, { ...STAND, hipYaw: -6, spP: -5, lfX: 0.05, rfX: -0.05, lfZ: 0, rfZ: 0 }], [42, { ...STAND, hipYaw: -6, spP: -5, lfX: 0.05, rfX: -0.05, lfZ: 0, rfZ: 0, rhX: -0.22, rhY: 0.12, rhZ: 0.06, rEl: 0.5, rFist: 0, rRoll: 80, rWr: -12 }, 'in'], [90, { ...STAND, hipYaw: -6, spP: -5, lfX: 0.05, rfX: -0.05, lfZ: 0, rfZ: 0, rhX: -0.22, rhY: 0.12, rhZ: 0.06, rEl: 0.5, rFist: 0, rRoll: 80, rWr: -12 }]],
  // arms crossed: the left forearm lies in front with its hand on the other arm, the right hand is tucked in at the left one
  fold: [[0, STAND], [18, { ...STAND, hipYaw: -20, lhX: 0.13, lhY: -0.27, lhZ: 0.35, rhX: -0.05, rhY: -0.42, rhZ: 0.24, rEl: 0.2, lEl: 0.5, lFist: 0.2, rFist: 0.35 }], [34, { ...STAND, ...FOLD, lhX: -0.06, lhY: -0.17, lhZ: 0.37, rhX: 0.07, rhY: -0.35, rhZ: 0.21, rEl: 0.3, tFold: 0.15 }], [52, { ...STAND, ...FOLD, tFold: 1 }], [90, { ...STAND, ...FOLD, hdR: 4, tFold: 1 }]],
  clasp: [[0, STAND], [22, { ...STAND, ...CLASP }], [38, { ...STAND, ...CLASP, tClasp: 1 }]],
  wrist: [[0, STAND], [20, { ...STAND, ...WRIST }], [36, { ...STAND, ...WRIST, tWrist: 1 }]],
  hips: [[0, STAND], [22, { ...STAND, ...HIPS }], [40, { ...STAND, ...HIPS, tHips: 1 }]],
  hip: [[0, STAND], [18, { ...STAND, ...HIP }], [34, { ...STAND, ...HIP, tHip: 1 }]],
  waist: [[0, STAND], [20, { ...STAND, ...WAIST }], [36, { ...STAND, ...WAIST, tWaist: 1 }]],
  back: [[0, STAND], [18, { ...STAND, ...BACK }], [38, { ...STAND, ...BACK, tBack: 1 }]],
  cuff: [[0, STAND], [20, { ...STAND, ...CUFF }], [36, { ...STAND, ...CUFF, tCuff: 1 }]],
  fistup: [[0, STAND], [22, { ...STAND, hipY: -0.08, spP: 14, rhX: -0.2, rhY: -0.4, rhZ: 0.14, rFist: 1 }], [34, { ...STAND, spP: -10, hdP: -8, rhX: -0.16, rhY: 0.42, rhZ: 0.14, rEl: 0.5, rFist: 1 }, 'in'], [60, { ...STAND, spP: -8, hdP: -6, rhX: -0.16, rhY: 0.36, rhZ: 0.16, rEl: 0.5, rFist: 1 }], [90, { ...STAND, spP: -10, hdP: -8, rhX: -0.16, rhY: 0.42, rhZ: 0.14, rEl: 0.5, rFist: 1 }]],
  stand: [[0, STAND]],
  // hands that talk or think, without touching anything: here only where they are held, what they do is in gestures.ts
  converse: [[0, STAND], [10, STAND], [36, { ...STAND, rhX: -0.235, rhY: -0.32, rhZ: 0.25, rEl: 0.12, rRoll: 28, rWr: -2, rFist: 0.24 }, 'io']],
  accordion: [[0, STAND], [10, STAND], [38, { ...STAND, lhX: 0.215, lhY: -0.315, lhZ: 0.26, lEl: 0.2, lRoll: 12, lWr: -4, lFist: 0.12, lOpen: 0.2, lFan: 0.22, rhX: -0.205, rhY: -0.3, rhZ: 0.265, rEl: 0.22, rRoll: 16, rWr: -5, rFist: 0.14, rOpen: 0.16, rFan: 0.2 }, 'io']],
  expound: [[0, STAND], [10, STAND], [38, { ...STAND, lhX: 0.2, lhY: -0.355, lhZ: 0.23, lEl: 0.12, lRoll: 40, lWr: -3, lFist: 0.26, rhX: -0.19, rhY: -0.29, rhZ: 0.27, rEl: 0.18, rRoll: 20, rWr: -4, rFist: 0.22 }, 'io']],
  ponder: [[0, STAND], [10, STAND], [44, { ...STAND, hdP: 13, hdYaw: 9, hdR: -4, spP: 4, lhX: 0.105, lhY: -0.325, lhZ: 0.235, lEl: 0.22, lRoll: 4, lWr: 2, lFist: 0.32 }, 'io']],
  // for the story: a pile on both forearms that is higher than the one who carries it, the trunk leans back against it
  carry: [[0, STAND], [22, { ...STAND, hipYaw: 0, hipP: -2, spP: -6, hdP: -8, lhX: 0.14, lhY: -0.36, lhZ: 0.32, lEl: 0.3, lRoll: 105, lWr: -6, lFist: 0.15, rhX: -0.14, rhY: -0.36, rhZ: 0.32, rEl: 0.3, rRoll: 105, rWr: -6, rFist: 0.15 }]],
  // something small between two fingers is held up to the light and turned, the other hand holds the elbow
  inspect: [
    [0, STAND], [26, { ...STAND, hipYaw: -14, spP: 3, hdP: 12, hdYaw: 4, rhX: -0.06, rhY: -0.1, rhZ: 0.35, rEl: 0.3, rRoll: 20, rWr: -6, rFist: 0.3, rPinch: 1, lhX: -0.07, lhY: -0.31, lhZ: 0.24, lEl: 0.45, lRoll: 60, lFist: 0.35 }],
    [70, { ...STAND, hipYaw: -14, spP: 2, hdP: 9, hdYaw: 10, hdR: 6, rhX: -0.03, rhY: -0.07, rhZ: 0.36, rEl: 0.3, rRoll: 64, rWr: 6, rFist: 0.3, rPinch: 1, lhX: -0.06, lhY: -0.31, lhZ: 0.24, lEl: 0.45, lRoll: 60, lFist: 0.35 }],
    [122, { ...STAND, hipYaw: -14, spP: 4, hdP: 13, hdYaw: -2, hdR: -5, rhX: -0.08, rhY: -0.09, rhZ: 0.34, rEl: 0.3, rRoll: -8, rWr: -10, rFist: 0.3, rPinch: 1, lhX: -0.08, lhY: -0.31, lhZ: 0.24, lEl: 0.45, lRoll: 60, lFist: 0.35 }],
    [170, { ...STAND, hipYaw: -14, spP: 2, hdP: 8, hdYaw: 8, hdR: 3, rhX: -0.04, rhY: -0.07, rhZ: 0.36, rEl: 0.3, rRoll: 40, rWr: 0, rFist: 0.3, rPinch: 1, lhX: -0.06, lhY: -0.31, lhZ: 0.24, lEl: 0.45, lRoll: 60, lFist: 0.35 }],
  ],
  // on a chair at a table, the forearms on it
  seat: [[0, { ...STAND, hipYaw: 0, hipY: -0.42, hipP: -4, spP: 5, hdP: 2, lhX: 0.17, lhY: -0.34, lhZ: 0.36, lEl: 0.6, lRoll: -70, lWr: 0, lFist: 0.35, rhX: -0.1, rhY: -0.34, rhZ: 0.38, rEl: 0.6, rRoll: -70, rWr: 0, rFist: 0.35, lfX: 0.13, lfZ: 0.4, lfYaw: 6, rfX: -0.13, rfZ: 0.36, rfYaw: -6, lKn: 0.1, rKn: 0.1 }]],
  // short formal bow of a judoka, then the cuffs are pulled straight
  bow: [[0, STAND], [8, { ...STAND, lhX: 0.2, lhY: -0.6, lhZ: 0.1, rhX: -0.2, rhY: -0.6, rhZ: 0.1, lFist: 0.1, rFist: 0.1, lfZ: 0, rfZ: 0, lfX: 0.06, rfX: -0.06 }], [26, { ...STAND, hipP: 20, hipZ: -0.07, spP: 26, hdP: 40, lhX: 0.15, lhY: -0.5, lhZ: 0.02, rhX: -0.15, rhY: -0.5, rhZ: 0.02, lFist: 0.1, rFist: 0.1, lfZ: 0, rfZ: 0, lfX: 0.06, rfX: -0.06 }], [36, { ...STAND, hipP: 20, hipZ: -0.07, spP: 27, hdP: 40, lhX: 0.15, lhY: -0.5, lhZ: 0.02, rhX: -0.15, rhY: -0.5, rhZ: 0.02, lFist: 0.1, rFist: 0.1, lfZ: 0, rfZ: 0, lfX: 0.06, rfX: -0.06 }], [58, { ...STAND, spP: -3, hdP: 4, lhX: 0.06, lhY: -0.4, lhZ: 0.24, lEl: 0.6, lFist: 0.7, rhX: 0.03, rhY: -0.37, rhZ: 0.17, rEl: 0.7, rFist: 0.6 }], [76, { ...STAND, spP: -4, hdP: 0, lhX: 0.07, lhY: -0.42, lhZ: 0.25, lEl: 0.6, lFist: 0.8, rhX: -0.01, rhY: -0.36, rhZ: 0.14, rEl: 0.8, rFist: 0.7 }], [100, STAND]],
  ...BEATEN,
  // finisher reactions
  lookup: [[0, STAND], [16, { ...STAND, hdP: -34, spP: -8 }, 'out'], [34, { ...STAND, hdP: -46, spP: -12, lhX: 0.24, lhY: -0.3, lhZ: 0.24, rhX: -0.24, rhY: -0.3, rhZ: 0.24, lFist: 0, rFist: 0 }], [52, { ...STAND, hdP: -50, spP: -10, hipY: -0.12, lhX: 0.16, lhY: 0.24, lhZ: 0.14, rhX: -0.16, rhY: 0.24, rhZ: 0.14, lEl: 0.7, rEl: 0.7, lFist: 0, rFist: 0 }, 'in']],
  stuck: [[0, { ...STAND, lfX: 0.1, rfX: -0.1, hipYaw: 0 }], [10, { ...STAND, lfX: 0.26, lfZ: 0.12, lfY: 0.12, rfX: -0.2, rfZ: -0.2, rfY: 0.05, hipYaw: 0 }], [24, { ...STAND, lfX: 0.12, lfZ: -0.2, lfY: 0.05, rfX: -0.26, rfZ: 0.18, rfY: 0.16, hipYaw: 0 }], [40, { ...STAND, lfX: 0.24, lfZ: 0.14, lfY: 0.16, rfX: -0.12, rfZ: -0.16, rfY: 0.02, hipYaw: 0 }], [60, { ...STAND, lfX: 0.2, lfZ: -0.02, lfY: 0.04, rfX: -0.2, rfZ: 0.04, rfY: 0.1, hipYaw: 0 }]],
  flail: [[0, STAND], [6, { ...STAND, lhX: 0.5, lhY: 0.2, rhX: -0.5, rhY: 0.0, lfZ: 0.2, lfY: 0.2, rfZ: -0.2, lFist: 0, rFist: 0 }], [12, { ...STAND, lhX: 0.5, lhY: -0.05, rhX: -0.5, rhY: 0.25, lfZ: -0.2, rfZ: 0.2, rfY: 0.2, lFist: 0, rFist: 0 }], [18, { ...STAND, lhX: 0.5, lhY: 0.25, rhX: -0.5, rhY: 0.0, lfZ: 0.2, lfY: 0.2, rfZ: -0.2, lFist: 0, rFist: 0 }], [24, { ...STAND, lhX: 0.4, lhY: 0.3, rhX: -0.4, rhY: 0.3, lfZ: 0.1, lfY: 0.12, rfZ: -0.1, rfY: 0.05, lFist: 0, rFist: 0, hdP: -20 }], [34, { ...STAND, lhX: 0.3, lhY: 0.5, rhX: -0.3, rhY: 0.5, hdP: -30, lFist: 0, rFist: 0 }]],
  // the opponent has begun an ultimate: a start, a look at what is growing there, then the hands come up
  brace: [
    [0, {}],
    [9, { hipY: -0.03, hipZ: -0.07, hipP: -5, spP: -9, hdP: -16, lhX: 0.19, lhY: -0.27, lhZ: 0.3, rhX: -0.22, rhY: -0.27, rhZ: 0.22, lWr: -20, rWr: -20, lFist: 0.25, rFist: 0.25 }, 'out'],
    [26, { hipY: -0.05, hipZ: -0.09, hipP: -4, spP: -7, hdP: -20, hdYaw: 12, lhX: 0.2, lhY: -0.3, lhZ: 0.28, rhX: -0.23, rhY: -0.3, rhZ: 0.2, lWr: -20, rWr: -20, lFist: 0.35, rFist: 0.35 }],
    [44, { hipY: -0.07, hipZ: -0.1, hipP: -2, spP: -3, hdP: -18, hdYaw: -14, lhX: 0.17, lhY: -0.2, lhZ: 0.32, rhX: -0.2, rhY: -0.22, rhZ: 0.24, lWr: -40, rWr: -40, lFist: 0.2, rFist: 0.2 }],
    [62, { hipY: -0.13, hipZ: -0.1, hipP: 4, spP: 8, hdP: -4, lhX: 0.13, lhY: -0.03, lhZ: 0.35, rhX: -0.13, rhY: -0.07, rhZ: 0.29, lEl: 0.25, rEl: 0.25, lWr: -55, rWr: -55, lFist: 0.1, rFist: 0.1, rfZ: -0.36, rfP: 26 }],
    [90, { hipY: -0.15, hipZ: -0.11, hipP: 4, spP: 12, hdP: 0, lhX: 0.12, lhY: 0.0, lhZ: 0.34, rhX: -0.12, rhY: -0.04, rhZ: 0.28, lEl: 0.25, rEl: 0.25, lWr: -55, rWr: -55, lFist: 0.1, rFist: 0.1, rfZ: -0.36, rfP: 28 }],
  ],
  // the same after a blow that has just sat: no time to raise the hands
  reel: [
    [0, {}],
    [8, { hipZ: -0.12, hipX: -0.03, hipP: -6, spP: -14, spYaw: -12, hdP: -20, hdYaw: -18, lhX: 0.3, lhY: -0.3, lhZ: 0.22, rhX: -0.36, rhY: -0.28, rhZ: 0.04, lWr: 0, lFist: 0.3, rFist: 0.3, rfZ: -0.4, rfP: 22 }, 'out'],
    [24, { hipY: -0.15, hipZ: -0.07, hipX: 0.05, hipR: 4, spP: 20, spR: -8, hdP: 26, hdR: -10, lhX: 0.24, lhY: -0.42, lhZ: 0.24, rhX: -0.3, rhY: -0.4, rhZ: 0.12, lWr: 0, lFist: 0.35, rFist: 0.35, rfZ: -0.4, rfP: 24, lKn: 0.25 }],
    [42, { hipY: -0.12, hipZ: -0.09, hipX: -0.05, hipR: -3, spP: 12, spR: 8, hdP: 14, hdR: 12, hdYaw: 10, lhX: 0.28, lhY: -0.4, lhZ: 0.22, rhX: -0.27, rhY: -0.42, rhZ: 0.16, lWr: 0, lFist: 0.35, rFist: 0.35, rfZ: -0.4, rfP: 20, rKn: 0.3 }],
    [62, { hipY: -0.09, hipZ: -0.11, hipX: 0.01, spP: -2, hdP: -16, hdYaw: 0, lhX: 0.24, lhY: -0.24, lhZ: 0.3, rhX: -0.26, rhY: -0.28, rhZ: 0.2, lWr: -30, rWr: -30, lFist: 0.2, rFist: 0.2, rfZ: -0.4, rfP: 22 }],
    [92, { hipY: -0.1, hipZ: -0.12, spP: -5, hdP: -18, lhX: 0.22, lhY: -0.18, lhZ: 0.32, rhX: -0.24, rhY: -0.22, rhZ: 0.22, lWr: -36, rWr: -36, lFist: 0.15, rFist: 0.15, rfZ: -0.4, rfP: 24 }],
  ],
  // finisher performance of the winner
  powerblast: [
    [0, {}],
    [34, { hipY: -0.26, hipYaw: -10, spP: 40, hdP: 30, lhX: 0.08, lhY: -0.4, lhZ: 0.26, rhX: -0.08, rhY: -0.4, rhZ: 0.26, lEl: 0.7, rEl: 0.7, lWr: 0, lFist: 1 }],
    [96, { hipY: -0.28, hipYaw: -10, spP: 42, hdP: 32, lhX: 0.07, lhY: -0.4, lhZ: 0.24, rhX: -0.07, rhY: -0.4, rhZ: 0.24, lEl: 0.7, rEl: 0.7, lWr: 0, lFist: 1 }],
    [106, { ...STAND, hipYaw: -6, hipY: -0.06, spP: -26, hdP: -30, lhX: 0.62, lhY: -0.04, lhZ: 0.1, lEl: 0.6, lRoll: -70, lFist: 0, rhX: -0.62, rhY: -0.04, rhZ: 0.1, rEl: 0.6, rRoll: -70, rFist: 0, lfX: 0.2, rfX: -0.2 }, 'in'],
    [220, { ...STAND, hipYaw: -6, hipY: -0.05, spP: -24, hdP: -28, lhX: 0.62, lhY: 0.0, lhZ: 0.1, lEl: 0.6, lRoll: -70, lFist: 0, rhX: -0.62, rhY: 0.0, rhZ: 0.1, rEl: 0.6, rRoll: -70, rFist: 0, lfX: 0.2, rfX: -0.2 }],
    [260, STAND],
  ],
  callDown: [
    [0, {}],
    [30, { ...STAND, hipYaw: -10, spP: -14, hdP: -24, lhX: 0.3, lhY: 0.4, lhZ: 0.12, lEl: 0.7, lRoll: 80, lWr: -20, lFist: 0.1, rhX: -0.3, rhY: 0.4, rhZ: 0.12, rEl: 0.7, rRoll: 80, rWr: -20, rFist: 0.1 }, 'out'],
    [66, { ...STAND, hipYaw: -10, spP: -18, hdP: -28, lhX: 0.33, lhY: 0.43, lhZ: 0.06, lEl: 0.7, lRoll: 80, lWr: -30, lFist: 0.25, rhX: -0.33, rhY: 0.43, rhZ: 0.06, rEl: 0.7, rRoll: 80, rWr: -30, rFist: 0.25 }],
    [96, { hipY: -0.22, spP: 30, hipYaw: 0, lhX: 0.13, lhY: -0.42, lhZ: 0.4, lFist: 1, lWr: 0, rhX: -0.13, rhY: -0.42, rhZ: 0.4, rFist: 1, rWr: 0 }, 'in'],
    [150, { hipY: -0.19, spP: 26, hipYaw: 0, lhX: 0.13, lhY: -0.42, lhZ: 0.38, lFist: 1, lWr: 0, rhX: -0.13, rhY: -0.42, rhZ: 0.38, rFist: 1, rWr: 0 }],
    [190, STAND],
    [230, { ...STAND, lhX: 0.12, lhY: -0.4, lhZ: 0.24, rhX: -0.12, rhY: -0.4, rhZ: 0.24, lFist: 0.1, rFist: 0.1, lRoll: 40, rRoll: 40 }],
  ],
};

const cache = new Map<string, Key[]>();
onMotion(() => cache.clear());

export function attackClip(id: string, stance: string, t: Timing): Key[] {
  const key = `${id}|${stance}|${t.s}|${t.a}|${t.r}`;
  let k = cache.get(key);
  if (!k) {
    const a = ATTACKS[id];
    if (!a) throw new Error(`Unknown attack animation "${id}"`);
    k = typeof a === 'function' ? a(t).map(([f, p, ease]) => ({ f, pose: patch(basis(stance, id), p), ease })) : bake(beats(a, basis(stance, id), t), t, a.mass ?? 0.6);
    k = recordedStrike(id, k, t) ?? (typeof a === 'function' ? chain(k, t) : k);
    cache.set(key, k);
  }
  return k;
}

export function sceneClip(id: string, stance: string): Key[] {
  const key = `${id}|${stance}`;
  let k = cache.get(key);
  if (!k) {
    const spec = SCENES[id];
    if (!spec) throw new Error(`Unknown animation "${id}"`);
    k = spec.map(([f, p, ease]) => ({ f, pose: stands(patch(basis(stance, id), p), p, stance), ease }));
    cache.set(key, k);
  }
  return k;
}

export const ATTACK_ANIMS = Object.keys(ATTACKS);
export const SCENE_ANIMS = Object.keys(SCENES);
/** Drawn scenes of somebody who stands about, not of one who fights or falls. */
export const UPRIGHT_ANIMS: ReadonlySet<string> = new Set(SCENE_ANIMS.filter((id) => onStand(SCENES[id][0][1])));
export const airPose = (stance: string): Pose => patch(basis(stance), AIR);
export const crouchPose = (stance: string): Pose => patch(basis(stance), CROUCH);
export const lyingPose = (stance: string): Pose => patch(basis(stance), LYING);
export const standPose = (stance: string): Pose => stands(patch(basis(stance), STAND), STAND, stance);
