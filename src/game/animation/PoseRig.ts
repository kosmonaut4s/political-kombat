import { Bone, Euler, Matrix4, Object3D, Quaternion, type SkinnedMesh, Vector3 } from 'three';
import { P, type Pose } from './pose';
import { Trunk } from './trunk';

const D = Math.PI / 180;
const REF_HEIGHT = 1.75;
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;

interface Limb { a: string; b: string; c: string; l1: number; l2: number; side: 1 | -1; restA: Quaternion; restB: Quaternion }

/** Shoulder of an arm and the spot its hand is to reach. */
interface Reach { shoulder: Vector3; target: Vector3 }

/** Joint pair whose bending and twisting is spread over extra bones. `rel` and `axis` describe the modelled pose in the parent's frame. */
interface Helper { parent: string; bone: string; rel: Quaternion; relInv: Quaternion; axis: Vector3; half: Bone; twist?: Bone }

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), m = new Matrix4(), e = new Euler(), q1 = new Quaternion(), q2 = new Quaternion(), q3 = new Quaternion(), q4 = new Quaternion();

/** Orthonormal frame with x along `dir` and y towards `bend`. */
function frame(out: Quaternion, dir: Vector3, bend: Vector3): Quaternion {
  const x = v1.copy(dir).normalize();
  const z = v2.crossVectors(x, bend);
  if (z.lengthSq() < 1e-8) z.crossVectors(x, new Vector3(0.3, 1, 0.2));
  z.normalize();
  const y = v3.crossVectors(z, x);
  return out.setFromRotationMatrix(m.makeBasis(x, y, z));
}

/** Extra bones of the sculpted figures: [suffix-free name of the half-way bone, twist bone, parent, moving bone, its child]. */
export const HELPERS = [
  ['shoulder_h', 'upperarm_t', 'clavicle', 'upperarm', 'lowerarm'],
  ['elbow_h', null, 'upperarm', 'lowerarm', 'hand'],
  ['hip_h', 'thigh_t', 'pelvis', 'thigh', 'calf'],
  ['knee_h', null, 'thigh', 'calf', 'foot'],
] as const;
const ROLL = { plain: 0.45, fore: 0.1, cuff: 0.62 };
/** how far an upper arm may point backwards, 1 = straight back */
const REACH_BACK = 0.58;
/** the same for the line from shoulder to hand: from here on it is held back, and this is the most it reaches */
const HAND_BACK = { from: 0.3, to: 0.6 };
/** share of its length that a single raised arm with an open hand may stretch to */
const RAISED = 0.68;
/** how fast an elbow may swing around the line from shoulder to hand, in radians per second */
const SWING = 23;

/** Where the elbow points for -2..3: up behind, behind the back, down, outwards, forwards, across the chest. Drawn poses use 0..2. */
const ELBOW = [[-0.6, 0.9, -0.5], [-1, -0.35, -0.6], [0.25, -1, -0.35], [1.2, -0.05, -0.35], [0.48, 0.15, 1.15], [-0.7, 0.6, 0.9]];
function elbowPole(f: number, side: number): Vector3 {
  const x = Math.min(2.999, Math.max(-2, f)) + 2, i = Math.floor(x), t = x - i, a = ELBOW[i], b = ELBOW[i + 1];
  // squared outward share between "outwards" and "forwards" keeps the drawn poses as they were
  const px = i === 3 ? (0.25 + 0.95) * (1 - t * 0.6) : a[0] + (b[0] - a[0]) * t;
  return new Vector3(side * px, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}
/**
 * The elbow follows an arm that points backwards: behind it when it hangs, above it when it is raised to the back. Drawn poses
 * only know "down" there, which would turn the upper arm inside out. In front of the body the pole stays as it is.
 */
function elbowBehind(pole: Vector3, line: Vector3, chest: Quaternion, side: number): Vector3 {
  const inv = chest.clone().invert(), d = line.clone().applyQuaternion(inv), t = Math.min(1, Math.max(0, (-d.z - 0.08) / 0.3)), w = t * t * (3 - 2 * t);
  if (w === 0) return pole;
  const natural = new Vector3(side * 0.35, 0, -1).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, -1, 0), d)).applyQuaternion(chest);
  natural.addScaledVector(line, -natural.dot(line)).normalize();
  const p = pole.clone().addScaledVector(line, -pole.dot(line)), a = Math.atan2(natural.clone().cross(p).dot(line), natural.dot(p)), max = Math.PI + (0.75 - Math.PI) * w;
  if (Math.abs(a) <= max) return pole;
  // the further beyond the limit, the closer to the natural direction: so the elbow does not flip from one side to the other
  return natural.applyAxisAngle(line, (Math.sign(a) * max * (Math.PI - Math.abs(a))) / (Math.PI - max));
}
/**
 * Keeps a hand from getting further behind its shoulder than a person can reach. Drawn poses place the hands next to the
 * fighter, not next to the chest, so a body that is spun around by a blow leaves them behind: the arm then trails along,
 * stretched and swung out to the side. `length` is that of the whole arm.
 */
