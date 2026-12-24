import { Matrix4, type SkinnedMesh, Vector3 } from 'three';
import { type Joints, type Side, SIDES } from './joints';

/** Flesh and cloth around a bone at 0, 1/4, 1/2, 3/4 and the end of its length: middle of the cross-section in the frame of the bone, and half thickness. */
export interface Tube { c: Vector3[]; r: number[] }
/** Points on which a shoe can stand: `foot` in the frame of the foot, `toe` in that of the toes. */
export interface Sole { foot: Vector3[]; toe: Vector3[] }
/** Tapered capsule in the space of the figure. `r` holds the half thickness at the measured stations, for a limb that does not taper evenly. */
export interface Capsule { a: Vector3; b: Vector3; ra: number; rb: number; r?: readonly number[] }
/** Half thickness between the measured stations. */
export const tube = (r: readonly number[], t: number): number => { const x = Math.min(3.999, Math.max(0, t * 4)), i = Math.floor(x); return r[i] + (r[i + 1] - r[i]) * (x - i); };

const STATIONS = [0, 0.25, 0.5, 0.75, 1], ROUND = 8;
/** Bones whose skin surrounds a limb. Helper bones share the flesh of the bone they belong to. */
const AROUND = { upperarm: /^(shoulder_h|upperarm|upperarm_t|elbow_h|lowerarm)_/, lowerarm: /^(elbow_h|lowerarm|lowerarm_t)_/, thigh: /^(hip_h|thigh|thigh_t|knee_h|calf)_/, calf: /^(knee_h|calf)_/, foot: /^foot_/, ball: /^ball_/ };
type Part = keyof typeof AROUND;
const d = new Vector3(), w = new Vector3();

export const capsule = (): Capsule => ({ a: new Vector3(), b: new Vector3(), ra: 0, rb: 0 });
/** How deep a ball lies in a capsule; `out` points the shortest way out. Zero or less when it is free. */
export function inCapsule(c: Capsule, p: Vector3, r: number, out: Vector3): number {
  d.copy(c.b).sub(c.a); w.copy(p).sub(c.a);
  const t = Math.min(1, Math.max(0, w.dot(d) / Math.max(1e-8, d.lengthSq())));
  out.copy(w).addScaledVector(d, -t);
  const l = out.length();
  if (l > 1e-6) out.divideScalar(l); else out.set(0, 0, 1);
  return (c.r ? tube(c.r, t) : c.ra + (c.rb - c.ra) * t) + r - l;
}

/** How thick arms and legs are and what the soles look like, measured from the mesh. */
export class Limbs {
  readonly upper = {} as Record<Side, Tube>;
  readonly fore = {} as Record<Side, Tube>;
  readonly thigh = {} as Record<Side, Tube>;
  readonly shin = {} as Record<Side, Tube>;
  readonly sole = {} as Record<Side, Sole>;
  /** middle of the closed hand in the frame of the hand, and its half thickness */
  readonly fist = {} as Record<Side, { c: Vector3; r: number }>;

