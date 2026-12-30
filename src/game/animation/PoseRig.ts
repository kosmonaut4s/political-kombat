import { type Bone, Euler, type Matrix4, type Object3D, Quaternion, type SkinnedMesh, Vector3 } from 'three';
import { Arms, holdBack } from './arms';
import { Joints, type Side, SIDES } from './joints';
import { Legs, type Step } from './legs';
import { Limbs, type LimbsData } from './limbs';
import { P, type Pose } from './pose';
import type { Lead } from './slack';
import { Trunk, type TrunkData } from './trunk';

export { holdBack };

const D = Math.PI / 180;
const REF_HEIGHT = 1.75;
/** 1 - cosine of the angle up to which a body stands on its feet: about 25 degrees */
const STAND = 0.09;

/** Joint pair whose bending and twisting is spread over extra bones. `rel` and `axis` describe the modelled pose in the parent's frame. */
interface Helper { parent: string; bone: string; rel: Quaternion; relInv: Quaternion; axis: Vector3; half: Bone; twist?: Bone }

/** Extra bones of the sculpted figures: [suffix-free name of the half-way bone, twist bone, parent, moving bone, its child]. */
export const HELPERS = [
  ['shoulder_h', 'upperarm_t', 'clavicle', 'upperarm', 'lowerarm'],
  ['elbow_h', null, 'upperarm', 'lowerarm', 'hand'],
  ['hip_h', 'thigh_t', 'pelvis', 'thigh', 'calf'],
  ['knee_h', null, 'thigh', 'calf', 'foot'],
] as const;
/**
 * Joints of the spine with the share each of them has in bending forwards, turning and leaning to the side: a loin bends but hardly
 * turns, the turn comes from the ribs. The last number is the share of what the chest does on top of that.
 */
const SPINE: readonly (readonly [bone: string, pitch: number, yaw: number, roll: number, chest: number])[] = [['spine_01', 0.4, 0.18, 0.37, 0], ['spine_02', 0.34, 0.37, 0.34, 0.3], ['spine_03', 0.26, 0.45, 0.29, 0.7]];
const TRUNK = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] as const;
/** share of the way from chest to head that the neck has turned */
const NECK = 0.45;
/** how fast the hips come down when a foot does not reach the ground, and up again, in metres per second */
const SINK = 2.4, RISE = 1.2;
/** how fast the hips move over the foot that carries somebody who has just stopped, and back again, as a share per second of what is missing */
const OVER = 30, BACK = 7;

const v1 = new Vector3(), e = new Euler(), q2 = new Quaternion(), q3 = new Quaternion(), q4 = new Quaternion();
const euler = (p: number, y: number, r: number, out = new Quaternion()): Quaternion => out.setFromEuler(e.set(p * D, y * D, r * D, 'YXZ'));

/** Keeps the feet where they stand in the arena while the body moves above them. */
export interface Ground { /** somebody has just stopped and is still putting their feet in place */ readonly halts: boolean; hold(l: Step, r: Step): void; release(l: Step, r: Step): void }

/** What has been measured of a figure's body. */
export interface Measures { trunk: TrunkData; limbs: LimbsData }

/**
 * Drives the 53-bone MakeHuman "game_engine" skeleton from a pose vector: forward kinematics for the trunk, analytic two-bone IK
 * for arms and legs. This is the only place that writes bones; everything else that moves a fighter changes the pose or what is
 * set here before `apply`.
 */
export class PoseRig {
  readonly scale: number;
  /** body volume that hands and sleeves stay out of; without it the pose is taken literally */
  trunk: Trunk | null = null;
  /** thickness of arms and legs, shape of the soles */
  limbs: Limbs | null = null;
  /** keeps shoulders and elbows within what a person can do; the converter of the recordings needs the arms exactly as written */
  limits = true;
  /** height of the floor in the figure's own space: below 0 while it is in the air */
  floor = 0;
  ground: Ground | null = null;
  /** has the last word on where hands and feet go */
  lead: Lead | null = null;
  /** what both fists are around while something carries the figure, see Body.hold */
  held: Readonly<Record<Side, Vector3>> | null = null;
  /** the arm that strikes and has right of way */
  striker: Side | null = null;
  readonly joints: Joints;
  readonly arms: Arms;
  readonly legs: Legs;
  private hipRest: Vector3;
  private helpers: Helper[] = [];
  /** metres by which the hips have come down so that both feet reach the ground, the same before the present picture, and whether there was one before */
  private sunk = 0;
  private before = 0;
  private known = false;
  /** metres by which the hips stay over a foot that stands far ahead or behind after a sudden stop, and the same before the present picture */
  private readonly over = { x: 0, z: 0 };
  private readonly overBefore = { x: 0, z: 0 };