export function holdBack(target: Vector3, shoulder: Vector3, chest: Quaternion, side: number, length: number): Vector3 {
  const d = target.clone().sub(shoulder), l = d.length();
  if (l < 1e-6) return target;
  d.divideScalar(l).applyQuaternion(chest.clone().invert());
  const { from, to } = HAND_BACK, back = -d.z;
  if (back <= from) return target;
  const kept = from + (to - from) * (1 - Math.exp((from - back) / (to - from))), more = back - kept, x = d.x + side * more * 1.3, y = d.y - more * 0.25;
  const r = Math.sqrt(1 - kept * kept) / Math.max(1e-6, Math.hypot(x, y)), u = Math.min(1, more / 0.25), far = l + Math.max(0, length * 0.94 - l) * u * u * (3 - 2 * u);
  return target.copy(d.set(x * r, y * r, -kept).multiplyScalar(far).applyQuaternion(chest)).add(shoulder);
}
const ramp = (x: number, from: number, to: number) => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };
/** How steeply the line from shoulder to hand points upwards, in degrees. */
const steep = (shoulder: Vector3, hand: Vector3) => Math.asin(Math.min(1, Math.max(-1, (hand.y - shoulder.y) / Math.max(1e-6, hand.distanceTo(shoulder))))) / D;
/**
 * A single stretched arm with an open hand, raised to the front, could pass for a banned salute in a still picture, even when it
 * is only a dance step or a stumble. Returns how much an arm is like that, 0..1; it is then bent, with the elbow down, so that
 * the bend shows from every side. Fists, pointing fingers, bent wrists and two raised arms are left alone.
 */
function saluting(shoulder: Vector3, hand: Vector3, other: Reach, fist: number, wrist: number, chest: Quaternion, length: number): number {
  const l = hand.distanceTo(shoulder);
  if (l < length * 0.45 || fist >= 0.95 || Math.abs(wrist) >= 70) return 0;
  const up = steep(shoulder, hand), up2 = steep(other.shoulder, other.target), front = hand.clone().sub(shoulder).dot(new Vector3(0, 0, 1).applyQuaternion(chest)) / l;
  const both = ramp(up2, -6, 2) * ramp(up2 - up, -36, -20) * ramp(other.target.distanceTo(other.shoulder) / length, 0.5, 0.64);
  return ramp(l / length, 0.45, 0.6) * ramp(up, -12, 2) * (1 - ramp(up, 76, 86)) * (1 - both) * (1 - ramp(fist, 0.7, 0.95)) * (1 - ramp(Math.abs(wrist), 50, 70)) * ramp(front, -0.45, -0.25);
}
/** Knee direction from the foot's yaw and the knee value; beyond +-2.5 the knee keeps turning until it points backwards. */
function kneePole(yaw: number, kn: number, side: number): Vector3 {
  const k = Math.min(2.5, Math.max(-2.5, kn)), x = Math.sin(yaw * D) * 0.7 + side * (0.12 + k), rest = Math.abs(kn) - 2.5;
  if (rest <= 0) return new Vector3(x, 0.1, 1);
  const a = Math.atan2(x, 1) + Math.sign(x) * rest * 0.7, l = Math.hypot(x, 1);
  return new Vector3(Math.sin(a) * l, 0.1, Math.cos(a) * l);
}

/**
 * Drives the 53-bone MakeHuman "game_engine" skeleton from a pose vector: forward kinematics for the
 * trunk, analytic two-bone IK for arms and legs. All rest rotations are identity, so model-space
 * rotations can be computed directly and converted to local ones.
 */
