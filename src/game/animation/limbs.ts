import { type BufferAttribute, type InterleavedBufferAttribute, type SkinnedMesh, Vector3 } from 'three';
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

/** Thousandths of a millimetre are enough for a number in a file. */
export const short = (x: number): number => Math.round(x * 1e6) / 1e6;
const flat = (a: BufferAttribute | InterleavedBufferAttribute) => ('data' in a ? { list: a.data.array, step: a.data.stride, from: a.offset } : { list: a.array, step: a.itemSize, from: 0 });
/** Every corner of a skin with the bone it hangs on most, straight from the buffers: a figure has 25,000 of them, and a menu full of people is waiting. */
export function eachCorner(m: SkinnedMesh, see: (bone: number, x: number, y: number, z: number) => void): void {
  const { position, skinIndex, skinWeight } = m.geometry.attributes, p = flat(position), b = flat(skinIndex), w = flat(skinWeight);
  for (let i = 0; i < position.count; i++) {
    const at = p.from + i * p.step, bone = b.from + i * b.step, weight = w.from + i * w.step;
    let best = 0;
    for (let k = 1; k < 4; k++) if (w.list[weight + k] > w.list[weight + best]) best = k;
    see(b.list[bone + best], p.list[at], p.list[at + 1], p.list[at + 2]);
  }
}
/** A corner in the frame of a bone, `e` being the elements of the matrix that leads there. */
export function put(e: readonly number[], x: number, y: number, z: number, list: number[]): void {
  list.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
}

const TUBES = ['upper', 'fore', 'thigh', 'shin'] as const;
/** What has been measured of arms, legs and shoes, as it lies in the file of the figure: points and half thicknesses in metres. */
export interface LimbsData { tubes: Record<(typeof TUBES)[number], Record<Side, { c: number[][]; r: number[] }>>; sole: Record<Side, { foot: number[][]; toe: number[][] }> }

/** How thick arms and legs are and what the soles look like, measured from the mesh. */
export class Limbs {
  readonly upper = {} as Record<Side, Tube>;
  readonly fore = {} as Record<Side, Tube>;
  readonly thigh = {} as Record<Side, Tube>;
  readonly shin = {} as Record<Side, Tube>;
  readonly sole = {} as Record<Side, Sole>;
  /** middle of the closed hand in the frame of the hand, and its half thickness */
  readonly fist = {} as Record<Side, { c: Vector3; r: number }>;

  static from(d: LimbsData, j: Joints, scale: number): Limbs {
    const out = new Limbs(), points = (l: number[][]) => l.map((p) => new Vector3().fromArray(p));
    for (const s of SIDES) {
      for (const t of TUBES) out[t][s] = { c: points(d.tubes[t][s].c), r: d.tubes[t][s].r };
      out.sole[s] = { foot: points(d.sole[s].foot), toe: points(d.sole[s].toe) };
    }
    out.close(j, scale);
    return out;
  }
  get data(): LimbsData {
    const points = (l: Vector3[]) => l.map((p) => p.toArray().map(short)), both = <T>(f: (s: Side) => T) => ({ l: f('l'), r: f('r') });
    return { tubes: Object.fromEntries(TUBES.map((t) => [t, both((s) => ({ c: points(this[t][s].c), r: this[t][s].r.map(short) }))])) as LimbsData['tubes'], sole: both((s) => ({ foot: points(this.sole[s].foot), toe: points(this.sole[s].toe) })) };
  }

  /** Where the closed hands are. Fingers fold under the palm, so the middle of a fist lies below the bones. */
  private close(j: Joints, scale: number) {
    for (const s of SIDES) {
      const knuckle = j.span(`hand_${s}`, `middle_01_${s}`), palm = knuckle.clone().normalize(), across = j.span(`index_01_${s}`, `pinky_01_${s}`).normalize(), side = s === 'l' ? 1 : -1;
      this.fist[s] = { c: knuckle.clone().multiplyScalar(0.82).addScaledVector(palm.cross(across).normalize(), 0.014 * scale * -side), r: knuckle.length() * 0.47 };
    }
  }

