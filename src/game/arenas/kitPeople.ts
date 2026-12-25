import { BoxGeometry, BufferGeometry, CircleGeometry, CylinderGeometry, Float32BufferAttribute, LatheGeometry, Matrix4, Quaternion, SphereGeometry, Vector2, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type Digit, DIGITS, type Grasp, SHAPES } from '@/game/animation/fingers';

/**
 * The people in the background: one hand of few triangles for all of them, arms with bones of a fixed length, and what they do with both. The hand is
 * built from the joints of the finely modelled one the figures wear, and its fingers are bent by the same numbers.
 */
export type P3 = [number, number, number];
/** 1 is the left arm of somebody who looks towards +z */
type Side = 1 | -1;

const D = Math.PI / 180, DOWN = new Vector3(0, -1, 0), X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1);
const vec = (p: P3) => new Vector3(...p);

/** Joints of the left hand in millimetres from the wrist: x along the hand, y out of its back, z towards the thumb. `long`: its three bones, `thick`: half the thickness at the joints and at the tip. */
const BONES: Record<Digit, { at: P3; long: P3; thick: [number, number, number, number] }> = {
  index: { at: [93, -1.5, 23.4], long: [48.1, 27.1, 29.8], thick: [10.2, 9.2, 8.2, 5.6] },
  middle: { at: [93.5, 2, 2.9], long: [51.3, 34.3, 30.1], thick: [10.4, 9.4, 8.4, 5.8] },
  ring: { at: [87.6, 0.8, -17], long: [46.5, 32.2, 30.8], thick: [9.8, 8.8, 7.9, 5.4] },
  pinky: { at: [79.2, -4.2, -35.2], long: [36.6, 19.9, 22.4], thick: [8.8, 7.8, 7, 4.8] },
  thumb: { at: [21.4, -11, 19.5], long: [43.5, 38.8, 32.3], thick: [16, 12.4, 10.6, 7] },
};
/** From the wrist to the tip of the middle finger, in the same millimetres, and how long that is on somebody one metre tall. */
const REACH = 202, SHARE = 0.105;

/** Shapes of the hand that only these people need, see `Grasp`. */
const HOLD = {
  /** four fingers behind something flat, the thumb in front of it */
  edge: [5, 66, 20, 8, 0, 71, 20, 8, -3, 74, 20, 8, -8, 76, 20, 8, 44, 52, 72, 14, 14, 4],
  /** something flat lies on the fingers, the thumb on its rim */
  plate: [4, 24, 34, 22, 0, 26, 38, 24, -4, 28, 42, 24, -9, 30, 44, 24, 44, 40, 60, 12, 18, 8],
  /** the fingers reach round the far edge of a notepad, the thumb lies on it */
  pad: [4, 12, 50, 30, 0, 13, 54, 32, -4, 15, 58, 32, -9, 17, 60, 30, 58, 27, 62, 10, 14, 6],
  /** from below around something thick and round */
  barrel: [9, 34, 38, 20, 1, 36, 42, 22, -8, 38, 44, 22, -16, 40, 46, 22, 52, 34, 62, 12, 16, 10],
  /** on top of the other hand, or on an arm */
  rest: [6, 14, 24, 12, 1, 16, 27, 14, -5, 19, 29, 15, -11, 22, 30, 15, 26, 26, 60, 10, 14, 5],
} as const satisfies Record<string, Grasp>;
const { loose, soft, fist, flat, grip, pinch } = SHAPES;

/** An arm: where the wrist is, where the elbow points, where the fingers and the palm look, and what the fingers do. */
export interface ArmPose { wrist: P3; elbow: P3; fingers: P3; palm: P3; grasp: Grasp }
export interface Pose { l: ArmPose; r: ArmPose; /** something flat in the hands: its middle, along its long side, and where its screen looks */ phone?: { at: P3; along: P3; screen: P3 } }
const arm = (wrist: P3, elbow: P3, fingers: P3, palm: P3, grasp: Grasp): ArmPose => ({ wrist, elbow, fingers, palm, grasp });