export class PoseRig {
  readonly scale: number;
  /** body volume that hands and sleeves stay out of */
  trunk: Trunk | null = null;
  /** keeps shoulders and elbows within what a person can do; the converter of the recordings needs the arms exactly as written */
  limits = true;
  private bones = new Map<string, Bone>();
  private rest = new Map<string, Vector3>();
  private world = new Map<string, Quaternion>();
  private pos = new Map<string, Vector3>();
  private limbs: Record<'la' | 'ra' | 'll' | 'rl', Limb>;
  private curl = new Map<string, Vector3>();
  private hipRest: Vector3;
  private ankle: number;
  private toe: number;
  private helpers: Helper[] = [];
  private cuffs: Partial<Record<'l' | 'r', { bone: Bone; axis: Vector3 }>> = {};
  /** where the elbows pointed in the last picture, as seen from the chest */
  private elbows: Partial<Record<'l' | 'r', Vector3>> = {};
  private dt = 0;

  /** `bind` holds the model-space matrices of the pose the mesh was sculpted in; only figures with extra bones need it. */
  constructor(root: Object3D, height: number, bind?: ReadonlyMap<string, Matrix4>) {
    this.scale = height / REF_HEIGHT;
    root.traverse((o) => { if ((o as Bone).isBone) this.bones.set(o.name, o as Bone); });
    const visit = (b: Bone, parent: Vector3) => {
      const p = parent.clone().add(b.position);
      this.rest.set(b.name, p);
      this.world.set(b.name, new Quaternion());
      this.pos.set(b.name, p.clone());
      for (const c of b.children) if ((c as Bone).isBone) visit(c as Bone, p);
    };
    const rootBone = this.bones.get('Root');
    if (!rootBone) throw new Error('Character model has no "Root" bone');
    visit(rootBone, new Vector3());
    const fwd = new Vector3(0, 0, 1), back = new Vector3(0, 0, -1);
    this.limbs = {
      la: this.limb('upperarm_l', 'lowerarm_l', 'hand_l', 1, fwd),
      ra: this.limb('upperarm_r', 'lowerarm_r', 'hand_r', -1, fwd),
      ll: this.limb('thigh_l', 'calf_l', 'foot_l', 1, back),
      rl: this.limb('thigh_r', 'calf_r', 'foot_r', -1, back),
    };
    for (const s of ['l', 'r'] as const) {
      // positive rotation about the knuckle axis closes the palm; the thumb folds across the fingers
      const ax = this.rest.get(`index_01_${s}`)!.clone().sub(this.rest.get(`pinky_01_${s}`)!).normalize();
      if (s === 'l') ax.negate();
      this.curl.set(s, ax);
      // every finger flexes in its own plane, otherwise splayed fingers corkscrew when the hand closes
      const along = this.rest.get(`middle_01_${s}`)!.clone().sub(this.rest.get(`hand_${s}`)!).normalize();
      const palm = ax.clone().cross(along).normalize();
      for (const f of FINGERS) {
        const d = this.rest.get(`${f}_03_${s}`)!.clone().sub(this.rest.get(`${f}_01_${s}`)!).normalize();
        this.curl.set(f + s, d.cross(palm).normalize().lerp(ax, 0.25).normalize());
      }
      this.curl.set(`t${s}`, s === 'l' ? new Vector3(0.77, 0.37, 0.52).normalize() : new Vector3(0.77, -0.37, -0.52).normalize());
    }
    this.hipRest = this.rest.get('pelvis')!.clone();
    this.ankle = this.rest.get('foot_l')!.y;
    this.toe = this.rest.get('ball_l')!.z - this.rest.get('foot_l')!.z;
    if (bind && this.bones.has('shoulder_h_l')) this.initHelpers(bind);
  }

  /** Measures the figure's body, so that its arms go around it. */
  measure(meshes: readonly SkinnedMesh[]) { this.trunk = Trunk.measure(meshes, this.rest, this.scale); }

