import { Quaternion, type SkinnedMesh, Vector3 } from 'three';
import { type Capsule, capsule, eachCorner, put, short } from './limbs';

/** Bones from the hips to the crown, with the height in metres where the first section starts. */
const CHAIN = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] as const;
const BELOW = 0.12, STEP = 0.065, DIRECTIONS = 16, FADE = 0.07;
/** Trunk of the slim person the poses were drawn and recorded for: metres from the spine to the side, front and back. */
const SLIM = { side: 0.15, front: 0.155, back: 0.075 };
/** Distance from the slim body over which the difference between both bodies fades out. */
const NEAR = 0.26;

const SIN = Array.from({ length: DIRECTIONS }, (_, i) => Math.sin((i / DIRECTIONS) * Math.PI * 2)), COS = Array.from({ length: DIRECTIONS }, (_, i) => Math.cos((i / DIRECTIONS) * Math.PI * 2));

/** One cross-section: distance of the surface from the spine in 16 directions, starting at the front. */
interface Section { bone: string; y: number; z: number; r: Float32Array }
/** What has been measured of a body, as it lies in the file of the figure; metres. */
export interface TrunkData { sections: { bone: string; y: number; z: number; r: number[] }[]; fore: number; cuff: number; jaw: number[]; chin: number[] }
type Joints = ReadonlyMap<string, Vector3>;
type Turns = ReadonlyMap<string, Quaternion>;

const v = new Vector3(), ax = new Vector3(), q = new Quaternion();
/** result of the last `find` */
const at = { x: 0, z: 0, l: 0, r: 0, fade: 0, a: 0, b: 0, t: 0, slim: 0 };
const smooth = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

/**
 * Body volume of one figure, measured from its mesh. The recorded people were slimmer than most of our figures and wore no
 * jackets, so without it their hands would sink into bellies and sweaters.
 */
export class Trunk {
  /** half thickness of a sleeve in the middle of the forearm and at the wrist */
  readonly fore: number;
  readonly cuff: number;
  /** The chin sticks out over the neck, which shows when the head is thrown back. */
  readonly jaw: Capsule = capsule();
  private chin = new Vector3();
  private scale: number;
  private sections: Section[];
  private slim: Float32Array;
  private centre: Vector3[];
  private side: Vector3[];
  private front: Vector3[];

  private constructor(sections: Section[], fore: number, cuff: number, scale: number) {
    this.sections = sections; this.fore = fore; this.cuff = cuff; this.scale = scale;
    this.slim = Float32Array.from({ length: DIRECTIONS }, (_, i) => { const a = (i / DIRECTIONS) * Math.PI * 2, c = Math.cos(a); return scale / Math.hypot(Math.sin(a) / SLIM.side, c / (c > 0 ? SLIM.front : SLIM.back)); });
    this.centre = sections.map(() => new Vector3()); this.side = sections.map(() => new Vector3()); this.front = sections.map(() => new Vector3());
  }

  static from(d: TrunkData, scale: number): Trunk {
    const t = new Trunk(d.sections.map((s) => ({ ...s, r: Float32Array.from(s.r) })), d.fore, d.cuff, scale);
    [t.jaw.ra, t.jaw.rb] = d.jaw; t.chin.fromArray(d.chin);
    return t;
  }
  get data(): TrunkData { return { sections: this.sections.map((s) => ({ bone: s.bone, y: short(s.y), z: short(s.z), r: [...s.r].map(short) })), fore: short(this.fore), cuff: short(this.cuff), jaw: [this.jaw.ra, this.jaw.rb].map(short), chin: this.chin.toArray().map(short) }; }