interface Ring { c: Vector3; /** half axes of the ring; the tube runs along u x v */ u: Vector3; v: Vector3 }
/** Rounded bodies out of rings of corners. The same parts in the same order have the same corners in every pose, so that one pose can turn into another. */
export class Flesh {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly index: number[] = [];
  /** A tube of `k` sides with a flat end, closed by a point where it begins if there is one. `flip`: the rings are seen in a mirror. */
  tube(rings: Ring[], k: number, o: { start?: Vector3; flip?: boolean; turn?: number; square?: number } = {}): this {
    const { position: P, normal: N, index: I } = this, tri = (a: number, b: number, c: number) => (o.flip ? I.push(a, c, b) : I.push(a, b, c)), n = new Vector3(), last = rings.length - 1;
    if (o.start) { n.copy(o.start).sub(rings[0].c).normalize(); P.push(o.start.x, o.start.y, o.start.z); N.push(n.x, n.y, n.z); }
    const first = P.length / 3;
    for (const [i, { c, u, v }] of rings.entries()) {
      const uu = u.lengthSq(), vv = v.lengthSq(), end = i === last ? n.crossVectors(u, v).normalize().multiplyScalar(o.flip ? -0.8 : 0.8).clone() : null;
      for (let j = 0; j < k; j++) {
        const a = ((j + (o.turn ?? 0)) / k) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), w = 1 / (Math.abs(x) ** (o.square ?? 2) + Math.abs(y) ** (o.square ?? 2)) ** (1 / (o.square ?? 2));
        P.push(c.x + (u.x * x + v.x * y) * w, c.y + (u.y * x + v.y * y) * w, c.z + (u.z * x + v.z * y) * w);
        n.set(0, 0, 0).addScaledVector(u, x / uu).addScaledVector(v, y / vv).normalize(); if (end) n.add(end).normalize();
        N.push(n.x, n.y, n.z);
        const e = (j + 1) % k, at = first + i * k;
        if (i < last) { tri(at + j, at + e, at + k + j); tri(at + e, at + k + e, at + k + j); } else if (j > 0 && j < k - 1) tri(at, at + j, at + e);
        if (!i && o.start) tri(first - 1, at + e, at + j);
      }
    }
    return this;
  }
  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(this.position, 3)); g.setAttribute('normal', new Float32BufferAttribute(this.normal, 3)); g.setAttribute('uv', new Float32BufferAttribute(new Float32Array((this.position.length / 3) * 2), 2)); g.setIndex(this.index);
    return g;
  }
}

const qa = new Quaternion(), qb = new Quaternion();
/**
 * A hand with palm, thumb and four fingers, every one of them bent where its knuckles are. `size`: length from the wrist to the tip of the middle finger in
 * metres. `fine` has about 200 triangles for people close by; the other 95 are enough where a finger is two or three pixels wide.
 */
