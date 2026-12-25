import { Matrix4, type SkinnedMesh, Vector3 } from 'three';
import type { Figure } from './figure';
import { LOOSE } from '@/game/characters/cloth';

export type Side = 'l' | 'r';
type Region = 'trunk' | 'head' | 'shoulder' | 'upper' | 'fore' | 'hand' | 'loin' | 'thigh' | 'shin' | 'foot';
/** Closed surfaces, and which of their regions a measurement asks for: `trunk`, `head`, `arm_l`, `leg_r` and so on. */
function part(b: string): { of: string[]; only: string[] } {
  const s = b.slice(-2);
  if (b.startsWith('arm')) return { of: [`shoulder${s}`, `upper${s}`, `fore${s}`, `hand${s}`], only: [`upper${s}`, `fore${s}`] };
  if (b.startsWith('leg')) return { of: [`loin${s}`, `thigh${s}`, `shin${s}`, `foot${s}`], only: [`thigh${s}`, `shin${s}`, `foot${s}`] };
  if (b.startsWith('hand')) return { of: [`fore${s}`, `hand${s}`], only: [`hand${s}`] };
  return { of: ['trunk', 'head', 'shoulder_l', 'shoulder_r', 'loin_l', 'loin_r'], only: [b] };
}
const FINGER = /^(index|middle|ring|pinky|thumb|palm_h|wrist_h)_/;
/** Thin shells that lie on the skin or inside of it: they enclose nothing. */
const SHELL = /^m_(eyes|brows|lashes|teeth|glasses|crop|stubble)$/;

interface Point { p: Vector3; n: Vector3; b: number[]; w: number[]; area: number; loose: boolean }

/** Points of the skin in one region; `out` and `dir` hold place and normal in the present pose, `area` the patch each one stands for. */
class Cloud {
  readonly n: number;
  readonly out: Float32Array;
  readonly dir: Float32Array;
  readonly area: Float32Array;
  /** 1 for coat tails and long hair: they spread on the floor, see the vertex shader in cloth.ts */
  readonly loose: Uint8Array;
  /** present extent: lower and upper corner */
  readonly box = new Float32Array(6);
  private src: Float32Array;
  private bone: Uint8Array;
  private weight: Float32Array;
  constructor(list: Point[]) {
    this.n = list.length; this.out = new Float32Array(this.n * 3); this.dir = new Float32Array(this.n * 3);
    this.src = new Float32Array(this.n * 6); this.bone = new Uint8Array(this.n * 4); this.weight = new Float32Array(this.n * 4); this.area = Float32Array.from(list, (v) => v.area); this.loose = Uint8Array.from(list, (v) => +v.loose);
    for (const [i, v] of list.entries()) { this.src.set([v.p.x, v.p.y, v.p.z, v.n.x, v.n.y, v.n.z], i * 6); this.bone.set(v.b, i * 4); this.weight.set(v.w, i * 4); }
  }
  skin(m: Float32Array) {
    const { src, bone, weight, out, dir, box } = this;
    box.fill(Infinity, 0, 3); box.fill(-Infinity, 3);
    for (let i = 0; i < this.n; i++) {
      const s = i * 6, x = src[s], y = src[s + 1], z = src[s + 2], a = src[s + 3], b = src[s + 4], c = src[s + 5];
      let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
      for (let k = 0; k < 4; k++) {
        const w = weight[i * 4 + k];
        if (w === 0) continue;
        const o = bone[i * 4 + k] * 16;
        px += w * (m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12]); py += w * (m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13]); pz += w * (m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]);
        nx += w * (m[o] * a + m[o + 4] * b + m[o + 8] * c); ny += w * (m[o + 1] * a + m[o + 5] * b + m[o + 9] * c); nz += w * (m[o + 2] * a + m[o + 6] * b + m[o + 10] * c);
      }
      const l = Math.hypot(nx, ny, nz) || 1, o = i * 3;
      out[o] = px; out[o + 1] = py; out[o + 2] = pz; dir[o] = nx / l; dir[o + 1] = ny / l; dir[o + 2] = nz / l;
      if (px < box[0]) box[0] = px; if (py < box[1]) box[1] = py; if (pz < box[2]) box[2] = pz;
      if (px > box[3]) box[3] = px; if (py > box[4]) box[4] = py; if (pz > box[5]) box[5] = pz;
    }
  }
}

/** `deep`: how far the worst point lies under the other surface, `lost`: share of the points more than a centimetre under it. */
export interface Overlap { deep: number; lost: number }

/**
 * The real skin of a figure in a pose, carried along by the skeleton exactly like on the graphics card. Independent of the
 * simplified body volumes the game itself uses, so that it can judge them.
 */
export class Flesh {
  readonly clouds = new Map<string, Cloud>();
  readonly soles: Record<Side, Cloud>;
  /** the hands hang on bones of their own */
  private skeletons: SkinnedMesh['skeleton'][];
  private matrices: Float32Array;

