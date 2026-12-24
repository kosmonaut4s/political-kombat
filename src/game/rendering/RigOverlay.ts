import { type Matrix4, Vector3 } from 'three';
import { SIDES } from '@/game/animation/joints';
import type { FighterView } from './FighterView';
import { type Colour, Lines } from './Lines';

const BONE: Colour = [0.95, 0.95, 0.9], JOINT: Colour = [1, 0.8, 0.12], FLESH: Colour = [0.16, 0.3, 0.42];
const WANTED: Colour = [1, 0.4, 0.05], REACHED: Colour = [0.15, 1, 0.35], POLE: Colour = [0.1, 0.85, 1], BLOW: Colour = [1, 0.15, 0.85], PRINT: Colour = [0.65, 0.45, 1], STEP: Colour = [1, 0.9, 0.2];
/** Joints that bend in a fight. Those of the fingers are only shown as bones. */
const BENDS = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head', ...SIDES.flatMap((s) => ['clavicle', 'upperarm', 'lowerarm', 'hand', 'thigh', 'calf', 'foot', 'ball'].map((n) => `${n}_${s}`))];

const a = new Vector3(), b = new Vector3(), up = new Vector3(0, 1, 0);

/**
 * Shows what moves a figure: the bones as the skin follows them, the body volumes its limbs keep out of, where hands and feet are meant to
 * go and where they arrive, which way elbows and knees point, the footprints and the place a blow is led to. Training mode only.
 */
export class RigOverlay {
  private lines = new Lines(3600);
  get mesh() { return this.lines.mesh; }

  update(fighters: readonly FighterView[]) {
    this.lines.begin();
    for (const f of fighters) this.draw(f);
    this.lines.end();
  }

  private draw(view: FighterView) {
    const l = this.lines, { body } = view, { rig, feet } = body, world = view.model.root.matrixWorld, k = rig.scale;
    // --- volumes first, so that everything else is drawn over them
    rig.trunk?.outline((p, q) => l.line(a.copy(p).applyMatrix4(world), b.copy(q).applyMatrix4(world), FLESH));
    if (rig.limbs) for (const s of SIDES) for (const c of [...rig.arms[s].solid, ...rig.legs[s].solid]) l.tube(a.copy(c.a).applyMatrix4(world).clone(), b.copy(c.b).applyMatrix4(world).clone(), c.ra, c.rb, FLESH);

    // --- skeleton: read from the bones themselves
    for (const [name, bone] of rig.joints.bones) {
      const parent = bone.parent;
      if (name !== 'Root' && name !== 'pelvis' && parent && rig.joints.bones.has(parent.name)) l.line(at(parent.matrixWorld, a), at(bone.matrixWorld, b), BONE);
    }
    for (const n of BENDS) { const bone = rig.joints.bones.get(n); if (bone) l.knot(at(bone.matrixWorld, a).clone(), 0.018 * k, JOINT); }

    // --- goals: orange is wanted, green is reached
    for (const s of SIDES) {
      const arm = rig.arms[s], leg = rig.legs[s];
      this.goal(arm.goal, arm.wrist, arm.elbow, arm.shoulder, world, k);
      this.goal(leg.goal, leg.ankle, leg.knee, leg.hip, world, k);
      const print = feet[s];
      if (print.mode === 'air') continue;
      const c = print.mode === 'down' ? PRINT : STEP, y = 0.012, x = Math.sin(print.yaw), z = Math.cos(print.yaw), wide = 0.05 * k, heel = -0.07 * k, toe = 0.19 * k, corner = (along: number, side: number) => new Vector3(print.x + x * along + z * side, y, print.z + z * along - x * side);
      const q = [corner(heel, -wide), corner(toe, -wide), corner(toe, wide), corner(heel, wide)];
      q.forEach((p, i) => l.line(p, q[(i + 1) % 4], c));
    }

    // --- the blow and the hand that catches one
    const blow = body.aimed;
    if (blow) { l.cross(blow.at, 0.09 * k, BLOW); if (blow.limb) l.line(body.joint(blow.limb, a), blow.at, BLOW); }
    if (body.catch.ready || body.catch.grip > 0) l.circle(body.catch.at, up, 0.1 * k, BLOW);
  }

  private goal(wanted: Vector3, reached: Vector3, mid: Vector3, top: Vector3, world: Matrix4, k: number) {
    const l = this.lines, w = wanted.clone().applyMatrix4(world), r = reached.clone().applyMatrix4(world), m = mid.clone().applyMatrix4(world), t = top.clone().applyMatrix4(world);
    l.cross(w, 0.05 * k, WANTED); l.knot(r, 0.03 * k, REACHED); l.line(w, r, WANTED);
    // away from the line between shoulder and wrist or hip and ankle: the side to which the joint bends
    const line = r.clone().sub(t), out = m.clone().sub(t); out.addScaledVector(line, -out.dot(line) / Math.max(1e-6, line.lengthSq()));
    if (out.length() > 0.01) l.line(m, out.setLength(0.16 * k).add(m), POLE);
  }

  dispose() { this.lines.dispose(); }
}

const at = (m: Matrix4, out: Vector3): Vector3 => out.setFromMatrixPosition(m);