export function hand(out: Flesh, side: Side, p: ArmPose, size: number, fine: boolean): void {
  const k = size / REACH, x = vec(p.fingers).normalize(), y = vec(p.palm).negate(), wrist = vec(p.wrist);
  y.addScaledVector(x, -y.dot(x)).normalize();
  // the right hand is the left one in a mirror
  const z = x.clone().cross(y).multiplyScalar(side), flip = side < 0, g = p.grasp;
  const turn = (v: Vector3) => new Vector3().addScaledVector(x, v.x * k).addScaledVector(y, v.y * k).addScaledVector(z, v.z * k), put = (v: Vector3) => turn(v).add(wrist);
  const flatRing = (at: number, up: number, across: number, high: number, wide: number, slant = 0): Ring => ({ c: put(new Vector3(at, up, across)), u: turn(new Vector3(0, high, 0)), v: turn(new Vector3(slant * wide, 0, wide)) });
  // forearm, wrist, ball of the hand and the slanted row of knuckles
  out.tube([...(fine ? [flatRing(-34, 0, 0, 19, 25)] : []), flatRing(fine ? 2 : -16, 0, 0, 18, 26), flatRing(44, -4, -3, 16, 35), flatRing(86, -1, -5.5, 12.5, 38, 0.17)], fine ? 8 : 6, { flip, turn: 0.5, square: 2.7 });
  // a triangle or a square is thinner than the circle around it
  const sides = fine ? 4 : 3, full = fine ? 1.17 : 1.24;
  for (const [f, name] of DIGITS.entries()) {
    const { at, long, thick } = BONES[name], thumb = name === 'thumb', i = f * 4, c = vec(at), q = new Quaternion().setFromAxisAngle(Y, -g[i] * D).multiply(qa.setFromAxisAngle(Z, -g[i + 1] * D)), rings: Ring[] = [];
    if (thumb) q.multiply(qa.setFromAxisAngle(X, g[i + 2] * D));
    const bend = thumb ? [g[i + 3], g[i + 4]] : [g[i + 2], g[i + 3]];
    const ring = (at2: Vector3, look: Quaternion, half: number, wide = 1) => { const r = half * full; rings.push({ c: put(new Vector3(0, -r * 0.2, 0).applyQuaternion(look).add(at2)), u: turn(new Vector3(0, r, 0).applyQuaternion(look)), v: turn(new Vector3(0, 0, r * wide).applyQuaternion(look)) }); };
    const start = put(new Vector3(thumb ? -8 : -thick[0] * 0.7, thumb ? 0 : thick[0] * 0.25, 0).applyQuaternion(q).add(c));
    // the first ring lies past the knuckle, or the bent finger would leave a hole there
    ring(new Vector3(thumb ? 0 : 3, 0, 0).applyQuaternion(q).add(c), q, thick[0]);
    c.addScaledVector(new Vector3(1, 0, 0).applyQuaternion(q), long[0]);
    // the ring on a joint halves the angle; without the end joint the last two bones are one
    const second = q.clone().multiply(qa.setFromAxisAngle(Z, -bend[0] * D)), third = second.clone().multiply(qa.setFromAxisAngle(Z, -bend[1] * D)), tip = c.clone().addScaledVector(new Vector3(1, 0, 0).applyQuaternion(second), long[1]), end = tip.clone().addScaledVector(new Vector3(1, 0, 0).applyQuaternion(third), long[2]);
    ring(c, qb.copy(q).slerp(second, 0.5), thick[1] * Math.min(1.22, 1 / Math.cos((bend[0] / 2) * D)), 0.95);
    if (fine) ring(tip, qb.copy(second).slerp(third, 0.5), thick[2] * Math.min(1.2, 1 / Math.cos((bend[1] / 2) * D)), 0.98);
    ring(end.clone().lerp(tip, fine ? 0.1 : 0.16), fine ? third : qb.copy(second).slerp(third, 0.6), thick[3] * (fine ? 1 : 1.15), 1.1);
    out.tube(rings, sides, { flip, turn: fine ? 0.5 : 0, ...(fine || thumb ? { start } : {}) });
  }
}

/** From the axes of a hand in millimetres (see `BONES`) to where it is, for things that lie in it. For the right hand z runs away from the thumb, or they would be seen in a mirror. */
export function inHand(p: ArmPose, size: number): Matrix4 {
  const x = vec(p.fingers).normalize(), y = vec(p.palm).negate(), k = size / REACH;
  y.addScaledVector(x, -y.dot(x)).normalize();
  return new Matrix4().makeBasis(x, y, x.clone().cross(y)).scale(new Vector3(k, k, k)).setPosition(...p.wrist);
}