  constructor(f: Figure) {
    const list = new Map<string, Point[]>(), seen = new Map<string, Point>(), into = new Matrix4(), v = new Vector3(), k = f.height / 1.75;
    this.skeletons = [...new Set(f.meshes.map((m) => m.skeleton))];
    this.matrices = new Float32Array(this.skeletons.reduce((n, s) => n + s.bones.length * 16, 0));
    const { bones, boneInverses } = this.skeletons[0], bone = (n: string) => bones.find((b) => b.name === n)!;
    const along = (child: string) => bone(child).position.clone(), arm = { l: along('lowerarm_l'), r: along('lowerarm_r') }, leg = { l: along('calf_l'), r: along('calf_r') };
    const axis = new Vector3().setFromMatrixPosition(into.copy(boneInverses[bones.findIndex((b) => b.name === 'spine_02')]).invert());
    const sole: Record<Side, (Point & { y: number })[]> = { l: [], r: [] };
    for (const m of f.meshes) {
      if (SHELL.test(m.name)) continue;
      const { position, normal, skinIndex, skinWeight, _sway } = m.geometry.attributes, index = m.geometry.index!, area = new Float32Array(position.count), { bones, boneInverses } = m.skeleton, first = this.skeletons.slice(0, this.skeletons.indexOf(m.skeleton)).reduce((n, s) => n + s.bones.length, 0), { start } = m.geometry.drawRange, end = Math.min(index.count, start + m.geometry.drawRange.count);
      for (let i = start; i < end; i += 3) {
        const [x, y, z] = [0, 1, 2].map((j) => new Vector3().fromBufferAttribute(position, index.getX(i + j))), third = y.sub(x).cross(z.sub(x)).length() / 6;
        for (let j = 0; j < 3; j++) area[index.getX(i + j)] += third;
      }
      for (let i = 0; i < position.count; i++) {
        const b = [0, 1, 2, 3].map((j) => skinIndex.getComponent(i, j)), w = [0, 1, 2, 3].map((j) => skinWeight.getComponent(i, j)), sum = w[0] + w[1] + w[2] + w[3], best = b[w.indexOf(Math.max(...w))], name = bones[best].name;
        const p = new Vector3().fromBufferAttribute(position, i).applyMatrix4(m.bindMatrix), n = new Vector3().fromBufferAttribute(normal, i), s = name.slice(-1) as Side;
        v.copy(p).applyMatrix4(boneInverses[best]);
        const base = name.replace(/_[lr]$/, '');
        const share = (d: Vector3) => v.dot(d) / d.lengthSq();
        let r: Region | null = null;
        if (/^(pelvis|spine_0\d|neck_01)$/.test(base)) r = 'trunk'; else if (base === 'head') r = 'head';
        else if (/^(clavicle|shoulder_h)$/.test(base)) r = 'shoulder';
        else if (/^(upperarm|upperarm_t|elbow_h)$/.test(base)) r = base === 'elbow_h' || share(arm[s]) > 0.5 ? 'upper' : 'shoulder';
        // what is inside of the sleeve, `fore_h`, does not count
        else if (/^lowerarm/.test(base)) r = 'fore'; else if (base === 'hand' || FINGER.test(name)) r = 'hand';
        else if (/^(thigh|thigh_t|knee_h)$/.test(base)) r = base === 'knee_h' || share(leg[s]) > 0.45 ? 'thigh' : 'loin'; else if (base === 'hip_h') r = 'loin';
        else if (base === 'calf') r = 'shin'; else if (base === 'foot' || base === 'ball') r = 'foot';
        if (!r) continue;
        const e = { p, n: n.normalize(), b: b.map((x) => x + first), w: w.map((x) => x / sum), area: area[i], loose: (_sway?.getX(i) ?? 0) > LOOSE };
        if (r === 'foot') sole[s].push({ ...e, y: p.y });
        // inner faces of lapels and coat tails look towards the body and would turn inside out what lies in front of them
        if (r === 'trunk' && n.x * (p.x - axis.x) + n.z * (p.z - axis.z) < 0) continue;
        const cell = (r === 'trunk' || r === 'head' ? 0.03 : 0.024) * k, key = `${r === 'trunk' || r === 'head' ? r : `${r}_${s}`}`, at = `${key}:${Math.floor(p.x / cell)},${Math.floor(p.y / cell)},${Math.floor(p.z / cell)}`;
        const twin = seen.get(at);
        if (twin) { twin.area += e.area; continue; }
        seen.set(at, e);
        if (!list.has(key)) list.set(key, []);
        list.get(key)!.push(e);
      }
    }
    for (const [key, l] of list) this.clouds.set(key, new Cloud(l));
    const low = (l: (typeof sole)['l']) => { const y = Math.min(...l.map((x) => x.y)); return new Cloud(l.filter((x) => x.y < y + 0.012 * k)); };
    this.soles = { l: low(sole.l), r: low(sole.r) };
  }