  static measure(meshes: readonly SkinnedMesh[], j: Joints, scale: number): Limbs {
    const out = new Limbs(), parts = Object.keys(AROUND) as Part[], list = new Map<string, Vector3[]>(), index = new Map(meshes[0].skeleton.bones.map((b, i) => [b.name, i]));
    for (const m of meshes) {
      const { position, skinIndex, skinWeight } = m.geometry.attributes, { bones, boneInverses } = m.skeleton;
      const of = bones.map((b) => parts.filter((p) => AROUND[p].test(b.name)).map((p) => `${p}_${b.name.slice(-1)}`));
      // everything is measured in the pose the figure was modelled in, as seen from the bone in the middle
      const into = new Map([...new Set(of.flat())].map((n): [string, Matrix4] => [n, boneInverses[index.get(n)!].clone().multiply(m.bindMatrix)]));
      for (let i = 0; i < position.count; i++) {
        let best = 0;
        for (let k = 1; k < 4; k++) if (skinWeight.getComponent(i, k) > skinWeight.getComponent(i, best)) best = k;
        for (const n of of[skinIndex.getComponent(i, best)]) {
          const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(into.get(n)!), l = list.get(n);
          if (l) l.push(p); else list.set(n, [p]);
        }
      }
    }
    const of = (bone: string, s: Side) => `${bone}_${s}`;
    for (const s of SIDES) {
      const tube = (bone: Part, child: string, or: number): Tube => {
        const axis = j.span(of(bone, s), of(child, s)), length = axis.length(), points = list.get(of(bone, s)) ?? [], c: Vector3[] = [], r: number[] = [];
        axis.divideScalar(length);
        const u = new Vector3(0, 0, 1).addScaledVector(axis, -axis.z).normalize(), v = axis.clone().cross(u);
        for (const at of STATIONS) {
          const ring: number[][] = Array.from({ length: ROUND }, () => []);
          for (const p of points) {
            const t = p.dot(axis) / length;
            if (Math.abs(t - at) > 0.12) continue;
            const x = p.dot(u), y = p.dot(v), l = Math.hypot(x, y);
            if (l < 0.17 * scale) ring[Math.round((Math.atan2(y, x) / (Math.PI * 2)) * ROUND + ROUND) % ROUND].push(l);
          }
          const seen = ring.map((l) => (l.length ? l.sort((a, b) => a - b)[Math.floor((l.length - 1) * 0.7)] : 0)), known = seen.filter((x) => x > 0);
          c.push(axis.clone().multiplyScalar(at * length));
          if (known.length < ROUND / 2) { r.push(or * scale); continue; }
          const mean = known.reduce((a, x) => a + x, 0) / known.length, full = seen.map((x) => x || mean);
          r.push(full.reduce((a, x) => a + x, 0) / ROUND);
          full.forEach((x, k) => { const a = (k / ROUND) * Math.PI * 2; c[c.length - 1].addScaledVector(u, (Math.cos(a) * x * 2) / ROUND).addScaledVector(v, (Math.sin(a) * x * 2) / ROUND); });
        }
        return { c, r };
      };
      out.upper[s] = tube('upperarm', 'lowerarm', 0.055); out.fore[s] = tube('lowerarm', 'hand', 0.045);
      out.thigh[s] = tube('thigh', 'calf', 0.085); out.shin[s] = tube('calf', 'foot', 0.06);
      const knuckle = j.span(of('hand', s), of('middle_01', s)), palm = knuckle.clone().normalize(), across = j.span(of('index_01', s), of('pinky_01', s)).normalize(), side = s === 'l' ? 1 : -1;
      // fingers fold under the palm, so the middle of a fist lies below the bones
      out.fist[s] = { c: knuckle.clone().multiplyScalar(0.82).addScaledVector(palm.cross(across).normalize(), 0.014 * scale * -side), r: knuckle.length() * 0.47 };
      const feet = list.get(of('foot', s)) ?? [], toes = list.get(of('ball', s)) ?? [], shift = j.span(of('foot', s), of('ball', s)), all = [...feet, ...toes.map((p) => p.clone().add(shift))], low = Math.min(...all.map((p) => p.y), Infinity);
      const corner = (l: Vector3[], y0: number): Vector3[] => {
        const flat = l.filter((p) => p.y < y0 + 0.012 * scale), z = [Math.min(...flat.map((p) => p.z)), Math.max(...flat.map((p) => p.z))], res: Vector3[] = [];
        if (!flat.length) return [];
        for (const u of [0.06, 0.94]) { const row = flat.filter((p) => Math.abs((p.z - z[0]) / Math.max(1e-6, z[1] - z[0]) - u) < 0.14), x = row.map((p) => p.x); if (row.length) for (const e of [Math.min(...x), Math.max(...x)]) res.push(new Vector3(e, y0, z[0] + (z[1] - z[0]) * (u < 0.5 ? 0 : 1))); }
        return res;
      };
      const ankle = j.rest.get(of('foot', s))!.y, foot = corner(feet, low), toe = corner(toes, low - shift.y);
      out.sole[s] = { foot: foot.length ? foot : [new Vector3(0, -ankle, -0.05 * scale), new Vector3(0, -ankle, shift.z)], toe: toe.length ? toe : [new Vector3(0, -ankle - shift.y, 0.07 * scale)] };
    }
    return out;
  }
}