  private initHelpers(bind: ReadonlyMap<string, Matrix4>) {
    const rot = (n: string) => new Quaternion().setFromRotationMatrix(bind.get(n)!), at = (n: string) => new Vector3().setFromMatrixPosition(bind.get(n)!);
    for (const s of ['l', 'r'] as const) {
      for (const [half, twist, up, bone, end] of HELPERS) {
        const parent = up === 'pelvis' ? up : `${up}_${s}`, inv = rot(parent).invert();
        const rel = inv.clone().multiply(rot(`${bone}_${s}`));
        this.helpers.push({
          parent, bone: `${bone}_${s}`, rel, relInv: rel.clone().invert(), axis: at(`${end}_${s}`).sub(at(`${bone}_${s}`)).normalize().applyQuaternion(inv),
          half: this.bones.get(`${half}_${s}`)!, twist: twist ? this.bones.get(`${twist}_${s}`) : undefined,
        });
      }
      this.cuffs[s] = { bone: this.bones.get(`lowerarm_t_${s}`)!, axis: this.rest.get(`hand_${s}`)!.clone().sub(this.rest.get(`lowerarm_${s}`)!).normalize() };
    }
  }

  /** Splits every joint rotation into half steps and keeps the twist away from shoulders and hips. */
  private updateHelpers() {
    for (const h of this.helpers) {
      const delta = q2.copy(this.world.get(h.parent)!).invert().multiply(this.world.get(h.bone)!).multiply(h.relInv);
      if (!h.twist) { h.half.quaternion.identity().slerp(delta, 0.5).multiply(h.rel); continue; }
      const swing = q3.setFromUnitVectors(h.axis, v1.copy(h.axis).applyQuaternion(delta));
      const twist = delta.premultiply(q4.copy(swing).invert());
      if (twist.w < 0) twist.set(-twist.x, -twist.y, -twist.z, -twist.w);
      h.half.quaternion.identity().slerp(swing, 0.5).multiply(h.rel);
      h.twist.quaternion.identity().slerp(twist, 0.18).premultiply(swing).multiply(h.rel);
    }
  }

  private limb(a: string, b: string, c: string, side: 1 | -1, bend: Vector3): Limb {
    const pa = this.rest.get(a)!, pb = this.rest.get(b)!, pc = this.rest.get(c)!;
    const d1 = pb.clone().sub(pa), d2 = pc.clone().sub(pb);
    return { a, b, c, side, l1: d1.length(), l2: d2.length(), restA: frame(new Quaternion(), d1, bend).invert(), restB: frame(new Quaternion(), d2, bend).invert() };
  }

  /** Model-space position of a joint after the last `apply`. */
  joint(name: string): Vector3 { return this.pos.get(name)!; }
  /** Model-space rotation of a bone after the last `apply`. */
  turn(name: string, out: Quaternion): Quaternion { return out.copy(this.world.get(name)!); }

  private set(name: string, parent: string, q: Quaternion) {
    const b = this.bones.get(name)!;
    this.world.get(name)!.copy(q);
    b.quaternion.copy(q1.copy(this.world.get(parent)!).invert().multiply(q));
    const off = v1.copy(this.rest.get(name)!).sub(this.rest.get(parent)!).applyQuaternion(this.world.get(parent)!);
    this.pos.get(name)!.copy(this.pos.get(parent)!).add(off);
  }

  private place(name: string, parent: string) {
    const off = v1.copy(this.rest.get(name)!).sub(this.rest.get(parent)!).applyQuaternion(this.world.get(parent)!);
    this.pos.get(name)!.copy(this.pos.get(parent)!).add(off);
  }

  private solve(l: Limb, parent: string, target: Vector3, pole: Vector3) {
    this.place(l.a, parent);
    const s = this.pos.get(l.a)!;
    const dir = target.clone().sub(s);
    const max = (l.l1 + l.l2) * 0.997, min = Math.abs(l.l1 - l.l2) + 0.05;
    const dist = Math.min(Math.max(dir.length(), min), max);
    dir.normalize();
    const pv = pole.clone().addScaledVector(dir, -pole.dot(dir)).normalize();
    const cos = (l.l1 * l.l1 + dist * dist - l.l2 * l.l2) / (2 * l.l1 * dist);
    const along = l.l1 * cos, up = l.l1 * Math.sqrt(Math.max(0, 1 - cos * cos));
    const mid = s.clone().addScaledVector(dir, along).addScaledVector(pv, up);
    const end = s.clone().addScaledVector(dir, dist);
    const bend = pv.clone().negate();
    const q = new Quaternion();
    this.set(l.a, parent, frame(q, mid.clone().sub(s), bend).multiply(l.restA));
    this.set(l.b, l.a, frame(q, end.sub(mid), bend).multiply(l.restB));
    this.place(l.c, l.b);
  }

