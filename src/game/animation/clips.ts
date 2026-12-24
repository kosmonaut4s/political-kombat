import { onMotion } from './motion';
import { type Ease, type Key, makePose, P, patch, type Pose, POSE_SIZE, type PosePatch, sampleClip } from './pose';
import { recordedStrike } from './strikes';

/** Move timing in frames: startup, active, recovery, total. */
export interface Timing { s: number; a: number; r: number; T: number }
type Spec = [frame: number, pose: PosePatch, ease?: Ease];
type ClipFn = (t: Timing) => Spec[];

export type StanceId = 'guard' | 'palm' | 'loose' | 'low';

const GUARD: PosePatch = {
  hipY: -0.075, hipP: 4, hipYaw: -40, spP: 9, spYaw: 6, hdP: 7, hdYaw: -4,
  lhX: 0.08, lhY: -0.1, lhZ: 0.38, lEl: 0.2, lRoll: 25, lFist: 1,
  rhX: -0.21, rhY: -0.06, rhZ: 0.18, rEl: 0.12, rRoll: 25, rFist: 1,
  lfX: 0.08, lfZ: 0.3, lfYaw: 4, lKn: 0.05, rfX: -0.13, rfZ: -0.29, rfP: 14, rfYaw: -48, rKn: 0.15,
};

export const STANCES: Record<StanceId, Pose> = {
  guard: makePose(GUARD),
  // open leading hand held out, rear fist at the cheek
  palm: makePose({ ...GUARD, lhX: 0.06, lhY: -0.14, lhZ: 0.45, lEl: 0.1, lRoll: -10, lWr: -58, lFist: 0.12, rhX: -0.21, rhY: -0.04, rhZ: 0.18, rEl: 0.15 }),
  loose: makePose({ ...GUARD, hipY: -0.05, spP: 5, lhX: 0.12, lhY: -0.24, lhZ: 0.36, lFist: 0.7, rhX: -0.2, rhY: -0.14, rhZ: 0.2, rFist: 0.8, lfZ: 0.25, rfZ: -0.25 }),
  low: makePose({ ...GUARD, hipY: -0.13, spP: 16, hipYaw: -46, lhZ: 0.38, lhY: -0.06, rhX: -0.2, rhY: -0.05, rhZ: 0.2, lfZ: 0.34, rfZ: -0.33, lKn: 0.15 }),
};

