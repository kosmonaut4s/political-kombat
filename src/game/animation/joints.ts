import { type Bone, Matrix4, type Object3D, Quaternion, Vector3 } from 'three';

export type Side = 'l' | 'r';
export const SIDES: readonly Side[] = ['l', 'r'];

/** Two bones that bend like an arm or a leg. */
export interface TwoBone { a: string; b: string; c: string; l1: number; l2: number; side: 1 | -1; restA: Quaternion; restB: Quaternion }

const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), back = new Vector3(), m = new Matrix4(), q1 = new Quaternion(), q2 = new Quaternion();

/** Orthonormal frame with x along `dir` and y towards `bend`. */
export function frame(out: Quaternion, dir: Vector3, bend: Vector3): Quaternion {
  const x = v1.copy(dir).normalize(), z = v2.crossVectors(x, bend);
  if (z.lengthSq() < 1e-8) z.crossVectors(x, v3.set(0.3, 1, 0.2));
  z.normalize();
  return out.setFromRotationMatrix(m.makeBasis(x, v3.crossVectors(z, x), z));
}

/**
 * The bones of a figure, their rest places and where they are now, in the figure's own space. All rest rotations are identity, so
 * rotations can be computed in that space and converted to local ones.
 */
export class Joints {
  readonly bones = new Map<string, Bone>();
  readonly rest = new Map<string, Vector3>();
  readonly turn = new Map<string, Quaternion>();
  readonly pos = new Map<string, Vector3>();

  constructor(root: Object3D) {
    root.traverse((o) => { if ((o as Bone).isBone) this.bones.set(o.name, o as Bone); });
    const visit = (b: Bone, parent: Vector3) => {
      const p = parent.clone().add(b.position);
      this.rest.set(b.name, p); this.turn.set(b.name, new Quaternion()); this.pos.set(b.name, p.clone());
      for (const c of b.children) if ((c as Bone).isBone) visit(c as Bone, p);
    };
    const top = this.bones.get('Root');
    if (!top) throw new Error('Character model has no "Root" bone');
    visit(top, new Vector3());
  }

  /** From one joint to another in the unposed skeleton. */
  span(from: string, to: string): Vector3 { return this.rest.get(to)!.clone().sub(this.rest.get(from)!); }

  /** Puts a joint where its parent carries it. */
  place(name: string, parent: string): Vector3 {
    return this.pos.get(name)!.copy(this.rest.get(name)!).sub(this.rest.get(parent)!).applyQuaternion(this.turn.get(parent)!).add(this.pos.get(parent)!);
  }

  /** Turns a bone to `q` and puts its joint where the parent carries it. */
  set(name: string, parent: string, q: Quaternion): void {
    this.turn.get(name)!.copy(q);
    this.bones.get(name)!.quaternion.copy(q1.copy(this.turn.get(parent)!).invert().multiply(q));
    this.place(name, parent);
  }

  pair(a: string, b: string, c: string, side: 1 | -1, bend: Vector3): TwoBone {
    const d1 = this.span(a, b), d2 = this.span(b, c);
    return { a, b, c, side, l1: d1.length(), l2: d2.length(), restA: frame(new Quaternion(), d1, bend).invert(), restB: frame(new Quaternion(), d2, bend).invert() };
  }

  /** Bends two bones so that they run over `mid` to `end`; both have to be within their lengths. `out` is the side the middle joint points to. */
  bend(l: TwoBone, parent: string, mid: Vector3, end: Vector3, out: Vector3): void {
    const s = this.place(l.a, parent);
    back.copy(out).negate();
    this.set(l.a, parent, frame(q2, v4.copy(mid).sub(s), back).multiply(l.restA));
    this.set(l.b, l.a, frame(q2, v4.copy(end).sub(mid), back).multiply(l.restB));
    this.place(l.c, l.b);
  }
}

/** Where the middle joint of a limb can be: on a circle around the line from its root to its end. */
export class Swivel {
  readonly dir = new Vector3();
  readonly centre = new Vector3();
  readonly end = new Vector3();
  /** direction for the angle 0, and the one a quarter turn further */
  readonly u = new Vector3();
  readonly w = new Vector3();
  radius = 0;
  dist = 0;

  /** `least` and `most` are the shortest and longest distance the limb can span. */
  set(root: Vector3, target: Vector3, l1: number, l2: number, least: number, most: number, pole: Vector3): void {
    const { dir } = this;
    dir.copy(target).sub(root);
    this.dist = Math.min(Math.max(dir.length(), least), most);
    if (dir.lengthSq() < 1e-10) dir.set(0, -1, 0);
    dir.normalize();
    const cos = (l1 * l1 + this.dist * this.dist - l2 * l2) / (2 * l1 * this.dist);
    this.radius = l1 * Math.sqrt(Math.max(0, 1 - cos * cos));
    this.centre.copy(root).addScaledVector(dir, l1 * cos);
    this.end.copy(root).addScaledVector(dir, this.dist);
    this.u.copy(pole).addScaledVector(dir, -pole.dot(dir));
    if (this.u.lengthSq() < 1e-8) this.u.set(dir.z, dir.x, dir.y).addScaledVector(dir, -(dir.z * dir.x + dir.x * dir.y + dir.y * dir.z));
    this.u.normalize();
    this.w.crossVectors(dir, this.u);
  }
  /** Side the middle joint points to. */
  side(phi: number, out: Vector3): Vector3 { return out.copy(this.u).multiplyScalar(Math.cos(phi)).addScaledVector(this.w, Math.sin(phi)); }
  at(phi: number, out: Vector3): Vector3 { return this.side(phi, out).multiplyScalar(this.radius).add(this.centre); }
  /** Angle of a direction, or null when it runs along the limb. */
  angle(d: Vector3): number | null { const x = d.dot(this.u), y = d.dot(this.w); return x * x + y * y < 0.04 * d.lengthSq() ? null : Math.atan2(y, x); }
}

/** Distance between both ends of a limb whose middle joint is bent by `flex` degrees. */
export const span = (l1: number, l2: number, flex: number): number => Math.sqrt(l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos((flex * Math.PI) / 180));
export const turnBy = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