/** Bones of an arm and half the thickness of the sleeve at the shoulder, on both sides of the elbow and at the cuff. */
export interface Build { shoulder: P3; upper: number; fore: number; sleeve: [number, number, number, number]; hand: number; sides: number; fine: boolean }
/** Where the elbow is: both bones keep their length, whatever the hand does. The wrist comes back with it, no farther away than the arm reaches. */
export function elbowOf(b: Build, side: Side, p: ArmPose): { from: Vector3; elbow: Vector3; wrist: Vector3 } {
  const from = vec([b.shoulder[0] * side, b.shoulder[1], b.shoulder[2]]), wrist = vec(p.wrist), dir = wrist.clone().sub(from), far = Math.min(dir.length(), (b.upper + b.fore) * 0.995);
  dir.normalize(); wrist.copy(from).addScaledVector(dir, far);
  const along = (b.upper ** 2 - b.fore ** 2 + far ** 2) / (2 * far), out = vec(p.elbow); out.addScaledVector(dir, -out.dot(dir)).normalize();
  return { from, wrist, elbow: from.clone().addScaledVector(dir, along).addScaledVector(out, Math.sqrt(Math.max(0, b.upper ** 2 - along ** 2))) };
}
/** Sleeve and hand. */
export function limbs(cloth: Flesh, skin: Flesh, b: Build, side: Side, p: ArmPose): void {
  const { from, elbow, wrist } = elbowOf(b, side, p), up = elbow.clone().sub(from).normalize(), fore = wrist.clone().sub(elbow).normalize(), [r0, r1, r2, r3] = b.sleeve;
  // turned as little as possible from the hanging arm on, so that the sleeve is not wrung when one pose turns into another
  const u = X.clone().applyQuaternion(qa.setFromUnitVectors(DOWN, up)), v = up.clone().cross(u), w = u.clone().applyQuaternion(qb.setFromUnitVectors(up, fore)), z = fore.clone().cross(w), ring = (c: Vector3, a: Vector3, e: Vector3, r: number): Ring => ({ c, u: a.clone().multiplyScalar(r), v: e.clone().multiplyScalar(r) });
  // the shoulder begins on the slope of the neck and a little behind the bone
  const start = from.clone().add(new Vector3(-side * r0 * 1.2, r0 * 0.42, 0)).addScaledVector(up, -r0 * 0.6);
  cloth.tube([ring(from.clone().addScaledVector(up, r0 * 0.12), u, v, r0), ring(elbow.clone().addScaledVector(up, -r1 * 0.75), u, v, r1), ring(elbow.clone().addScaledVector(fore, r2 * 0.75), w, z, r2), ring(wrist.clone().addScaledVector(fore, 0.006), w, z, r3)], b.sides, { start, turn: side > 0 ? 0 : 0.5 });
  hand(skin, side, { ...p, wrist: wrist.toArray() as P3 }, b.hand, b.fine);
}

