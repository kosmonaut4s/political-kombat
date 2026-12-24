import { Quaternion, type SkinnedMesh, Vector3 } from 'three';

/** Bones from the hips to the crown, with the height in metres where the first section starts. */
const CHAIN = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head'] as const;
const BELOW = 0.12, STEP = 0.065, DIRECTIONS = 16, FADE = 0.07;
/** Trunk of the slim person the poses were drawn and recorded for: metres from the spine to the side, front and back. */
const SLIM = { side: 0.15, front: 0.155, back: 0.075 };
/** Distance from the slim body over which the difference between both bodies fades out. */
const NEAR = 0.26;

/** One cross-section: distance of the surface from the spine in 16 directions, starting at the front. */
interface Section { bone: string; y: number; z: number; r: Float32Array }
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

  /** `rest` holds the joints of the unposed skeleton. */
  static measure(meshes: readonly SkinnedMesh[], rest: Joints, scale: number): Trunk {
    const cloud = new Map<string, number[]>(CHAIN.map((b) => [b, []])), sleeve: number[][] = [[], []];
    const elbow = rest.get('lowerarm_l')!, along = rest.get('hand_l')!.clone().sub(elbow), length = along.length();
    along.divideScalar(length);
    for (const m of meshes) {
      const vertex = m.geometry.attributes.position, si = m.geometry.attributes.skinIndex, sw = m.geometry.attributes.skinWeight, bones = m.skeleton.bones;
      // the skin matrices take every vertex into the frame of its strongest bone
      const into = bones.map((_, i) => m.skeleton.boneInverses[i].clone().multiply(m.bindMatrix));
      for (let i = 0; i < vertex.count; i++) {
        let best = 0;
        for (let k = 1; k < 4; k++) if (sw.getComponent(i, k) > sw.getComponent(i, best)) best = k;
        const b = si.getComponent(i, best), name = bones[b].name, list = cloud.get(name), arm = name === 'lowerarm_l' || name === 'lowerarm_t_l';
        if (!list && !arm) continue;
        v.fromBufferAttribute(vertex, i).applyMatrix4(into[b]);
        if (list) list.push(v.x, v.y, v.z);
        else { const t = v.dot(along) / length; if (t > 0.35 && t < 1) sleeve[t > 0.75 ? 1 : 0].push(v.addScaledVector(along, -t * length).length()); }
      }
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
    return new Trunk(sections, mean(sleeve[0], 0.045), mean(sleeve[1], 0.036), scale);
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
    at.fade = Math.max(0, 1 - Math.abs(v.dot(ax.normalize())) / FADE);
    if (at.fade === 0) return false;
    at.x = v.dot(this.side[best]) * (1 - bt) + v.dot(this.side[j]) * bt; at.z = v.dot(this.front[best]) * (1 - bt) + v.dot(this.front[j]) * bt;
    at.l = Math.max(Math.hypot(at.x, at.z), 1e-4); at.a = best; at.b = j; at.t = bt;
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

  /** Carries a point from the slim body over to this one: what lay on its surface lies on the surface again, what is far away stays. */
  widen(point: Vector3, out: Vector3): Vector3 {
    if (!this.find(point)) return point;
    const more = Math.max(0, at.r - at.slim) * at.fade, u = Math.min(1, Math.max(0, (at.l - at.slim) / Math.max(NEAR * this.scale, more * 2)));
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

  /** Half width and depth to the front at every section, for tests and tools. */
  describe(): { bone: string; y: number; width: number; front: number; back: number }[] {
    return this.sections.map((s) => ({ bone: s.bone, y: s.y, width: s.r[DIRECTIONS / 4], front: s.z + s.r[0], back: s.z - s.r[DIRECTIONS / 2] }));
  }
}