  /** Call after the pose was applied and the world matrices were updated. */
  update() {
    const m = this.matrices;
    let at = 0;
    for (const s of this.skeletons) { s.update(); const own = s.boneMatrices as Float32Array, n = s.bones.length * 16; if (own.length < n) throw new Error('unexpected bone matrices'); m.set(own.subarray(0, n), at); at += n; }
    for (const c of this.clouds.values()) c.skin(m);
    this.soles.l.skin(m); this.soles.r.skin(m);
  }

  /** Share of the view around a point that is covered by the inside of these surfaces: 1 deep inside, 0 outside. */
  private covered(x: number, y: number, z: number, whole: string[]): number {
    let sum = 0;
    for (const key of whole) {
      const c = this.clouds.get(key);
      if (!c) continue;
      const { out, dir, area } = c;
      for (let i = 0, j = 0; i < area.length; i++, j += 3) { const dx = out[j] - x, dy = out[j + 1] - y, dz = out[j + 2] - z, d2 = dx * dx + dy * dy + dz * dz + 4e-4; sum += (area[i] * (dx * dir[j] + dy * dir[j + 1] + dz * dir[j + 2])) / (d2 * Math.sqrt(d2)); }
    }
    return sum / (4 * Math.PI);
  }

  /** How much of `a` has sunk into the body part `b` (see `PARTS`). */
  overlap(a: string, b: string): Overlap {
    let deep = 0, lost = 0;
    for (const x of this.sunk(a, b)) { deep = Math.max(deep, x[3]); if (x[3] > 0.01) lost++; }
    return { deep, lost: lost / (this.clouds.get(a)?.n ?? 1) };
  }

  /** The points of `a` that lie in `b`: place and depth. The nearest point of the other surface tells inside from outside. */
  sunk(a: string, b: string): [x: number, y: number, z: number, depth: number][] {
    const p = this.clouds.get(a), { of, only } = part(b);
    if (!p) return [];
    // only points within the extent of the other surface can lie under it
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const key of only) { const q = this.clouds.get(key)?.box; if (!q) continue; x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); z0 = Math.min(z0, q[2]); x1 = Math.max(x1, q[3]); y1 = Math.max(y1, q[4]); z1 = Math.max(z1, q[5]); }
    const { out: P, box } = p, R = 0.12, inside: number[] = [];
    if (box[0] > x1 || box[3] < x0 || box[1] > y1 || box[4] < y0 || box[2] > z1 || box[5] < z0) return [];
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity, c0 = Infinity, c1 = -Infinity;
    for (let i = 0; i < P.length; i += 3) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      if (x < x0 || x > x1 || y < y0 || y > y1 || z < z0 || z > z1) continue;
      inside.push(i);
      a0 = Math.min(a0, x); a1 = Math.max(a1, x); b0 = Math.min(b0, y); b1 = Math.max(b1, y); c0 = Math.min(c0, z); c1 = Math.max(c1, z);
    }
    if (!inside.length) return [];
    const near: number[] = [], from: [cloud: Cloud, at: number, counts: boolean][] = [];
    for (const key of of) {
      const c = this.clouds.get(key);
      if (!c) continue;
      const { out: Q, box: q } = c, counts = only.includes(key);
      if (q[0] > a1 + R || q[3] < a0 - R || q[1] > b1 + R || q[4] < b0 - R || q[2] > c1 + R || q[5] < c0 - R) continue;
      for (let i = 0; i < Q.length; i += 3) if (Q[i] > a0 - R && Q[i] < a1 + R && Q[i + 1] > b0 - R && Q[i + 1] < b1 + R && Q[i + 2] > c0 - R && Q[i + 2] < c1 + R) { near.push(Q[i], Q[i + 1], Q[i + 2]); from.push([c, i, counts]); }
    }
    const found: [number, number, number, number][] = [], N = Float32Array.from(near);
    for (const i of inside) {
      const x = P[i], y = P[i + 1], z = P[i + 2];
      let best = R * R, hit = -1;
      for (let j = 0; j < N.length; j += 3) { const dx = N[j] - x, dy = N[j + 1] - y, dz = N[j + 2] - z, d = dx * dx + dy * dy + dz * dz; if (d < best) { best = d; hit = j; } }
      if (hit < 0 || !from[hit / 3][2]) continue;
      const [{ dir }, j] = from[hit / 3], d = (N[hit] - x) * dir[j] + (N[hit + 1] - y) * dir[j + 1] + (N[hit + 2] - z) * dir[j + 2];
      if (d > 0.004 && d > 0.6 * Math.sqrt(best) && this.covered(x, y, z, of) > 0.45) found.push([x, y, z, d]);
    }
    return found;
  }

  /** Lowest point of a shoe, measured in the space the skeleton stands in (0 = floor). */
  sole(s: Side): number { let y = Infinity; const { out } = this.soles[s]; for (let i = 1; i < out.length; i += 3) y = Math.min(y, out[i]); return y; }
  /** Lowest point of the whole body. */
  lowest(): number { let y = Infinity; for (const c of this.clouds.values()) for (let i = 0; i < c.n; i++) if (!c.loose[i]) y = Math.min(y, c.out[i * 3 + 1]); return y; }
}