// ------------------------------------------------------------------ what they do
/** Poses of somebody who is about 1.76 m tall. Whoever raises an arm raises both, bent, and with fists, a telephone or for applause. */
export const POSES = {
  hang: { l: arm([0.246, 0.866, 0.045], [0.4, 0, -1], [0.03, -1, 0.12], [-1, 0, -0.25], loose), r: arm([-0.24, 0.876, 0.085], [-0.5, 0, -1], [-0.02, -1, 0.26], [0.92, 0, -0.45], soft) },
  waist: { l: arm([0.208, 1.045, -0.005], [1, -0.1, -0.35], [-0.24, -0.42, 0.87], [-1, 0.05, -0.28], HOLD.rest), r: arm([-0.246, 0.868, 0.05], [-0.4, 0, -1], [0, -1, 0.14], [1, 0, -0.2], loose) },
  clasp: { l: arm([0.128, 0.985, 0.148], [1, -0.1, -0.35], [-0.88, -0.46, 0.1], [0.05, 0, -1], flat), r: arm([-0.118, 0.992, 0.184], [-1, -0.1, -0.35], [0.9, -0.42, 0.04], [0, -0.1, -1], HOLD.rest) },
  wrist: { l: arm([0.085, 0.965, 0.166], [1, -0.1, -0.35], [-0.72, -0.68, 0.1], [0.05, 0, -1], HOLD.rest), r: arm([-0.055, 1.02, 0.204], [-1, 0, -0.3], [0.96, -0.26, -0.02], [-0.1, -0.35, -0.92], HOLD.barrel) },
  crossed: { l: arm([-0.055, 1.17, 0.162], [1, -0.7, 0.25], [-0.92, 0.28, -0.26], [-0.2, 0.1, -1], HOLD.rest), r: arm([0.075, 1.205, 0.2], [-1, -0.7, 0.3], [0.88, 0.3, -0.32], [-0.25, 0.1, -1], HOLD.rest) },
  /** a glance at the telephone, the other hand hangs */
  look: { l: arm([0.246, 0.866, 0.045], [0.4, 0, -1], [0.03, -1, 0.12], [-1, 0, -0.25], loose), r: arm([-0.105, 1.115, 0.215], [-0.7, -1, -0.2], [0.42, 0.62, 0.62], [0.35, 0.42, -0.84], HOLD.plate), phone: { at: [-0.044, 1.212, 0.262], along: [0.3, 0.8, 0.5], screen: [0.12, 0.5, -0.86] } },
  low: { l: arm([0.112, 1.25, 0.29], [0.5, -1, -0.5], [-0.1, 0.28, 0.95], [-1, 0, -0.1], HOLD.edge), r: arm([-0.112, 1.25, 0.29], [-0.5, -1, -0.5], [0.1, 0.28, 0.95], [1, 0, -0.1], HOLD.edge), phone: { at: [0, 1.284, 0.36], along: [1, 0, 0], screen: [0, 0.28, -0.96] } },
  film: { l: arm([0.112, 1.462, 0.33], [0.3, -1, -0.6], [-0.1, 0.12, 0.98], [-1, 0, -0.1], HOLD.edge), r: arm([-0.112, 1.457, 0.33], [-0.36, -1, -0.6], [0.1, 0.12, 0.98], [1, 0, -0.1], HOLD.edge), phone: { at: [0, 1.482, 0.402], along: [1, 0.02, 0], screen: [0, 0.1, -1] } },
  apart: { l: arm([0.175, 1.13, 0.262], [0.7, -1, -0.2], [-0.12, 0.62, 0.74], [-1, 0, -0.1], flat), r: arm([-0.165, 1.15, 0.26], [-0.7, -1, -0.2], [0.14, 0.78, 0.6], [1, 0, -0.05], flat) },
  clap: { l: arm([0.056, 1.13, 0.272], [0.8, -1, -0.2], [-0.2, 0.58, 0.78], [-1, 0, -0.2], flat), r: arm([-0.05, 1.155, 0.262], [-0.8, -1, -0.2], [0.22, 0.8, 0.54], [1, 0, -0.2], flat) },
  guard: { l: arm([0.268, 1.36, 0.235], [0.8, -1, -0.1], [-0.12, 0.96, 0.22], [-0.45, 0.1, -0.9], fist), r: arm([-0.262, 1.41, 0.22], [-0.8, -1, -0.1], [0.12, 0.98, 0.16], [0.5, 0.1, -0.86], fist) },
  fists: { l: arm([0.298, 1.72, 0.13], [1, -0.3, 0.1], [-0.16, 0.98, 0.1], [-0.5, 0.1, -0.86], fist), r: arm([-0.286, 1.785, 0.11], [-1, -0.25, 0.1], [0.18, 0.98, 0.04], [0.55, 0.05, -0.84], fist) },
  /** applause in front of the face */
  open: { l: arm([0.19, 1.31, 0.262], [0.7, -1, -0.3], [-0.14, 0.8, 0.5], [-1, 0, -0.1], flat), r: arm([-0.18, 1.335, 0.25], [-0.7, -1, -0.3], [0.16, 0.9, 0.36], [1, 0, -0.1], flat) },
  cheer: { l: arm([0.06, 1.33, 0.272], [0.8, -1, -0.3], [-0.24, 0.78, 0.56], [-1, 0, -0.2], flat), r: arm([-0.054, 1.36, 0.258], [-0.8, -1, -0.3], [0.26, 0.92, 0.32], [1, 0, -0.2], flat) },
  /** seated: hands on the thighs, folded in the lap, telephone above the knees */
  thighs: { l: arm([0.16, 1.032, 0.175], [1, 0.1, -0.4], [-0.16, -0.12, 1], [0.05, -1, -0.12], HOLD.rest), r: arm([-0.15, 1.034, 0.2], [-1, 0.1, -0.4], [0.24, -0.12, 0.96], [-0.1, -1, -0.12], HOLD.rest) },
  lap: { l: arm([0.128, 1.012, 0.172], [1, 0, -0.35], [-0.93, -0.06, 0.32], [-0.08, -1, -0.1], HOLD.rest), r: arm([-0.112, 1.042, 0.2], [-1, 0, -0.35], [0.95, -0.06, 0.22], [-0.02, -1, -0.05], HOLD.rest) },
  /** listening: a loose fist at the chin, its elbow in the other hand */
  think: { l: arm([0.066, 1.428, 0.148], [0.1, -1, 0.3], [-0.42, 0.86, -0.28], [-0.3, -0.25, -0.92], soft), r: arm([0.012, 1.108, 0.226], [-1, -0.4, -0.2], [0.94, 0.04, -0.3], [-0.1, 0.72, -0.68], HOLD.barrel) },
  read: { l: arm([0.16, 1.032, 0.175], [1, 0.1, -0.4], [-0.16, -0.12, 1], [0.05, -1, -0.12], HOLD.rest), r: arm([-0.105, 1.115, 0.235], [-0.7, -1, -0.2], [0.42, 0.62, 0.62], [0.35, 0.42, -0.84], HOLD.plate), phone: { at: [-0.044, 1.212, 0.282], along: [0.3, 0.8, 0.5], screen: [0.12, 0.5, -0.86] } },
  /** press: camera at the eye, microphone and notepad, notes with a pen */
  shoot: { l: arm([0.088, 1.545, 0.225], [0.35, -1, 0], [-0.86, 0.04, 0.5], [0.05, 1, 0.02], HOLD.barrel), r: arm([-0.1, 1.6, 0.1], [-0.5, -1, 0], [0.06, 0.1, 0.99], [1, 0, -0.05], HOLD.edge) },
  ask: { l: arm([0.182, 1.1, 0.19], [0.8, -1, -0.4], [-0.86, 0.14, 0.48], [-0.05, 0.88, -0.47], HOLD.pad), r: arm([-0.17, 1.2, 0.36], [-0.6, -1, -0.2], [0.2, -0.34, 0.92], [0.978, 0.026, -0.203], grip) },
  write: { l: arm([0.15, 1.1, 0.19], [0.8, -1, -0.4], [-0.86, 0.14, 0.48], [-0.05, 0.88, -0.47], HOLD.pad), r: arm([-0.024, 1.252, 0.198], [-0.9, -1, -0.3], [0.72, -0.05, 0.69], [0.15, -0.95, -0.25], pinch) },
} as const satisfies Record<string, Pose>;
export type PoseId = keyof typeof POSES;