  /** `bind` holds the model-space matrices of the pose the mesh was sculpted in; only figures with extra bones need it. */
  constructor(root: Object3D, height: number, bind?: ReadonlyMap<string, Matrix4>) {
    this.scale = height / REF_HEIGHT;
    this.joints = new Joints(root);
    this.arms = new Arms(this.joints, this.scale);
    this.legs = new Legs(this.joints, this.scale);
    this.hipRest = this.joints.rest.get('pelvis')!.clone();
    if (bind && this.joints.bones.has('shoulder_h_l')) this.initHelpers(bind);
  }

  /** Measures the figure's body, so that its limbs go around it and around each other. */
  measure(meshes: readonly SkinnedMesh[]) {
    this.trunk = Trunk.measure(meshes, this.joints.rest, this.scale);
    this.limbs = Limbs.measure(meshes, this.joints, this.arms.fingers, this.scale);
    this.legs.measured(this.limbs);
  }
  /** The same without looking at 25,000 corners: `tools/characters/finish.mjs` has measured every figure of the game and written the result into its file. */
  know(m: Measures) {
    this.trunk = Trunk.from(m.trunk, this.scale); this.limbs = Limbs.from(m.limbs, this.arms.fingers);
    this.legs.measured(this.limbs);
  }
  get measures(): Measures { return { trunk: this.trunk!.data, limbs: this.limbs!.data }; }

  private initHelpers(bind: ReadonlyMap<string, Matrix4>) {
    const rot = (n: string) => new Quaternion().setFromRotationMatrix(bind.get(n)!), at = (n: string) => new Vector3().setFromMatrixPosition(bind.get(n)!), { bones } = this.joints;
    for (const s of SIDES) {
      for (const [half, twist, up, bone, end] of HELPERS) {
        const parent = up === 'pelvis' ? up : `${up}_${s}`, inv = rot(parent).invert();
        const rel = inv.clone().multiply(rot(`${bone}_${s}`));
        this.helpers.push({
          parent, bone: `${bone}_${s}`, rel, relInv: rel.clone().invert(), axis: at(`${end}_${s}`).sub(at(`${bone}_${s}`)).normalize().applyQuaternion(inv),
          half: bones.get(`${half}_${s}`)!, twist: twist ? bones.get(`${twist}_${s}`) : undefined,
        });
      }
    }
  }

  /** Splits every joint rotation into half steps and keeps the twist away from shoulders and hips. */
  private updateHelpers() {
    const { turn } = this.joints;
    for (const h of this.helpers) {
      const delta = q2.copy(turn.get(h.parent)!).invert().multiply(turn.get(h.bone)!).multiply(h.relInv);
      if (!h.twist) { h.half.quaternion.identity().slerp(delta, 0.5).multiply(h.rel); continue; }
      const swing = q3.setFromUnitVectors(h.axis, v1.copy(h.axis).applyQuaternion(delta));
      const twist = delta.premultiply(q4.copy(swing).invert());
      if (twist.w < 0) twist.set(-twist.x, -twist.y, -twist.z, -twist.w);
      h.half.quaternion.identity().slerp(swing, 0.5).multiply(h.rel);
      h.twist.quaternion.identity().slerp(twist, 0.18).premultiply(swing).multiply(h.rel);
    }
  }

  /** Model-space position of a joint after the last `apply`. */
  joint(name: string): Vector3 { return this.joints.pos.get(name)!; }
  /** Model-space rotation of a bone after the last `apply`. */
  turn(name: string, out: Quaternion): Quaternion { return out.copy(this.joints.turn.get(name)!); }