  /** `rest` holds the joints of the unposed skeleton. */
  static measure(meshes: readonly SkinnedMesh[], rest: Joints, scale: number): Trunk {
    const cloud = new Map<string, number[]>(CHAIN.map((b) => [b, []])), sleeve: number[][] = [[], []];
    const elbow = rest.get('lowerarm_l')!, along = rest.get('hand_l')!.clone().sub(elbow), length = along.length();
    along.divideScalar(length);
    for (const m of meshes) {
      // the skin matrices take every corner into the frame of its strongest bone
      const into = m.skeleton.bones.map(({ name }, i) => { const list = cloud.get(name), arm = name === 'lowerarm_l' || name === 'lowerarm_t_l'; return list || arm ? { e: m.skeleton.boneInverses[i].clone().multiply(m.bindMatrix).elements, list } : null; }), one: number[] = [];
      eachCorner(m, (bone, x, y, z) => {
        const i = into[bone];
        if (!i) return;
        if (i.list) { put(i.e, x, y, z, i.list); return; }
        one.length = 0; put(i.e, x, y, z, one);
        const t = v.fromArray(one).dot(along) / length;
        if (t > 0.35 && t < 1) sleeve[t > 0.75 ? 1 : 0].push(v.addScaledVector(along, -t * length).length());
      });
    }
    const mean = (a: number[], or: number) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : or * scale);
    const sections: Section[] = [];
    for (const [i, bone] of CHAIN.entries()) {
      const p = cloud.get(bone)!, next = CHAIN[i + 1];
      let top = 0;
      if (next) top = rest.get(next)!.distanceTo(rest.get(bone)!); else for (let k = 1; k < p.length; k += 3) top = Math.max(top, p[k]);
      const from = i ? 0 : -BELOW * scale, n = Math.max(1, Math.round((top - from) / (STEP * scale))), h = (top - from) / n;
      for (let s = 0; s < n; s++) {
        const y = from + (s + 0.5) * h, near: number[] = [];
        for (let k = 0; k < p.length; k += 3) if (Math.abs(p[k + 1] - y) < h * 0.75) near.push(k);
        if (near.length < 24) continue;
        let back = Infinity, front = -Infinity;
        for (const k of near) { back = Math.min(back, p[k + 2]); front = Math.max(front, p[k + 2]); }
        // measured from the spine, not from the middle: what comes from the front leaves towards the front
        const z = back + (front - back) * 0.32, r = new Float32Array(DIRECTIONS);
        for (const k of near) { const a = Trunk.slot(p[k], p[k + 2] - z), d = Math.hypot(p[k], p[k + 2] - z), j = Math.round(a) % DIRECTIONS; r[j] = Math.max(r[j], d); }
        for (let round = 0; round < 3; round++) for (let j = 0; j < DIRECTIONS; j++) if (!r[j]) r[j] = Math.max(r[(j + 1) % DIRECTIONS], r[(j + 15) % DIRECTIONS]) * 0.96;
        // both sides alike, and no single vertex sticks out
        const even = r.map((d, j) => (d + r[(DIRECTIONS - j) % DIRECTIONS]) / 2);
        sections.push({ bone, y, z, r: even.map((d, j) => Math.min(d, (even[(j + 1) % DIRECTIONS] + even[(j + 15) % DIRECTIONS]) * 0.56)) });
      }
    }
    const body = new Trunk(sections, mean(sleeve[0], 0.045), mean(sleeve[1], 0.036), scale), face = cloud.get('head')!;
    // the head turns on a joint at the height of the nose: the mouth is 4 centimetres below it, the chin 8
    for (let k = 0; k < face.length; k += 3) if (Math.abs(face[k]) < 0.02 * scale && face[k + 1] > -0.1 * scale && face[k + 1] < -0.05 * scale) body.chin.z = Math.max(body.chin.z, face[k + 2]);
    body.jaw.ra = 0.06 * scale; body.jaw.rb = 0.038 * scale; body.chin.y = -0.055 * scale; body.chin.z = Math.max(0.02 * scale, body.chin.z - body.jaw.rb);
    return body;
  }

  /** Mean cross-section between the hips and the neck in square metres: who is heavy and who is light. */
  get girth(): number {
    let sum = 0, n = 0;
    for (const { bone, r } of this.sections) if (bone !== 'head' && bone !== 'neck_01') { n++; for (let j = 0; j < DIRECTIONS; j++) sum += r[j] * r[(j + 1) % DIRECTIONS]; }
    return (sum / Math.max(1, n)) * Math.sin((Math.PI * 2) / DIRECTIONS) / 2;
  }

  private static slot(x: number, z: number): number { return ((Math.atan2(x, z) / (Math.PI * 2)) * DIRECTIONS + DIRECTIONS) % DIRECTIONS; }

  /** Takes over the present pose of the spine. */
  place(pos: Joints, turn: Turns): void {
    for (const [i, s] of this.sections.entries()) {
      q.copy(turn.get(s.bone)!);
      this.centre[i].set(0, s.y, s.z).applyQuaternion(q).add(pos.get(s.bone)!);
      this.side[i].set(1, 0, 0).applyQuaternion(q);
      this.front[i].set(0, 0, 1).applyQuaternion(q);
    }
    q.copy(turn.get('head')!);
    this.jaw.a.set(0, -0.03 * this.scale, 0.02 * this.scale).applyQuaternion(q).add(pos.get('head')!); this.jaw.b.copy(this.chin).applyQuaternion(q).add(pos.get('head')!);
  }

  /** Looks up the section next to a point. False when it is far away. */
  private find(point: Vector3): boolean {
    const c = this.centre, n = c.length;
    let best = 0, bt = 0, bd = Infinity;
    for (let i = 0; i + 1 < n; i++) {
      ax.copy(c[i + 1]).sub(c[i]);
      const t = Math.min(1, Math.max(0, v.copy(point).sub(c[i]).dot(ax) / Math.max(ax.lengthSq(), 1e-6))), d = v.addScaledVector(ax, -t).lengthSq();
      if (d < bd) { bd = d; best = i; bt = t; }
    }
    if (bd > 0.36) return false;
    const j = Math.min(n - 1, best + 1);
    ax.copy(c[j]).sub(c[best]);
    v.copy(point).sub(c[best]).addScaledVector(ax, -bt);
    // the body ends below the hips and above the crown; where it is only bent, on the outer side of a neck for example, it goes on
    const along = Math.abs(v.dot(ax.normalize())), ends = (best === 0 && bt === 0) || (best === n - 2 && bt === 1);
    at.fade = ends ? Math.max(0, 1 - along / FADE) : 1;
    if (at.fade === 0) return false;
    at.x = v.dot(this.side[best]) * (1 - bt) + v.dot(this.side[j]) * bt; at.z = v.dot(this.front[best]) * (1 - bt) + v.dot(this.front[j]) * bt;
    at.l = Math.max(ends ? Math.hypot(at.x, at.z) : v.length(), 1e-4); at.a = best; at.b = j; at.t = bt;
    const a = Trunk.slot(at.x, at.z), k = Math.floor(a), u = a - k, k0 = k % DIRECTIONS, k1 = (k + 1) % DIRECTIONS, ra = this.sections[best].r, rb = this.sections[j].r;
    at.r = (ra[k0] * (1 - u) + ra[k1] * u) * (1 - bt) + (rb[k0] * (1 - u) + rb[k1] * u) * bt;
    at.slim = this.slim[k0] * (1 - u) + this.slim[k1] * u;
    return true;
  }

  /** Way out for the point found last: away from the spine, but straight ahead in front of the belly, so that hands that touch stay together. Returns the detour. */
  private outward(out: Vector3): number {
    const side = 1 - smooth(at.z / 0.06) * (1 - smooth((Math.abs(at.x) - 0.08) / 0.12)), x = at.x * side, l = Math.max(Math.hypot(x, at.z), 1e-4);
    out.copy(this.side[at.a]).lerp(this.side[at.b], at.t).multiplyScalar(x / l).addScaledVector(v.copy(this.front[at.a]).lerp(this.front[at.b], at.t), at.z / l).normalize();
    return Math.min(1.4, (l * at.l) / Math.max(1e-6, x * at.x + at.z * at.z));
  }

  /** Carries a point from the slim body over to this one: what lay on its surface lies on the surface again, what is far away stays. `share` is how much of the way it goes. */
  widen(point: Vector3, out: Vector3, share = 1): Vector3 {
    if (!this.find(point)) return point;
    const more = Math.max(0, at.r - at.slim) * at.fade * share, u = Math.min(1, Math.max(0, (at.l - at.slim) / Math.max(NEAR * this.scale, more * 2)));
    if (more === 0 || u === 1) return point;
    this.outward(out);
    return point.addScaledVector(out, more * (1 - smooth(u)));
  }

  /** How far and where a point has to move to keep `margin` to the surface. Returns 0 when it is free. */
  clear(point: Vector3, margin: number, out: Vector3): number {
    if (!this.find(point)) return 0;
    const depth = (at.r + margin - at.l) * at.fade;
    if (depth <= 0) return 0;
    return depth * this.outward(out);
  }

  /** Distance of a point to the surface, below 0 inside; Infinity when it is far away. */
  distance(point: Vector3): number {
    if (!this.find(point)) return Infinity;
    const gap = at.l - at.r, over = (1 - at.fade) * FADE;
    return over > 1e-4 ? Math.hypot(Math.max(0, gap), over) : gap;
  }

  /** Lowest point of the body, for somebody who lies or falls. */
  lowest(): number {
    let y = Infinity;
    for (const [i, { r }] of this.sections.entries()) {
      const c = this.centre[i].y, s = this.side[i].y, f = this.front[i].y;
      if (c - 0.3 * this.scale > y) continue;
      for (let k = 0; k < DIRECTIONS; k++) y = Math.min(y, c + (s * SIN[k] + f * COS[k]) * r[k]);
    }
    return y;
  }
  /** Moves the whole body volume without measuring it again. */
  shift(dy: number): void { for (const c of this.centre) c.y += dy; this.jaw.a.y += dy; this.jaw.b.y += dy; }

  /** Every section as a closed line, for the view that shows the volumes. */
  outline(line: (from: Vector3, to: Vector3) => void): void {
    const from = new Vector3(), to = new Vector3(), point = (i: number, k: number, out: Vector3) => out.copy(this.centre[i]).addScaledVector(this.side[i], SIN[k] * this.sections[i].r[k]).addScaledVector(this.front[i], COS[k] * this.sections[i].r[k]);
    for (let i = 0; i < this.sections.length; i++) for (let k = 0; k < DIRECTIONS; k++) {
      point(i, k, from); line(from, point(i, (k + 1) % DIRECTIONS, to));
      if (i && k % 4 === 0) line(from, point(i - 1, k, to));
    }
  }
  /** Half width and depth to the front at every section, for tests and tools. */
  describe(): { bone: string; y: number; width: number; front: number; back: number }[] {
    return this.sections.map((s) => ({ bone: s.bone, y: s.y, width: s.r[DIRECTIONS / 4], front: s.z + s.r[0], back: s.z - s.r[DIRECTIONS / 2] }));
  }
}