/** What somebody does in peace, what else, how the arms get up, and what they do when it gets exciting. `look`: 0 short hair, 1 long hair, 2 cap. */
export interface Kind { look: 0 | 1 | 2; calm: PoseId; other: PoseId; way: PoseId; wild: PoseId }
/** The last one of each has a telephone. */
export const STANDING: readonly Kind[] = [{ look: 0, calm: 'hang', other: 'waist', way: 'guard', wild: 'fists' }, { look: 1, calm: 'clasp', other: 'hang', way: 'apart', wild: 'clap' }, { look: 2, calm: 'crossed', other: 'wrist', way: 'open', wild: 'cheer' }, { look: 0, calm: 'look', other: 'film', way: 'low', wild: 'film' }];
export const SEATED: readonly Kind[] = [{ look: 0, calm: 'thighs', other: 'think', way: 'apart', wild: 'clap' }, { look: 1, calm: 'lap', other: 'thighs', way: 'apart', wild: 'clap' }, { look: 2, calm: 'crossed', other: 'lap', way: 'guard', wild: 'fists' }, { look: 1, calm: 'read', other: 'film', way: 'low', wild: 'film' }];

/** Height of a spectator; hand, arms and shoulders follow from it. */
export const TALL = 1.76;
export const BUILD: Build = { shoulder: [0.166, 1.37, -0.004], upper: 0.3, fore: 0.252, sleeve: [0.058, 0.049, 0.046, 0.035], hand: TALL * SHARE, sides: 5, fine: false };

export const enum Part { Cloth, Skin, Hair, Legs, Phone, Lamp }
const PHONE: P3 = [0.15, 0.074, 0.009];
/** Where the lamp of a telephone is, seen from its middle: on the back in the corner no finger covers. */
const LAMP: P3 = [0.05, -0.029, -0.006];

const minus = (a: ArrayLike<number>, b: ArrayLike<number>) => Array.from(a, (v, i) => v - b[i]);