const CROUCH: PosePatch = {
  hipY: -0.43, hipZ: -0.04, hipP: 10, hipYaw: -34, spP: 26, spYaw: 6, hdP: 0,
  lhX: 0.09, lhY: -0.06, lhZ: 0.32, lFist: 1, lWr: 0, rhX: -0.09, rhY: -0.08, rhZ: 0.22, rFist: 1,
  lfX: 0.13, lfZ: 0.26, lfYaw: 18, lKn: 0.35, rfX: -0.17, rfZ: -0.24, rfP: 42, rfYaw: -30, rKn: 0.3,
};
const AIR: PosePatch = {
  hipY: 0, spP: 16, hipP: 6, hdP: 8, lhX: 0.22, lhY: -0.1, lhZ: 0.3, rhX: -0.22, rhY: -0.12, rhZ: 0.22, lWr: 0, lFist: 1,
  lfX: 0.09, lfY: 0.4, lfZ: 0.14, lfP: 25, rfX: -0.11, rfY: 0.3, rfZ: -0.22, rfP: 35,
};
/** Relaxed upright posture, used by intros, victories and menus. */
const STAND: PosePatch = {
  hipY: -0.012, hipZ: 0, hipP: 0, hipYaw: -18, spP: -2, spYaw: 6, hdP: 0, hdYaw: -6,
  lhX: 0.27, lhY: -0.63, lhZ: 0.05, lEl: 0.35, lRoll: 0, lWr: 0, lFist: 0.35, rhX: -0.27, rhY: -0.63, rhZ: 0.03, rEl: 0.35, rRoll: 0, rWr: 0, rFist: 0.35,
  lfX: 0.12, lfY: 0, lfZ: 0.06, lfP: 0, lfYaw: 10, lKn: 0, rfX: -0.12, rfY: 0, rfZ: -0.05, rfP: 0, rfYaw: -24, rKn: 0,
};
const LYING: PosePatch = {
  rtP: -90, hipY: -0.815, hipP: 0, hipYaw: 0, spP: 4, spYaw: 0, hdP: -6, hdYaw: 25,
  lhX: 0.5, lhY: -0.18, lhZ: -0.05, lEl: 1, lFist: 0.3, lWr: 0, rhX: -0.42, rhY: -0.42, rhZ: -0.03, rEl: 1, rFist: 0.3,
  lfX: 0.15, lfY: -0.72, lfZ: -0.07, lfP: 24, lfYaw: 28, lKn: 0.1, rfX: -0.14, rfY: -0.5, rfZ: -0.06, rfP: 14, rfYaw: -16, rKn: 0.1,
};
const KNEEL: PosePatch = {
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

/** When the wind-up ends. The blow itself takes four and a half frames at least, less would be a jump and not a movement. */
const windUp = (s: number, share = 0.55): number => Math.min(s * share, Math.max(s * 0.25, s - 4.5));

/** Stance -> wind-up -> contact -> short hold -> back to stance; `draw` is where a leg is drawn in to before it is put down. */
const atk = (wind: PosePatch, contact: PosePatch, follow?: PosePatch, draw?: PosePatch): ClipFn => (t) => [
  [0, {}],
  [windUp(t.s), wind, 'out'],
  [t.s, contact, 'in'],
  [t.s + t.a * 0.6, { ...contact, ...follow }, 'out'],
  [t.s + t.a + t.r * 0.22, { ...contact, ...follow }],
  ...(draw ? [[t.s + t.a + t.r * 0.56, draw, 'io'] satisfies Spec] : []),
  [t.T, {}, 'io'],
];
const from = (base: PosePatch, fn: ClipFn): ClipFn => (t) => fn(t).map(([f, p, e]) => [f, { ...base, ...p }, e]);

const PUNCH_R: PosePatch = { hipYaw: 30, spYaw: 24, hipZ: 0.11, hipY: -0.11, spP: 13, rhX: 0.0, rhY: -0.05, rhZ: 0.72, rEl: 0.5, rRoll: 75, rFist: 1, rfP: 42, rfYaw: -18, lhX: 0.12, lhY: -0.08, lhZ: 0.2, lWr: 0, lFist: 1 };
const PUNCH_L: PosePatch = { hipYaw: -62, spYaw: -16, hipZ: 0.07, spP: 10, lhX: 0.0, lhY: -0.04, lhZ: 0.7, lEl: 0.45, lRoll: 75, lWr: 0, lFist: 1, lfZ: 0.36 };

const ATTACKS: Record<string, ClipFn> = {
  jab: atk({ lhZ: 0.26, lhY: -0.12, hipYaw: -32, lWr: 0, lFist: 1 }, PUNCH_L),
  cross: atk({ rhZ: 0.12, rhY: -0.12, rhX: -0.18, hipYaw: -50, lWr: 0 }, PUNCH_R),
  elbow: atk({ hipYaw: -52, rhX: -0.22, rhY: -0.06, rhZ: 0.08, rEl: 0.9 }, { hipYaw: 48, spYaw: 34, hipZ: 0.16, hipY: -0.12, spP: 14, rhX: 0.1, rhY: -0.15, rhZ: 0.24, rEl: 1.7, rFist: 1, rfP: 45, rfYaw: -10, lhX: 0.16, lhY: -0.06, lhZ: 0.2, lFist: 1, lWr: 0 }),
  hook: atk(
    { hipYaw: -66, spYaw: -24, hipY: -0.13, rhX: -0.42, rhY: -0.16, rhZ: -0.02, rEl: 0.8, rFist: 1, lhZ: 0.3, lWr: 0, lFist: 1 },
    { hipYaw: 34, spYaw: 30, hipZ: 0.13, hipY: -0.12, spP: 14, rhX: 0.02, rhY: 0.0, rhZ: 0.62, rEl: 1, rRoll: 40, rFist: 1, rfP: 45, rfYaw: -12, lhX: 0.14, lhY: -0.1, lhZ: 0.16, lFist: 1, lWr: 0 },
    { hipYaw: 52, spYaw: 38, rhX: 0.26, rhY: -0.06, rhZ: 0.44, rFist: 1 },
  ),
  frontkick: atk(
    { hipY: -0.02, hipP: -4, lfX: 0.05, lfY: 0.62, lfZ: 0.3, lfP: 10, spP: 6, rfZ: -0.16, rfP: 0 },
    { hipY: -0.015, hipP: -20, hipZ: 0.05, spP: -2, hdP: 10, lfX: 0.02, lfY: 0.86, lfZ: 0.9, lfP: -12, rfZ: -0.13, rfP: 0, rfYaw: -65, lhX: 0.24, lhY: -0.24, lhZ: 0.2, lWr: 0, lFist: 1, rhZ: 0.26 },
  ),
  roundhouse: atk(
    { hipY: -0.05, hipYaw: 8, rfX: -0.34, rfY: 0.5, rfZ: -0.1, rfP: 35, rKn: 0.4, lfYaw: 55, lfZ: 0.2, lhX: 0.2, lWr: 0 },
    { hipY: 0.0, hipYaw: 86, hipR: 20, hipP: 0, hipZ: 0.05, spP: 4, spYaw: -30, spR: 16, hdYaw: 6, hdR: 6, rfX: 0.06, rfY: 1.38, rfZ: 0.74, rfP: 46, rKn: -2.2, lfX: 0.02, lfZ: 0.06, lfYaw: 100, lfP: 12, rhX: -0.42, rhY: -0.42, rhZ: -0.1, rEl: 0.8, lhX: 0.12, lhY: -0.04, lhZ: 0.2, lFist: 1, lWr: 0 },
    { hipYaw: 104, rfX: 0.4, rfY: 1.2, rfZ: 0.6 },
    { hipYaw: 40, hipR: 6, hipP: 0, spYaw: -6, spP: 10, rfX: -0.24, rfY: 0.52, rfZ: 0.26, rfP: 28, rKn: -0.6, lfX: 0.06, lfZ: 0.1, lfYaw: 60, lhX: 0.14, lhY: -0.1, lhZ: 0.26, lFist: 1, lWr: 0 },
  ),
  crouchjab: from(CROUCH, atk({ lhZ: 0.2 }, { hipYaw: -62, spYaw: -14, lhX: 0.0, lhY: 0.0, lhZ: 0.68, lEl: 0.45, lRoll: 75, lWr: 0, lFist: 1, hipZ: 0.05 })),
  crouchkick: from(CROUCH, atk({ lfY: 0.18, lfZ: 0.3, hipZ: -0.08 }, { hipY: -0.5, hipZ: -0.16, hipP: -10, spP: 18, lfX: 0.03, lfY: 0.07, lfZ: 0.86, lfP: -8, lKn: 0, rhX: -0.3, rhY: -0.52, rhZ: -0.12, rFist: 0.1 })),
  uppercut: from(CROUCH, (t) => [
    [0, {}],
    [t.s * 0.5, { hipY: -0.5, spP: 34, hipYaw: -58, rhX: -0.2, rhY: -0.52, rhZ: 0.02, rEl: 0.2, rRoll: -70 }, 'out'],
    [t.s, { hipY: 0.03, hipP: -6, hipYaw: 32, hipZ: 0.12, spP: -10, spYaw: 26, hdP: -12, rhX: 0.0, rhY: 0.3, rhZ: 0.42, rEl: 0.1, rRoll: -80, rFist: 1, rfP: 55, rfZ: -0.2, rfYaw: -10, lfP: 10, lhX: 0.16, lhY: -0.3, lhZ: 0.16 }, 'in'],
    [t.s + t.a, { hipY: 0.06, hipP: -8, hipYaw: 46, hipZ: 0.12, spP: -16, spYaw: 32, hdP: -18, rhX: 0.04, rhY: 0.44, rhZ: 0.26, rEl: 0.1, rRoll: -80, rFist: 1, rfP: 58, rfZ: -0.18, rfYaw: 0, lfP: 14, lhX: 0.2, lhY: -0.34, lhZ: 0.12 }, 'out'],
    [t.s + t.a + t.r * 0.35, { hipY: -0.06, hipYaw: 20, spP: 4, rhY: 0.2, rhZ: 0.24, rfP: 30 }],
    [t.T, { hipY: -0.075, spP: 9 }],
  ]),
  // the rear leg swings round the outside, the body turns with it on the ball of the other foot and comes out in front again
  sweep: from(CROUCH, (t) => {
    const low: PosePatch = { hipY: -0.52, spP: 28, spYaw: -18, lfX: 0.05, lfZ: 0.05, lfYaw: 50, lfP: 34, lKn: 0.3, lhX: 0.32, lhY: -0.3, lhZ: 0.16, lFist: 0.3, lEl: 0.7, rhX: -0.36, rhY: -0.26, rhZ: 0.06, rEl: 0.8 };
    return [
      [0, {}],
      [t.s * 0.42, { hipY: -0.5, hipYaw: -52, spP: 32, lfX: 0.08, lfZ: 0.12, lfP: 10, rfX: -0.34, rfY: 0.05, rfZ: -0.36, rfP: 26, lhX: 0.2, lhY: -0.22, lhZ: 0.26, rhX: -0.24, rhY: -0.2, rhZ: 0.1 }, 'out'],
      [t.s * 0.72, { ...low, hipYaw: 8, lfYaw: 20, rfX: -0.68, rfY: 0.07, rfZ: 0.24, rfP: 26, rKn: -1 }, 'lin'],
      [t.s, { ...low, hipYaw: 62, rfX: 0.0, rfY: 0.06, rfZ: 0.98, rfP: 30, rKn: -1.5 }, 'lin'],
      [t.s + t.a, { ...low, hipYaw: 74, rtYaw: 62, rfX: 0.06, rfY: 0.06, rfZ: 0.94, rfP: 30, rKn: -1.5 }, 'lin'],
      [t.s + t.a + t.r * 0.42, { ...low, hipYaw: 20, spYaw: 0, rtYaw: 290, lfYaw: 14, lfP: 24, rfX: -0.2, rfY: 0.07, rfZ: 0.36, rfP: 20, rKn: 0 }, 'lin'],
      [t.s + t.a + t.r * 0.66, { hipY: -0.46, rtYaw: 356, rfY: 0.03, rfZ: -0.14 }, 'out'],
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
  counter: (t) => [
    [0, {}],
    [t.s, { hipYaw: -58, hipZ: -0.08, hipY: -0.12, spP: 2, lhX: 0.02, lhY: 0.0, lhZ: 0.46, lEl: 0.3, lRoll: -20, lWr: -62, lFist: 0, rhX: -0.2, rhY: -0.34, rhZ: 0.06, rEl: 0.35, rRoll: -60, rFist: 0, hdP: 2 }, 'out'],
    [t.s + t.a, { hipYaw: -60, hipZ: -0.09, hipY: -0.13, spP: 1, lhX: 0.03, lhY: 0.02, lhZ: 0.45, lEl: 0.3, lRoll: -20, lWr: -62, lFist: 0, rhX: -0.2, rhY: -0.34, rhZ: 0.05, rEl: 0.35, rRoll: -60, rFist: 0, hdP: 2 }],
    [t.T, {}],
  ],
  palm: atk(
    { hipYaw: -60, hipY: -0.14, spP: 4, rhX: -0.24, rhY: -0.32, rhZ: 0.0, rRoll: -50, rFist: 0, lhX: 0.02, lhY: -0.02, lhZ: 0.42, lWr: -50, lFist: 0 },
    { hipYaw: 34, hipY: -0.2, hipZ: 0.24, spP: 16, spYaw: 26, rhX: 0.0, rhY: -0.08, rhZ: 0.7, rEl: 0.3, rRoll: -20, rWr: -72, rFist: 0, lhX: 0.2, lhY: -0.4, lhZ: 0.02, lWr: 0, lFist: 1, lfZ: 0.5, lKn: 0.1, rfP: 40, rfYaw: -20, rfZ: -0.36 },
  ),
  // ---------------------------------------------------------------- specials
  cast: atk(
    { hipYaw: -66, spYaw: -20, hipY: -0.15, lhX: -0.2, lhY: -0.36, lhZ: 0.1, rhX: -0.28, rhY: -0.4, rhZ: 0.02, lFist: 0.1, rFist: 0.1, lWr: -20, rWr: -20 },
    { hipYaw: 10, spYaw: 4, hipY: -0.16, hipZ: 0.16, spP: 16, lhX: 0.09, lhY: -0.1, lhZ: 0.6, rhX: -0.07, rhY: -0.12, rhZ: 0.62, lEl: 0.4, rEl: 0.4, lRoll: -20, rRoll: -20, lWr: -68, rWr: -68, lFist: 0, rFist: 0, lfZ: 0.42, rfP: 35 },
  ),
  raute: (t) => [
    [0, {}],
    [t.s * 0.55, { hipYaw: -12, hipY: -0.03, spP: -2, spYaw: 0, hdP: 4, lhX: 0.12, lhY: -0.36, lhZ: 0.27, rhX: -0.12, rhY: -0.36, rhZ: 0.27, lEl: 0.55, rEl: 0.55, lRoll: -14, rRoll: -14, lWr: 0, rWr: 0, lFist: 0.05, rFist: 0.05 }, 'out'],
    [t.s * 0.8, { hipYaw: -12, hipY: -0.05, spP: -4, spYaw: 0, hdP: 6, lhX: 0.12, lhY: -0.33, lhZ: 0.24, rhX: -0.12, rhY: -0.33, rhZ: 0.24, lEl: 0.55, rEl: 0.55, lRoll: -14, rRoll: -14, lWr: 0, rWr: 0, lFist: 0.05, rFist: 0.05 }],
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
    { rhX: 0.14, rhY: -0.3, rhZ: 0.56, rWr: 25, rFist: 1, spP: 28 },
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
  lunge: atk(
    { hipY: -0.2, hipYaw: -66, spYaw: -18, spP: 16, rhX: -0.28, rhY: -0.2, rhZ: -0.1, lhX: 0.02, lhY: -0.02, lhZ: 0.44, lWr: -40, lFist: 0 },
    { ...PUNCH_R, hipY: -0.24, hipZ: 0.28, spP: 22, lfZ: 0.58, lKn: 0.1, rfZ: -0.44, rfP: 48 },
  ),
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

/** Alternating punches for multi-hit rushes: one contact every `gap` frames after the first. The trunk only turns as far as it gets in that time. */
function flurry(t: Timing, gap: number): Spec[] {
  const out: Spec[] = [], n = Math.round((t.a - 4) / gap), run: PosePatch = { hipZ: 0.16, hipY: -0.14, spP: 18 };
  const left: PosePatch = { ...PUNCH_L, ...run, hipYaw: -34, spYaw: -14, lhZ: 0.66, rhX: -0.2, rhY: -0.08, rhZ: 0.2, lfZ: 0.5, rfZ: -0.24 }, right: PosePatch = { ...PUNCH_R, ...run, hipYaw: 14, spYaw: 18, rhZ: 0.68, lhX: 0.17, lhZ: 0.24, lfZ: 0.34, rfZ: -0.42 };
  for (let i = 1; i <= n; i++) out.push([t.s + i * gap, i % 2 ? left : right, 'io']);
  out.push([t.s + n * gap + 6, n % 2 ? left : right, 'out']);
  return out;
}

/** Clips that are not tied to attack timing. The last key holds, `loop` clips are handled in Animator. */
const SCENES: Record<string, Spec[]> = {
  // hit reactions
  hitHigh: [[0, {}], [3, { spP: -16, hipP: -4, hdP: -26, hdYaw: 14, hipZ: -0.08, lhX: 0.2, lhY: -0.22, lhZ: 0.26, rhX: -0.2, rhY: -0.24, rhZ: 0.18, lWr: 0, lFist: 0.5, rFist: 0.5 }, 'out'], [12, { spP: -8, hdP: -10, hipZ: -0.05, lhY: -0.18, lWr: 0 }], [22, {}]],
  hitMid: [[0, {}], [3, { spP: 34, hipP: 8, hipZ: -0.14, hipY: -0.12, hdP: 28, lhX: 0.1, lhY: -0.36, lhZ: 0.2, rhX: -0.1, rhY: -0.38, rhZ: 0.18, lWr: 0, lFist: 0.6, rFist: 0.6 }, 'out'], [12, { spP: 24, hipZ: -0.08, hdP: 18, lhY: -0.3, rhY: -0.3, lhZ: 0.24, lWr: 0 }], [22, {}]],
  hitChest: [[0, {}], [3, { spP: -14, hipP: -2, hipZ: -0.13, hipY: -0.1, hdP: 20, lhX: 0.2, lhY: -0.2, lhZ: 0.36, rhX: -0.2, rhY: -0.2, rhZ: 0.32, lWr: 0, lFist: 0.5, rFist: 0.5 }, 'out'], [11, { spP: 12, hipZ: -0.1, hipY: -0.11, hdP: 10, lhY: -0.24, lhZ: 0.28, rhY: -0.24, lWr: 0 }], [22, {}]],
  // the struck leg gives way, the arms fly out to keep the balance
  hitLeg: [[0, {}], [4, { hipY: -0.24, hipX: 0.05, hipR: 9, hipP: 10, spP: 26, spR: -10, hdP: 14, hdR: -8, lKn: -0.35, lfP: 20, lfZ: 0.24, lhX: 0.34, lhY: -0.3, lhZ: 0.24, rhX: -0.38, rhY: -0.2, rhZ: 0.1, lWr: 0, lFist: 0.4, rFist: 0.4 }, 'out'], [13, { hipY: -0.17, hipX: 0.02, hipR: 4, spP: 20, spR: -5, hdP: 8, lhX: 0.2, lhY: -0.24, rhX: -0.28, rhY: -0.18, rhZ: 0.14, lWr: 0, lFist: 0.6 }], [24, {}]],
  hitHeavy: [[0, {}], [4, { spP: -10, spYaw: -44, spR: -12, hipYaw: -68, hipP: -6, hipZ: -0.16, hdP: -10, hdYaw: -58, hdR: -16, lhX: 0.26, lhY: -0.22, lhZ: 0.3, rhX: -0.4, rhY: -0.3, rhZ: 0.02, lWr: 0, lFist: 0.3, rFist: 0.3, rfZ: -0.42, rfP: 10 }, 'out'], [15, { spP: 4, spYaw: -24, hipYaw: -56, hipZ: -0.12, hdYaw: -30, lhY: -0.24, lhX: 0.2, rhX: -0.26, rhY: -0.28, lWr: 0, lFist: 0.4, rFist: 0.5, rfZ: -0.4 }], [28, {}]],
  // the opponent's hand has closed around fist or foot: a start, then the body is pulled after its own limb
  heldArmR: [
    [0, { hipYaw: 26, spYaw: 20, hipZ: 0.1, hipY: -0.11, spP: 10, hdP: -6, rhX: 0, rhY: -0.04, rhZ: 0.62, rEl: 0.5, rRoll: 75, rFist: 1, rfP: 38, rfYaw: -18, lhX: 0.18, lhY: -0.12, lhZ: 0.22, lWr: 0, lFist: 0.8 }],
    [4, { hipYaw: 22, spYaw: 16, hipZ: 0.05, hipY: -0.1, spP: 3, hdP: -14, rhX: 0, rhY: -0.04, rhZ: 0.62, rEl: 0.5, rRoll: 75, rFist: 1, rfP: 32, rfYaw: -18, lhX: 0.26, lhY: -0.18, lhZ: 0.2, lWr: 0, lFist: 0.5 }, 'out'],
    [12, { hipYaw: 34, spYaw: 30, hipZ: 0.1, hipY: -0.19, spP: 24, hdP: -18, rhX: 0.02, rhY: -0.2, rhZ: 0.62, rEl: 0.5, rRoll: 60, rFist: 0.8, rfP: 48, rfYaw: -14, lfZ: 0.34, lhX: 0.36, lhY: -0.16, lhZ: 0.1, lWr: 0, lFist: 0.3 }],
    [21, { hipYaw: 0, spYaw: 6, hipZ: 0.08, hipY: -0.14, spP: 18, hdP: -6, rhX: -0.1, rhY: -0.2, rhZ: 0.36, lhX: 0.22, lhY: -0.16, lhZ: 0.22, lWr: 0, lFist: 0.6 }], [34, {}],
  ],
  heldArmL: [
    [0, { hipYaw: -62, spYaw: -14, hipZ: 0.07, spP: 8, hdP: -4, lhX: 0, lhY: -0.04, lhZ: 0.62, lEl: 0.45, lRoll: 75, lWr: 0, lFist: 1, lfZ: 0.34, rhX: -0.18, rhY: -0.16, rhZ: 0.18 }],
    [4, { hipYaw: -58, spYaw: -10, hipZ: 0.03, spP: 1, hdP: -13, lhX: 0, lhY: -0.04, lhZ: 0.62, lEl: 0.45, lRoll: 75, lWr: 0, lFist: 1, lfZ: 0.34, rhX: -0.27, rhY: -0.2, rhZ: 0.14, rFist: 0.5 }, 'out'],
    [12, { hipYaw: -72, spYaw: -24, hipZ: 0.09, hipY: -0.18, spP: 22, hdP: -18, lhX: -0.02, lhY: -0.2, lhZ: 0.6, lEl: 0.45, lRoll: 60, lWr: 0, lFist: 0.8, lfZ: 0.38, rhX: -0.38, rhY: -0.18, rhZ: 0.02, rFist: 0.3, rfP: 44 }],
    [21, { hipZ: 0.07, hipY: -0.13, spP: 17, hdP: -6, lhX: 0.08, lhY: -0.18, lhZ: 0.36, lWr: 0, lFist: 0.7, rhX: -0.24, rhY: -0.18, rhZ: 0.16 }], [34, {}],
  ],
  heldLegR: [
    [0, { hipY: -0.01, hipYaw: 70, hipR: 8, hipP: -8, hipZ: 0.03, spP: 4, spYaw: -26, hdP: 4, rfX: 0.04, rfY: 1.0, rfZ: 0.78, rfP: 20, rKn: -1, lfX: 0.02, lfZ: 0.04, lfYaw: 80, lfP: 8, lhX: 0.3, lhY: -0.1, lhZ: 0.24, lWr: 0, lFist: 0.4, rhX: -0.42, rhY: -0.26, rhZ: 0, rEl: 0.8, rFist: 0.4 }],
    [5, { hipY: -0.04, hipYaw: 64, hipR: 6, hipP: -10, hipZ: 0, spP: 12, spYaw: -22, hdP: 0, rfX: 0.04, rfY: 0.98, rfZ: 0.78, rfP: 20, rKn: -1, lfX: 0.02, lfZ: 0.04, lfYaw: 80, lfP: 10, lhX: 0.44, lhY: -0.02, lhZ: 0.14, lWr: 0, lFist: 0.2, rhX: -0.46, rhY: -0.08, rhZ: 0.1, rEl: 0.9, rFist: 0.2 }, 'out'],
    [12, { hipY: -0.07, hipYaw: 66, hipR: 4, hipP: -14, hipZ: 0.1, spP: -4, spYaw: -18, hdP: 14, rfX: 0.04, rfY: 0.94, rfZ: 0.8, rfP: 16, rKn: -1, lfX: 0.02, lfZ: 0.12, lfYaw: 74, lfP: 30, lhX: 0.4, lhY: 0.1, lhZ: 0.1, lWr: 0, lFist: 0.1, rhX: -0.46, rhY: 0.06, rhZ: 0.06, rEl: 0.9, rFist: 0.1 }],
    [22, { hipYaw: 20, hipY: -0.1, spP: 14, rfX: -0.12, rfY: 0.3, rfZ: 0.3, rfP: 16, lfYaw: 40, lhX: 0.26, lhY: -0.12, lhZ: 0.2, lWr: 0, lFist: 0.5, rhX: -0.28, rhY: -0.12, rhZ: 0.16 }], [34, {}],
  ],
  heldLegL: [
    [0, { hipY: -0.015, hipP: -16, hipZ: 0.04, spP: 0, hdP: 8, lfX: 0.02, lfY: 0.86, lfZ: 0.86, lfP: -8, rfZ: -0.13, rfYaw: -65, lhX: 0.26, lhY: -0.2, lhZ: 0.2, lWr: 0, lFist: 0.5, rhX: -0.3, rhY: -0.2, rhZ: 0.16, rFist: 0.5 }],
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
    [48, { ...KNEEL, rtP: 74, hipY: -0.74, hipP: 0, spP: 2, hdP: -20, hdYaw: 50, lhX: 0.36, lhY: 0.06, lhZ: 0.02, lEl: 1, rhX: -0.34, rhY: -0.28, rhZ: 0.02, rEl: 1, lfY: -0.62, lfZ: -0.04, rfY: -0.6, rfZ: -0.04, lfP: 60, rfP: 60 }, 'in'],
    [53, { ...KNEEL, rtP: 88, hipY: -0.81, hipP: 0, spP: 0, hdP: -16, hdYaw: 60, lhX: 0.38, lhY: 0.08, lhZ: 0.0, lEl: 1, rhX: -0.34, rhY: -0.3, rhZ: 0.0, rEl: 1, lfX: 0.16, rfX: -0.13, lfY: -0.82, lfZ: 0, rfY: -0.82, rfZ: 0, lfP: 64, rfP: 64 }, 'out'],
  ],
  kneel: [[0, {}], [22, { ...KNEEL, spP: 12, hdP: 14 }, 'io'], [50, KNEEL]],
  // intros and victories
  raute: [[0, STAND], [14, STAND], [38, { ...STAND, spP: -1, lhX: 0.12, lhY: -0.35, lhZ: 0.25, rhX: -0.12, rhY: -0.35, rhZ: 0.25, lEl: 0.55, rEl: 0.55, lRoll: -14, rRoll: -14, lWr: 0, rWr: 0, lFist: 0.05, rFist: 0.05 }]],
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
  // arms crossed: the left forearm lies in front of the right one, elbows low, and each hand rests on the other arm
  fold: [
    [0, STAND],
    [16, { ...STAND, hipYaw: -20, lhX: 0.12, lhY: -0.3, lhZ: 0.34, lEl: 0.5, lFist: 0.2, rhX: -0.12, rhY: -0.34, rhZ: 0.28, rEl: 0.5, rFist: 0.2 }],
    [36, { ...STAND, hipYaw: -24, spP: -4, hdP: 4, lhX: -0.017, lhY: -0.242, lhZ: 0.319, lEl: 0.215, lFist: 0.3, lRoll: 35, lWr: 39, rhX: -0.06, rhY: -0.301, rhZ: 0.257, rEl: 0.7, rFist: 0.35, rRoll: 28, rWr: 47 }, 'io'],
    [90, { ...STAND, hipYaw: -24, spP: -6, hdP: 2, hdR: 4, lhX: -0.017, lhY: -0.236, lhZ: 0.319, lEl: 0.215, lFist: 0.3, lRoll: 35, lWr: 39, rhX: -0.06, rhY: -0.295, rhZ: 0.257, rEl: 0.7, rFist: 0.35, rRoll: 28, rWr: 47 }],
  ],
  fistup: [[0, STAND], [22, { ...STAND, hipY: -0.08, spP: 14, rhX: -0.2, rhY: -0.4, rhZ: 0.14, rFist: 1 }], [34, { ...STAND, spP: -10, hdP: -8, rhX: -0.16, rhY: 0.42, rhZ: 0.14, rEl: 0.5, rFist: 1 }, 'in'], [60, { ...STAND, spP: -8, hdP: -6, rhX: -0.16, rhY: 0.36, rhZ: 0.16, rEl: 0.5, rFist: 1 }], [90, { ...STAND, spP: -10, hdP: -8, rhX: -0.16, rhY: 0.42, rhZ: 0.14, rEl: 0.5, rFist: 1 }]],
  stand: [[0, STAND]],
  // short formal bow of a judoka, then the cuffs are pulled straight
  bow: [[0, STAND], [8, { ...STAND, lhX: 0.2, lhY: -0.6, lhZ: 0.1, rhX: -0.2, rhY: -0.6, rhZ: 0.1, lFist: 0.1, rFist: 0.1, lfZ: 0, rfZ: 0, lfX: 0.06, rfX: -0.06 }], [26, { ...STAND, hipP: 20, hipZ: -0.07, spP: 26, hdP: 40, lhX: 0.15, lhY: -0.5, lhZ: 0.02, rhX: -0.15, rhY: -0.5, rhZ: 0.02, lFist: 0.1, rFist: 0.1, lfZ: 0, rfZ: 0, lfX: 0.06, rfX: -0.06 }], [36, { ...STAND, hipP: 20, hipZ: -0.07, spP: 27, hdP: 40, lhX: 0.15, lhY: -0.5, lhZ: 0.02, rhX: -0.15, rhY: -0.5, rhZ: 0.02, lFist: 0.1, rFist: 0.1, lfZ: 0, rfZ: 0, lfX: 0.06, rfX: -0.06 }], [58, { ...STAND, spP: -3, hdP: 4, lhX: 0.06, lhY: -0.4, lhZ: 0.24, lEl: 0.6, lFist: 0.7, rhX: 0.03, rhY: -0.37, rhZ: 0.17, rEl: 0.7, rFist: 0.6 }], [76, { ...STAND, spP: -4, hdP: 0, lhX: 0.07, lhY: -0.42, lhZ: 0.25, lEl: 0.6, lFist: 0.8, rhX: -0.01, rhY: -0.36, rhZ: 0.14, rEl: 0.8, rFist: 0.7 }], [100, STAND]],
  // finisher reactions
  lookup: [[0, STAND], [16, { ...STAND, hdP: -34, spP: -8 }, 'out'], [34, { ...STAND, hdP: -46, spP: -12, lhX: 0.24, lhY: -0.3, lhZ: 0.24, rhX: -0.24, rhY: -0.3, rhZ: 0.24, lFist: 0, rFist: 0 }], [52, { ...STAND, hdP: -50, spP: -10, hipY: -0.12, lhX: 0.16, lhY: 0.24, lhZ: 0.14, rhX: -0.16, rhY: 0.24, rhZ: 0.14, lEl: 0.7, rEl: 0.7, lFist: 0, rFist: 0 }, 'in']],
  stuck: [[0, { ...STAND, lfX: 0.1, rfX: -0.1, hipYaw: 0 }], [10, { ...STAND, lfX: 0.26, lfZ: 0.12, lfY: 0.12, rfX: -0.2, rfZ: -0.2, rfY: 0.05, hipYaw: 0 }], [24, { ...STAND, lfX: 0.12, lfZ: -0.2, lfY: 0.05, rfX: -0.26, rfZ: 0.18, rfY: 0.16, hipYaw: 0 }], [40, { ...STAND, lfX: 0.24, lfZ: 0.14, lfY: 0.16, rfX: -0.12, rfZ: -0.16, rfY: 0.02, hipYaw: 0 }], [60, { ...STAND, lfX: 0.2, lfZ: -0.02, lfY: 0.04, rfX: -0.2, rfZ: 0.04, rfY: 0.1, hipYaw: 0 }]],
  flail: [[0, STAND], [6, { ...STAND, lhX: 0.5, lhY: 0.2, rhX: -0.5, rhY: 0.0, lfZ: 0.2, lfY: 0.2, rfZ: -0.2, lFist: 0, rFist: 0 }], [12, { ...STAND, lhX: 0.5, lhY: -0.05, rhX: -0.5, rhY: 0.25, lfZ: -0.2, rfZ: 0.2, rfY: 0.2, lFist: 0, rFist: 0 }], [18, { ...STAND, lhX: 0.5, lhY: 0.25, rhX: -0.5, rhY: 0.0, lfZ: 0.2, lfY: 0.2, rfZ: -0.2, lFist: 0, rFist: 0 }], [24, { ...STAND, lhX: 0.4, lhY: 0.3, rhX: -0.4, rhY: 0.3, lfZ: 0.1, lfY: 0.12, rfZ: -0.1, rfY: 0.05, lFist: 0, rFist: 0, hdP: -20 }], [34, { ...STAND, lhX: 0.3, lhY: 0.5, rhX: -0.3, rhY: 0.5, hdP: -30, lFist: 0, rFist: 0 }]],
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

export function attackClip(id: string, stance: StanceId, t: Timing): Key[] {
  const key = `${id}|${stance}|${t.s}|${t.a}|${t.r}`;
  let k = cache.get(key);
  if (!k) {
    const fn = ATTACKS[id];
    if (!fn) throw new Error(`Unknown attack animation "${id}"`);
    k = fn(t).map(([f, p, ease]) => ({ f, pose: patch(STANCES[stance], p), ease }));
    k = recordedStrike(id, k, t) ?? chain(k, t);
    cache.set(key, k);
  }
  return k;
}

export function sceneClip(id: string, stance: StanceId): Key[] {
  const key = `${id}|${stance}`;
  let k = cache.get(key);
  if (!k) {
    const spec = SCENES[id];
    if (!spec) throw new Error(`Unknown animation "${id}"`);
    k = spec.map(([f, p, ease]) => ({ f, pose: patch(STANCES[stance], p), ease }));
    cache.set(key, k);
  }
  return k;
}

export const ATTACK_ANIMS = Object.keys(ATTACKS);
export const SCENE_ANIMS = Object.keys(SCENES);
export const airPose = (stance: StanceId): Pose => patch(STANCES[stance], AIR);
export const crouchPose = (stance: StanceId): Pose => patch(STANCES[stance], CROUCH);
export const lyingPose = (stance: StanceId): Pose => patch(STANCES[stance], LYING);
export const standPose = (stance: StanceId): Pose => patch(STANCES[stance], STAND);