  /** Forgets the last picture: after a cut or a change of sides the limbs start afresh. */
  settle() { this.arms.settle(); this.legs.settle(); this.known = false; this.over.x = this.over.z = 0; }

  /** `dt` is the time since the last picture in seconds; without it the pose stands on its own. `again`: the same picture once more, with other goals. */
  apply(p: Pose, dt = 0, again = false) {
    const { joints: j, legs, arms, trunk, scale: k, floor } = this, solid = trunk && this.limits ? this.limbs : null;
    legs.measured(solid);
    const R = euler(p[P.rtP], p[P.rtYaw], p[P.rtR]);
    j.pos.get('Root')!.set(0, 0, 0);
    j.turn.get('Root')!.identity();
    j.bones.get('Root')!.quaternion.identity();
    const hip = new Vector3(p[P.hipX] * k, this.hipRest.y + p[P.hipY] * k, p[P.hipZ] * k + this.hipRest.z), lift = p[P.rtY] * k;
    const qPel = R.clone().multiply(euler(p[P.hipP], p[P.hipYaw], p[P.hipR])), pelvis = j.pos.get('pelvis')!;

    const { over, overBefore } = this;
    if (again) Object.assign(over, overBefore); else Object.assign(overBefore, over);
    if (solid) { hip.x += over.x; hip.z += over.z; }
    legs.read(p, R, hip, qPel, lift);
    if (this.ground && solid) { if (legs.tilt < STAND) this.ground.hold(legs.l.step, legs.r.step); else this.ground.release(legs.l.step, legs.r.step); }
    legs.aim(floor, solid ? this.lead : null);
    pelvis.copy(hip); pelvis.y += lift;
    if (solid && dt > 0) { const to = legs.ahead(this.ground?.halts && legs.tilt < STAND ? 1 : 0), far = Math.hypot(to.x, to.z), k = 1 - Math.exp(-(far > 0 ? OVER : BACK) * dt); if (far > 0) { over.x += to.x * k; over.z += to.z * k; } else { over.x -= over.x * k; over.z -= over.z * k; } }
    // only somebody who stands is held by their feet
    const stands = legs.tilt < STAND && floor > -0.004;
    if (!again) this.before = this.sunk;
    const from = this.before, down = solid && stands ? legs.drop(pelvis, qPel) : 0;
    this.sunk = solid && this.known && dt > 0 ? from + Math.max(-RISE * k * dt, Math.min(SINK * k * dt, down - from)) : down;
    if (solid && stands) this.sunk = Math.min(this.sunk, legs.room);
    this.known = !!solid;
    pelvis.y -= this.sunk;
    j.turn.get('pelvis')!.copy(qPel);

    const chest = qPel.clone();
    let prev = 'pelvis';
    for (const [bone, kp, ky, kr, kc] of SPINE) { chest.multiply(euler(p[P.spP] * kp + p[P.chP] * kc, p[P.spYaw] * ky + p[P.chYaw] * kc, p[P.spR] * kr + p[P.chR] * kc, q2)); j.set(bone, prev, chest); prev = bone; }
    const head = R.clone().multiply(euler(p[P.hdP], p[P.hdYaw], p[P.hdR]));
    j.set('neck_01', 'spine_03', chest.clone().slerp(head, NECK));
    j.set('head', 'neck_01', head);
    trunk?.place(j.pos, j.turn);
    // somebody who falls lies on the floor, not in it
    const deep = trunk && solid ? floor - trunk.lowest() : 0;
    if (deep > 0) { for (const n of TRUNK) j.pos.get(n)!.y += deep; trunk!.shift(deep); }
    const bone = j.bones.get('pelvis')!;
    bone.position.copy(pelvis); bone.quaternion.copy(qPel);

    if (again) { legs.back(); arms.back(); } else { legs.keep(); arms.keep(); }
    legs.solve(floor, stands, dt);
    if (this.held) arms.hold(p, chest, this.held, dt); else arms.solve(p, R, chest, solid ? { trunk: trunk!, limbs: solid, solid: [...legs.solid, trunk!.jaw], floor } : null, this.limits, dt, this.striker, solid ? this.lead : null);
    if (this.helpers.length) this.updateHelpers();
  }
}