  private euler(p: number, y: number, r: number, out = new Quaternion()): Quaternion {
    return out.setFromEuler(e.set(p * D, y * D, r * D, 'YXZ'));
  }

  /** Forgets the last picture: after a cut or a change of sides the arms start afresh. */
  settle() { this.elbows = {}; }

  /** `dt` is the time since the last picture in seconds; without it the pose stands on its own. */
  apply(p: Pose, dt = 0) {
    const k = this.scale;
    this.dt = dt;
    const R = this.euler(p[P.rtP], p[P.rtYaw], p[P.rtR]);
    const root = this.pos.get('Root')!.set(0, 0, 0);
    this.world.get('Root')!.identity();
    this.bones.get('Root')!.quaternion.identity();
    const hip = new Vector3(p[P.hipX] * k, this.hipRest.y + p[P.hipY] * k, p[P.hipZ] * k + this.hipRest.z);
    const lift = p[P.rtY] * k;
    const hipW = hip.clone(); hipW.y += lift;
    const qPel = R.clone().multiply(this.euler(p[P.hipP], p[P.hipYaw], p[P.hipR]));
    const pel = this.bones.get('pelvis')!;
    pel.position.copy(hipW).sub(root);
    pel.quaternion.copy(qPel);
    this.world.get('pelvis')!.copy(qPel);
    this.pos.get('pelvis')!.copy(hipW);

    const third = this.euler(p[P.spP] / 3, p[P.spYaw] / 3, p[P.spR] / 3);
    const q = qPel.clone();
    let prev = 'pelvis';
    for (const s of ['spine_01', 'spine_02', 'spine_03']) { q.multiply(third); this.set(s, prev, q); prev = s; }
    const chest = q.clone();
    const head = R.clone().multiply(this.euler(p[P.hdP], p[P.hdYaw], p[P.hdR]));
    this.set('neck_01', 'spine_03', chest.clone().slerp(head, 0.45));
    this.set('head', 'neck_01', head);

    const anchor = this.pos.get('neck_01')!.clone();
    this.trunk?.place(this.pos, this.world);
    const l = this.goal('l', p, P.lhX, anchor, R, chest), r = this.goal('r', p, P.rhX, anchor, R, chest);
    this.arm('l', p, P.lhX, l, r, R, chest);
    this.arm('r', p, P.rhX, r, l, R, chest);
    this.leg('l', p, P.lfX, hip, lift, R, k);
    this.leg('r', p, P.rfX, hip, lift, R, k);
    if (this.helpers.length) this.updateHelpers();
  }

  /** What the pose asks of a hand, before the body and the limits of the joints are taken into account. */
  private goal(s: 'l' | 'r', p: Pose, o: number, anchor: Vector3, R: Quaternion, chest: Quaternion): Reach {
    const target = new Vector3(p[o], p[o + 1], p[o + 2]).multiplyScalar(this.scale).applyQuaternion(R).add(anchor);
    const shoulder = this.rest.get(`upperarm_${s}`)!.clone().sub(this.rest.get('spine_03')!).applyQuaternion(chest).add(this.pos.get('spine_03')!);
    return { shoulder, target };
  }

  private arm(s: 'l' | 'r', p: Pose, o: number, own: Reach, other: Reach, R: Quaternion, chest: Quaternion) {
    const { target, shoulder } = own, limb = s === 'l' ? this.limbs.la : this.limbs.ra, length = limb.l1 + limb.l2;
    const pole = elbowPole(p[o + 3], limb.side).applyQuaternion(R);
    if (this.limits) holdBack(target, shoulder, chest, limb.side, length);
    this.trunk?.widen(target, new Vector3());
    this.reach(s, p, o, target, pole, chest);
    const at = this.pos.get(limb.a)!, hand = this.pos.get(limb.c)!, w = this.limits ? saluting(at, hand, other, p[o + 6], p[o + 5], chest, length) : 0;
    if (w > 0.01) {
      target.copy(hand).addScaledVector(at.clone().sub(hand).normalize(), Math.max(0, hand.distanceTo(at) - length * RAISED) * w);
      pole.normalize().lerp(new Vector3(0, -1, 0), w).normalize();
      this.reach(s, p, o, target, pole, chest);
    }
    for (let i = 0; i < 3 && this.trunk && this.avoid(s, target, pole, chest); i++) this.reach(s, p, o, target, pole, chest);
    this.steady(s, p, o, target, chest);
  }

