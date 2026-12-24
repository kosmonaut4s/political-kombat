import { Bone, Euler, Matrix4, Object3D, Quaternion, Vector3 } from 'three';
import { P, type Pose } from './pose';

const D = Math.PI / 180;
const REF_HEIGHT = 1.75;
const FINGERS = ['index', 'middle', 'ring', 'pinky'] as const;

interface Limb { a: string; b: string; c: string; l1: number; l2: number; side: 1 | -1; restA: Quaternion; restB: Quaternion }

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), m = new Matrix4(), e = new Euler(), q1 = new Quaternion();

/** Orthonormal frame with x along `dir` and y towards `bend`. */
function frame(out: Quaternion, dir: Vector3, bend: Vector3): Quaternion {
  const x = v1.copy(dir).normalize();
  const z = v2.crossVectors(x, bend);
  if (z.lengthSq() < 1e-8) z.crossVectors(x, new Vector3(0.3, 1, 0.2));
  z.normalize();
  const y = v3.crossVectors(z, x);
  return out.setFromRotationMatrix(m.makeBasis(x, y, z));
}

/**
 * Drives the 53-bone MakeHuman "game_engine" skeleton from a pose vector: forward kinematics for the
 * trunk, analytic two-bone IK for arms and legs. All rest rotations are identity, so model-space
 * rotations can be computed directly and converted to local ones.
 */
export class PoseRig {
  readonly scale: number;
  private bones = new Map<string, Bone>();
  private rest = new Map<string, Vector3>();
  private world = new Map<string, Quaternion>();
  private pos = new Map<string, Vector3>();
  private limbs: Record<'la' | 'ra' | 'll' | 'rl', Limb>;
  private curl = new Map<string, Vector3>();
  private hipRest: Vector3;
  private ankle: number;
  private toe: number;

  constructor(root: Object3D, height: number) {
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
  }

  private limb(a: string, b: string, c: string, side: 1 | -1, bend: Vector3): Limb {
    const pa = this.rest.get(a)!, pb = this.rest.get(b)!, pc = this.rest.get(c)!;
    const d1 = pb.clone().sub(pa), d2 = pc.clone().sub(pb);
    return { a, b, c, side, l1: d1.length(), l2: d2.length(), restA: frame(new Quaternion(), d1, bend).invert(), restB: frame(new Quaternion(), d2, bend).invert() };
  }

  /** Model-space position of a joint after the last `apply`. */
  joint(name: string): Vector3 { return this.pos.get(name)!; }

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

  apply(p: Pose) {
    const k = this.scale;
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
    this.arm('l', p, P.lhX, anchor, R, chest, k);
    this.arm('r', p, P.rhX, anchor, R, chest, k);
    this.leg('l', p, P.lfX, hip, lift, R, k);
    this.leg('r', p, P.rfX, hip, lift, R, k);
  }

  private arm(s: 'l' | 'r', p: Pose, o: number, anchor: Vector3, R: Quaternion, chest: Quaternion, k: number) {
    const side = s === 'l' ? 1 : -1;
    const limb = s === 'l' ? this.limbs.la : this.limbs.ra;
    const target = new Vector3(p[o], p[o + 1], p[o + 2]).multiplyScalar(k).applyQuaternion(R).add(anchor);
    // the shoulder girdle follows the hand a little, which makes long punches read as full-body motion
    this.place(`clavicle_${s}`, 'spine_03');
    const c = this.pos.get(`clavicle_${s}`)!;
    const rest = this.rest.get(limb.a)!.clone().sub(this.rest.get(`clavicle_${s}`)!).applyQuaternion(chest).normalize();
    const want = target.clone().sub(c).normalize().multiplyScalar(0.28).add(rest).normalize();
    this.set(`clavicle_${s}`, 'spine_03', new Quaternion().setFromUnitVectors(rest, want).multiply(chest));
    const f = p[o + 3];
    const g = Math.min(f, 1), fw = Math.max(0, f - 1);
    const pole = new Vector3(side * (0.25 + g * 0.95) * (1 - fw * 0.6), -1 + g * 0.95 + fw * 0.2, -0.35 + fw * 1.5).applyQuaternion(R);
    this.solve(limb, `clavicle_${s}`, target, pole);
    // wrist roll, half of it carried by the forearm to avoid candy-wrapper twisting
    const fore = this.pos.get(limb.c)!.clone().sub(this.pos.get(limb.b)!).normalize();
    const roll = p[o + 4] * D * -side;
    const qb = this.world.get(limb.b)!.clone();
    this.set(limb.b, limb.a, new Quaternion().setFromAxisAngle(fore, roll * 0.45).multiply(qb));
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
    const pole = new Vector3(Math.sin(p[o + 4] * D) * 0.7 + side * (0.12 + p[o + 5]), 0.1, 1).applyQuaternion(R);
    this.solve(limb, 'pelvis', t, pole);
    const planted = R.clone().multiply(this.euler(pitch, p[o + 4], 0));
    const free = Math.min(1, Math.max(0, (p[o + 1] - 0.04) / 0.2));
    if (free > 0) planted.slerp(this.world.get(limb.b)!.clone().multiply(this.euler(pitch, 0, 0)), free);
    this.set(limb.c, limb.b, planted);
    this.bones.get(`ball_${s}`)!.quaternion.setFromAxisAngle(v1.set(1, 0, 0), pitch > 0 && p[o + 1] < 0.05 ? -pitch * D * 0.7 : 0);
  }
}