  static measure(meshes: readonly SkinnedMesh[], j: Joints, scale: number): Limbs {
    const out = new Limbs(), parts = Object.keys(AROUND) as Part[], list = new Map<string, number[]>(), index = new Map(meshes[0].skeleton.bones.map((b, i) => [b.name, i]));
    for (const m of meshes) {
      const { bones, boneInverses } = m.skeleton, into = new Map<string, { e: number[]; to: number[] }>();
      // everything is measured in the pose the figure was modelled in, as seen from the bone in the middle
      const of = bones.map((b) => parts.filter((p) => AROUND[p].test(b.name)).map((p) => {
        const n = `${p}_${b.name.slice(-1)}`; let i = into.get(n);
        if (!i) { const to = list.get(n) ?? []; list.set(n, to); into.set(n, i = { e: boneInverses[index.get(n)!].clone().multiply(m.bindMatrix).elements, to }); }
        return i;
      }));
      eachCorner(m, (bone, x, y, z) => { for (const { e, to } of of[bone]) put(e, x, y, z, to); });
    }
    const of = (bone: string, s: Side) => `${bone}_${s}`;
    for (const s of SIDES) {
      const tube = (bone: Part, child: string, or: number): Tube => {
        const axis = j.span(of(bone, s), of(child, s)), length = axis.length(), p = list.get(of(bone, s)) ?? [], c: Vector3[] = [], r: number[] = [];
        axis.divideScalar(length);
        const u = new Vector3(0, 0, 1).addScaledVector(axis, -axis.z).normalize(), v = axis.clone().cross(u), rings = STATIONS.map(() => Array.from({ length: ROUND }, (): number[] => []));
        for (let i = 0; i < p.length; i += 3) {
          const t = (p[i] * axis.x + p[i + 1] * axis.y + p[i + 2] * axis.z) / length, n = Math.round(t * 4);
          if (n < 0 || n > 4 || Math.abs(t - STATIONS[n]) > 0.12) continue;
          const x = p[i] * u.x + p[i + 1] * u.y + p[i + 2] * u.z, y = p[i] * v.x + p[i + 1] * v.y + p[i + 2] * v.z, l = Math.hypot(x, y);
          if (l < 0.17 * scale) rings[n][Math.round((Math.atan2(y, x) / (Math.PI * 2)) * ROUND + ROUND) % ROUND].push(l);
        }
        for (const [n, at] of STATIONS.entries()) {
          const seen = rings[n].map((l) => (l.length ? l.sort((a, b) => a - b)[Math.floor((l.length - 1) * 0.7)] : 0)), known = seen.filter((x) => x > 0);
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
      const points = (bone: string) => { const l = list.get(of(bone, s)) ?? []; return Array.from({ length: l.length / 3 }, (_, i) => new Vector3(l[i * 3], l[i * 3 + 1], l[i * 3 + 2])); };
      const feet = points('foot'), toes = points('ball'), shift = j.span(of('foot', s), of('ball', s)), all = [...feet, ...toes.map((p) => p.clone().add(shift))], low = Math.min(...all.map((p) => p.y), Infinity);
      const corner = (l: Vector3[], y0: number): Vector3[] => {
        const flat = l.filter((p) => p.y < y0 + 0.012 * scale), z = [Math.min(...flat.map((p) => p.z)), Math.max(...flat.map((p) => p.z))], res: Vector3[] = [];
        if (!flat.length) return [];
        for (const u of [0.06, 0.94]) { const row = flat.filter((p) => Math.abs((p.z - z[0]) / Math.max(1e-6, z[1] - z[0]) - u) < 0.14), x = row.map((p) => p.x); if (row.length) for (const e of [Math.min(...x), Math.max(...x)]) res.push(new Vector3(e, y0, z[0] + (z[1] - z[0]) * (u < 0.5 ? 0 : 1))); }
        return res;
      };
      const ankle = j.rest.get(of('foot', s))!.y, foot = corner(feet, low), toe = corner(toes, low - shift.y);
      out.sole[s] = { foot: foot.length ? foot : [new Vector3(0, -ankle, -0.05 * scale), new Vector3(0, -ankle, shift.z)], toe: toe.length ? toe : [new Vector3(0, -ankle - shift.y, 0.07 * scale)] };
    }
    out.close(j, scale);
    return out;
  }
}
