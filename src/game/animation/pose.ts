/**
 * A pose is a flat vector, so clips blend with plain arithmetic.
 * Lengths are metres for a 1.75 m reference body, angles are degrees.
 * Canonical poses use an orthodox stance: +z is forward, +x the character's left.
 */
export const P = {
  hipX: 0, hipY: 1, hipZ: 2, hipP: 3, hipYaw: 4, hipR: 5,
  spP: 6, spYaw: 7, spR: 8, hdP: 9, hdYaw: 10, hdR: 11,
  lhX: 12, lhY: 13, lhZ: 14, lEl: 15, lRoll: 16, lWr: 17, lFist: 18,
  rhX: 19, rhY: 20, rhZ: 21, rEl: 22, rRoll: 23, rWr: 24, rFist: 25,
  lfX: 26, lfY: 27, lfZ: 28, lfP: 29, lfYaw: 30, lKn: 31,
  rfX: 32, rfY: 33, rfZ: 34, rfP: 35, rfYaw: 36, rKn: 37,
  rtP: 38, rtR: 39, rtYaw: 40, rtY: 41,
  // what the shoulder girdle does beyond following the hand (up, forwards), and the chest beyond following the spine
  lsUp: 42, lsFw: 43, rsUp: 44, rsFw: 45, chP: 46, chYaw: 47, chR: 48,
  // the hand: bent towards the thumb in degrees, then how much it is stretched flat, spread, pinches with two fingers, holds a handle; 0..1
  lSide: 49, lOpen: 50, lFan: 51, lPinch: 52, lGrip: 53, rSide: 54, rOpen: 55, rFan: 56, rPinch: 57, rGrip: 58,
  // how far the hands have settled where this figure puts them, on the body or on each other: 0..1, below 0 with left and right exchanged; see touch.ts
  tFold: 59, tRaute: 60, tClasp: 61, tWrist: 62, tHips: 63, tHip: 64, tWaist: 65, tBack: 66, tCuff: 67,
} as const;
export type PoseKey = keyof typeof P;
export type PosePatch = Partial<Record<PoseKey, number>>;
export type Pose = Float32Array;
export const POSE_SIZE = 68;

export const patch = (base: Pose, p: PosePatch): Pose => {
  const out = base.slice();
  for (const k in p) out[P[k as PoseKey]] = p[k as PoseKey]!;
  return out;
};
export const makePose = (p: PosePatch): Pose => patch(new Float32Array(POSE_SIZE), p);

export function lerpPose(out: Pose, a: Pose, b: Pose, t: number): Pose {
  for (let i = 0; i < POSE_SIZE; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

const NEGATE = new Set<number>([P.hipX, P.hipYaw, P.hipR, P.spYaw, P.spR, P.hdYaw, P.hdR, P.rtR, P.rtYaw, P.chYaw, P.chR, P.tFold, P.tRaute, P.tClasp, P.tWrist, P.tHips, P.tHip, P.tWaist, P.tBack, P.tCuff]);
/** Swap left and right so that the fighter on the other side also shows their chest to the camera. */
export function mirrorPose(out: Pose, p: Pose): Pose {
  for (let i = 0; i < 12; i++) out[i] = NEGATE.has(i) ? -p[i] : p[i];
  for (let i = 38; i < POSE_SIZE; i++) out[i] = NEGATE.has(i) ? -p[i] : p[i];
  for (let i = 0; i < 7; i++) { out[P.lhX + i] = p[P.rhX + i]; out[P.rhX + i] = p[P.lhX + i]; }
  for (let i = 0; i < 6; i++) { out[P.lfX + i] = p[P.rfX + i]; out[P.rfX + i] = p[P.lfX + i]; }
  for (let i = 0; i < 2; i++) { out[P.lsUp + i] = p[P.rsUp + i]; out[P.rsUp + i] = p[P.lsUp + i]; }
  for (let i = 0; i < 5; i++) { out[P.lSide + i] = p[P.rSide + i]; out[P.rSide + i] = p[P.lSide + i]; }
  out[P.lhX] *= -1; out[P.rhX] *= -1; out[P.lfX] *= -1; out[P.rfX] *= -1; out[P.lfYaw] *= -1; out[P.rfYaw] *= -1;
  return out;
}

export interface Key { f: number; pose: Pose; ease?: Ease }
export type Ease = 'in' | 'out' | 'io' | 'lin';
/** `n` is the length of the segment in frames: a blow that has only a few of them gathers speed less steeply, or it would cross the whole way in one. */
const EASE: Record<Ease, (t: number, n: number) => number> = {
  lin: (t) => t,
  in: (t, n) => t ** Math.min(3, Math.max(1.3, n * 0.36)),
  out: (t) => 1 - (1 - t) ** 3,
  io: (t) => t * t * (3 - 2 * t),
};

/** `ease` on a key shapes the segment that arrives at it. */
export function sampleClip(out: Pose, keys: Key[], f: number): Pose {
  if (f <= keys[0].f) { out.set(keys[0].pose); return out; }
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i];
    if (f <= b.f) {
      const a = keys[i - 1];
      return lerpPose(out, a.pose, b.pose, EASE[b.ease ?? 'io']((f - a.f) / Math.max(b.f - a.f, 1e-3), b.f - a.f));
    }
  }
  out.set(keys[keys.length - 1].pose);
  return out;
}