  /** An elbow swings round, it does not jump, not even where the way around the body changes sides. */
  private steady(s: 'l' | 'r', p: Pose, o: number, target: Vector3, chest: Quaternion) {
    const limb = s === 'l' ? this.limbs.la : this.limbs.ra, shoulder = this.pos.get(limb.a)!, line = this.pos.get(limb.c)!.clone().sub(shoulder).normalize();
    const last = this.elbows[s], now = this.pos.get(limb.b)!.clone().sub(shoulder);
    now.addScaledVector(line, -now.dot(line));
    // the elbow of a stretched arm points nowhere in particular
    if (now.length() < 0.012 * this.scale) return;
    now.normalize();
    if (last && this.dt > 0) {
      const was = last.clone().applyQuaternion(chest);
      was.addScaledVector(line, -was.dot(line));
      if (was.lengthSq() > 0.04) {
        was.normalize();
        const a = Math.atan2(was.clone().cross(now).dot(line), was.dot(now)), most = SWING * this.dt;
        if (Math.abs(a) > most) { now.copy(was).applyAxisAngle(line, Math.sign(a) * most); this.reach(s, p, o, target, now, chest, true); }
      }
    }
    this.elbows[s] = now.applyQuaternion(chest.clone().invert());
  }

  /** Moves the goal of a hand out of the body until wrist, knuckles and sleeve are free, and turns the elbow to the side. */
  private avoid(s: 'l' | 'r', target: Vector3, pole: Vector3, chest: Quaternion): boolean {
    const limb = s === 'l' ? this.limbs.la : this.limbs.ra, trunk = this.trunk!, k = this.scale;
    const shoulder = this.pos.get(limb.a)!, elbow = this.pos.get(limb.b)!, wrist = this.pos.get(limb.c)!;
    const knuckles = this.rest.get(`middle_01_${s}`)!.clone().sub(this.rest.get(limb.c)!).applyQuaternion(this.world.get(limb.c)!).add(wrist);
    const n = new Vector3(), way = new Vector3();
    let deep = 0;
    // weighted by depth, so that the direction does not jump when another part becomes the deepest one
    const look = (point: Vector3, margin: number, gain: number) => { const d = trunk.clear(point, margin, n) * gain; deep += d; way.addScaledVector(n, d * d); };
    // cloth and flesh give way: a sleeve may sink in by about half of its thickness
    look(wrist, trunk.cuff * 0.3, 1);
    look(knuckles, 0.005 * k, 1);
    look(elbow.clone().lerp(wrist, 0.5), trunk.fore * -0.1, 1.3);
    if (deep > 0.001) target.copy(wrist).addScaledVector(way, 1 / deep);
    // the elbow can only swing around the line from shoulder to wrist
    const line = wrist.clone().sub(shoulder).normalize(), arm = elbow.clone().sub(shoulder), swing = arm.addScaledVector(line, -arm.dot(line));
    const d = trunk.clear(elbow, 0, n), back = way.set(0, 0, -1).applyQuaternion(chest).dot(elbow.clone().sub(shoulder).normalize()) - REACH_BACK;
    if (d > 0.002) swing.addScaledVector(n, d * 1.5);
    // no jacket lets the elbows far behind the back: hands on the hips open to the sides
    if (back > 0.01) swing.addScaledVector(way.set(limb.side, 0, 0).applyQuaternion(chest), back * 0.45 * k);
    if (d > 0.002 || back > 0.01) pole.copy(swing).normalize();
    return deep > 0.001 || d > 0.002 || back > 0.01;
  }