/** A spectator out of few triangles. `aOther`, `aWay` and `aWild` lead from the calm pose to the others, `aTurn` and `aTwist` do so for the normals of the wild and the other one. */
export function spectator(kind: Kind, seated: boolean): BufferGeometry {
  const parts: BufferGeometry[] = [], drop = seated ? -0.42 : 0, extra = ['aOther', 'aWay', 'aWild', 'aTurn', 'aTwist'] as const;
  const add = (part: Part, g: BufferGeometry, to?: Record<(typeof extra)[number], number[]>) => {
    const n = g.attributes.position.count;
    g.deleteAttribute('uv'); g.setAttribute('aPart', new Float32BufferAttribute(new Float32Array(n).fill(part), 1));
    for (const k of extra) g.setAttribute(k, new Float32BufferAttribute(to?.[k] ?? new Float32Array(n * 3), 3));
    parts.push(g.translate(0, part === Part.Legs ? 0 : drop, 0));
  };
  const tube = (a: P3, b: P3, r0: number, r1: number, k: number): BufferGeometry => {
    const A = vec(a), d = vec(b).sub(A), len = d.length();
    return new CylinderGeometry(r1, r0, len, k, 1, true).applyQuaternion(qa.setFromUnitVectors(Y, d.normalize())).translate(...A.addScaledVector(d, len / 2).toArray());
  };
  if (seated) for (const e of [-1, 1]) {
    // thigh and shin in one piece, so that the knee is closed
    const leg = ([[0.1, 0.47, -0.04, 0.09, 0.9], [0.12, 0.475, 0.36, 0.076, 0.9], [0.121, 0.43, 0.43, 0.076, 0.1], [0.12, 0.03, 0.4, 0.055, 0]] as const).map(([x, y, z, r, flatness]): Ring => { const a = flatness * Math.PI / 2; return { c: new Vector3(e * x, y, z), u: new Vector3(r, 0, 0), v: new Vector3(0, -Math.sin(a) * r, -Math.cos(a) * r) }; });
    add(Part.Legs, new Flesh().tube(leg, 5, { flip: true, turn: 0.25 }).geometry());
  }
  else for (const e of [-0.1, 0.1]) add(Part.Legs, tube([e * 1.15, 0.02, 0], [e * 0.9, 0.86, 0], 0.07, 0.088, 5));
  add(Part.Cloth, new LatheGeometry([[0.2, 0.84], [0.158, 1.1], [0.18, 1.29], [0.152, 1.405], [0.058, 1.48]].map(([x, y]) => new Vector2(x, y)), 8).scale(1, 1, 0.64));
  add(Part.Skin, tube([0, 1.42, 0], [0, 1.56, 0.01], 0.056, 0.056, 5));
  // whoever looks at the telephone in the hand bows the head; long hair goes on hanging down the back
  const bow = POSES[kind.calm] === POSES.look || POSES[kind.calm] === POSES.read ? 0.42 : 0, v = new Vector3();
  const head = (part: Part, g: BufferGeometry) => {
    if (!bow) { add(part, g); return; }
    const { position: P, normal: N } = g.attributes, up = P.array.slice(), n = N.array.slice();
    for (let i = 0; i < P.count; i++) if (P.getY(i) > 1.5) {
      v.fromBufferAttribute(P, i).y -= 1.55; v.applyAxisAngle(X, bow); P.setXYZ(i, v.x, v.y + 1.55, v.z);
      v.fromBufferAttribute(N, i).applyAxisAngle(X, bow); N.setXYZ(i, v.x, v.y, v.z);
    }
    const off = minus(up, P.array), turn = minus(n, N.array);
    add(part, g, { aOther: off, aWay: off, aWild: off, aTurn: turn, aTwist: turn });
  };
  // under the hair there is no head
  head(Part.Skin, new SphereGeometry(0.108, 8, 4, 0, Math.PI * 2, Math.PI * 0.2, Math.PI * 0.8).scale(0.9, 1.22, 1.02).translate(0, 1.63, 0.015));
  if (kind.look === 2) { head(Part.Cloth, new SphereGeometry(0.125, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.45).scale(0.95, 1, 1.05).translate(0, 1.655, 0)); head(Part.Cloth, new BoxGeometry(0.17, 0.015, 0.12).translate(0, 1.67, 0.15)); }
  else head(Part.Hair, new SphereGeometry(0.125, 8, 3, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(-0.5).scale(0.93, 1.12, 1.02).translate(0, 1.645, 0.003));
  if (kind.look === 1) head(Part.Hair, new Flesh().tube([{ c: new Vector3(0, 1.69, -0.045), u: new Vector3(0.108, 0, 0), v: new Vector3(0, 0, 0.076) }, { c: new Vector3(0, 1.4, -0.095), u: new Vector3(0.118, 0, 0), v: new Vector3(0, 0, 0.034) }], 6).geometry());
  // the arms in all four poses, corner by corner
  const at = (id: PoseId) => { const pose: Pose = POSES[id], cloth = new Flesh(), skin = new Flesh(); limbs(cloth, skin, BUILD, 1, pose.l); limbs(cloth, skin, BUILD, -1, pose.r); return { cloth, skin, phone: pose.phone }; };
  const calm = at(kind.calm), other = at(kind.other), way = at(kind.way), wild = at(kind.wild);
  for (const [part, key] of [[Part.Cloth, 'cloth'], [Part.Skin, 'skin']] as const) {
    const a = calm[key];
    add(part, a.geometry(), { aOther: minus(other[key].position, a.position), aWay: minus(way[key].position, a.position), aWild: minus(wild[key].position, a.position), aTurn: minus(wild[key].normal, a.normal), aTwist: minus(other[key].normal, a.normal) });
  }
  if (calm.phone && other.phone && way.phone && wild.phone) for (const [part, make] of [[Part.Phone, () => new BoxGeometry(...PHONE)], [Part.Lamp, () => new CircleGeometry(0.007, 5).rotateY(Math.PI).translate(...LAMP)]] as const) {
    const lay = ({ at: p, along, screen }: NonNullable<Pose['phone']>) => {
      const x = vec(along).normalize(), z = vec(screen), g = make(); z.addScaledVector(x, -z.dot(x)).normalize();
      const y = z.clone().cross(x), P = g.attributes.position, N = g.attributes.normal, v = new Vector3();
      for (const [a, m] of [[P, vec(p)], [N, new Vector3()]] as const) for (let i = 0; i < a.count; i++) { v.set(0, 0, 0).addScaledVector(x, a.getX(i)).addScaledVector(y, a.getY(i)).addScaledVector(z, a.getZ(i)).add(m); a.setXYZ(i, v.x, v.y, v.z); }
      return g;
    };
    const g = lay(calm.phone), [o, w, x] = [other.phone, way.phone, wild.phone].map(lay), pos = g.attributes.position.array.slice(), nor = g.attributes.normal.array.slice(), P = (h: BufferGeometry) => minus(h.attributes.position.array, pos), N = (h: BufferGeometry) => minus(h.attributes.normal.array, nor);
    add(part, g, { aOther: P(o), aWay: P(w), aWild: P(x), aTurn: N(x), aTwist: N(o) });
    for (const h of [o, w, x]) h.dispose();
  }
  const out = mergeGeometries(parts);
  for (const g of parts) g.dispose();
  return out;
}

/**
 * Paints a spectator as seen from the front, all in one colour: `x`, `y` is the point between the feet and `scale` the pixels of a metre. The lamp of a
 * telephone comes back as a place, so that it can shine.
 */
export function outline(c: CanvasRenderingContext2D, g: BufferGeometry, pose: 'calm' | 'aOther' | 'aWay' | 'aWild', x: number, y: number, scale: number): [number, number] | null {
  const P = g.attributes.position, O = pose === 'calm' ? null : g.attributes[pose], part = g.attributes.aPart, index = g.index!, lamp = [0, 0, 0], at = (i: number): [number, number] => [x + (P.getX(i) + (O ? O.getX(i) : 0)) * scale, y - (P.getY(i) + (O ? O.getY(i) : 0)) * scale];
  c.beginPath();
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, e] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)].map(at), front = (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0]) > 0;
    // all of them the same way round, or front and back would cancel each other out
    c.moveTo(...a); c.lineTo(...(front ? b : e)); c.lineTo(...(front ? e : b)); c.closePath();
  }
  c.fill();
  for (let i = 0; i < P.count; i++) if (part.getX(i) === Part.Lamp) { const [u, v] = at(i); lamp[0] += u; lamp[1] += v; lamp[2]++; }
  return lamp[2] ? [lamp[0] / lamp[2], lamp[1] / lamp[2]] : null;
}