  private reach(s: 'l' | 'r', p: Pose, o: number, target: Vector3, pole: Vector3, chest: Quaternion, exact = false) {
    const side = s === 'l' ? 1 : -1;
    const limb = s === 'l' ? this.limbs.la : this.limbs.ra;
    // the shoulder girdle follows the hand a little, which makes long punches read as full-body motion
    this.place(`clavicle_${s}`, 'spine_03');
    const c = this.pos.get(`clavicle_${s}`)!;
    const rest = this.rest.get(limb.a)!.clone().sub(this.rest.get(`clavicle_${s}`)!).applyQuaternion(chest).normalize();
    const want = target.clone().sub(c).normalize().multiplyScalar(0.28).add(rest).normalize();
    this.set(`clavicle_${s}`, 'spine_03', new Quaternion().setFromUnitVectors(rest, want).multiply(chest));
    this.place(limb.a, `clavicle_${s}`);
    this.solve(limb, `clavicle_${s}`, target, exact || !this.limits ? pole : elbowBehind(pole, target.clone().sub(this.pos.get(limb.a)!).normalize(), chest, side));
    // wrist roll, partly carried by the forearm to avoid candy-wrapper twisting
    const fore = this.pos.get(limb.c)!.clone().sub(this.pos.get(limb.b)!).normalize();
    const roll = p[o + 4] * D * -side;
    const qb = this.world.get(limb.b)!.clone();
    const cuff = this.cuffs[s], share = cuff ? ROLL.fore : ROLL.plain;
    this.set(limb.b, limb.a, new Quaternion().setFromAxisAngle(fore, roll * share).multiply(qb));
    if (cuff) cuff.bone.quaternion.setFromAxisAngle(cuff.axis, roll * (ROLL.cuff - share));
    const hand = new Quaternion().setFromAxisAngle(fore, roll).multiply(qb);
    const curlAxis = this.curl.get(s)!;
    hand.multiply(q1.setFromAxisAngle(curlAxis, p[o + 5] * D));
    this.set(limb.c, limb.b, hand.clone());
    const fist = Math.min(p[o + 6], 1), pointing = Math.max(0, p[o + 6] - 1);
    const curls = [0.15 + fist * 1.25, 0.2 + fist * 1.4, 0.12 + fist * 1.0];
    for (const [fi, name] of FINGERS.entries()) {
      for (let j = 0; j < 3; j++) {
        const open = fi === 0 ? 1 - pointing * 0.95 : 1;
        this.bones.get(`${name}_0${j + 1}_${s}`)!.quaternion.setFromAxisAngle(this.curl.get(name + s)!, (curls[j] + fi * 0.03) * open);
      }
    }
    const thumb = this.curl.get(`t${s}`)!;
    this.bones.get(`thumb_01_${s}`)!.quaternion.setFromAxisAngle(thumb, 0.05 + fist * 0.4);
    this.bones.get(`thumb_02_${s}`)!.quaternion.setFromAxisAngle(thumb, 0.1 + fist * 0.65);
    this.bones.get(`thumb_03_${s}`)!.quaternion.setFromAxisAngle(thumb, 0.1 + fist * 0.8);
  }

  private leg(s: 'l' | 'r', p: Pose, o: number, hip: Vector3, lift: number, R: Quaternion, k: number) {
    const side = s === 'l' ? 1 : -1;
    const limb = s === 'l' ? this.limbs.ll : this.limbs.rl;
    const pitch = p[o + 3];
    const t = new Vector3(p[o] * k, this.ankle + p[o + 1] * k + Math.max(0, Math.sin(pitch * D)) * this.toe, p[o + 2] * k);
    t.sub(hip).applyQuaternion(R).add(hip);
    t.y += lift;
    const pole = kneePole(p[o + 4], p[o + 5], side).applyQuaternion(R);
    this.solve(limb, 'pelvis', t, pole);
    const planted = R.clone().multiply(this.euler(pitch, p[o + 4], 0));
    const free = Math.min(1, Math.max(0, (p[o + 1] - 0.04) / 0.2));
    if (free > 0) planted.slerp(this.world.get(limb.b)!.clone().multiply(this.euler(pitch, 0, 0)), free);
    this.set(limb.c, limb.b, planted);
    this.bones.get(`ball_${s}`)!.quaternion.setFromAxisAngle(v1.set(1, 0, 0), pitch > 0 && p[o + 1] < 0.05 ? -pitch * D * 0.7 : 0);
  }
}
