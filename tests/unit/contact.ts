import { Quaternion, Vector3 } from 'three';
import { type Digit, DIGITS, type HandRest } from '@/game/animation/fingers';
import type { Figure } from './figure';
import type { Side } from './flesh';

/**
 * The skin of a figure corner by corner, for hands that touch something: flesh.ts judges whether bodies sink into each other by centimetres, this one
 * whether a finger lies on a sleeve, by tenths of a millimetre.
 */
export type Part = 'trunk' | `arm_${Side}` | `hand_${Side}`;
const PART: [RegExp, (s: string) => Part][] = [
  [/^(pelvis|spine_0\d|neck_01|clavicle|shoulder_h|thigh|thigh_t|hip_h)(_[lr])?$/, () => 'trunk'],
  [/^(upperarm|upperarm_t|elbow_h|lowerarm|lowerarm_t)_[lr]$/, (s) => `arm_${s as Side}`],
  // the skin inside of the sleeve, `fore_h`, is nowhere to be seen
  [/^(hand|palm_h|wrist_h|watch|index|middle|ring|pinky|thumb)_/, (s) => `hand_${s as Side}`],
];

/** Skin of one part, carried along by the skeleton exactly like on the graphics card. */
export class Shell {
  readonly n: number;
  readonly out: Float32Array;
  readonly dir: Float32Array;
  /** name of the bone that has most to say about a corner; the corner and its normal as the file has them, in whatever posture the figure was modelled; and where they are in the unposed skeleton */
  readonly bone: string[];
  readonly src: Float32Array;
  readonly base: Float32Array;
  readonly index: Uint16Array;
  readonly weight: Float32Array;
  /** corners of the faces, and those faces sorted into a grid: number of the first one in every cell, then from one to the next */
  readonly faces: Int32Array;
  /** of every face: which of its sides (1: first to second corner, 2: second to third, 4: third to first) and corners (8, 16, 32) lie at the edge of the cloth */
  private edge: Uint8Array;
  /** and which of its sides are a hem that somebody can reach under */
  private hem: Uint8Array;
  private head = new Int32Array(0);
  private links: number[] = [];
  private low = [0, 0, 0];
  private size = [0, 0, 0];
  private seen: Int32Array;
  private turn = 0;
  /** the skin in pieces of two centimetres: middle, area times direction; and the faces of each */
  private rough = new Float64Array(0);
  private lists: number[][] = [];
  /** `layers`: cloth over cloth, like the cuff of the shirt inside of the sleeve; `cut`: corners where the skin goes on in another part */
  constructor(list: Corner[], faces: number[], readonly layers = false, cut: ReadonlySet<number> = new Set()) {
    const n = list.length;
    this.n = n; this.out = new Float32Array(n * 3); this.dir = new Float32Array(n * 3); this.src = new Float32Array(n * 6); this.base = new Float32Array(n * 6); this.index = new Uint16Array(n * 4); this.weight = new Float32Array(n * 4); this.bone = list.map((v) => v.name); this.faces = Int32Array.from(faces); this.seen = new Int32Array(faces.length / 3);
    for (const [i, v] of list.entries()) { this.src.set(v.raw, i * 6); this.base.set([v.p.x, v.p.y, v.p.z, v.n.x, v.n.y, v.n.z], i * 6); this.index.set(v.b, i * 4); this.weight.set(v.w, i * 4); }
    [this.edge, this.hem] = edgesOf(list, faces, cut);
  }
  /** Moves the corners `only`, or all of them. */
  skin(m: Float32Array, only?: ArrayLike<number>): void {
    const { src, index, weight, out, dir } = this, count = only ? only.length : this.n;
    for (let j = 0; j < count; j++) {
      const i = only ? only[j] : j, s = i * 6, x = src[s], y = src[s + 1], z = src[s + 2], a = src[s + 3], b = src[s + 4], c = src[s + 5];
      let px = 0, py = 0, pz = 0, nx = 0, ny = 0, nz = 0;
      for (let k = i * 4; k < i * 4 + 4; k++) {
        const w = weight[k];
        if (w === 0) continue;
        const o = index[k] * 16;
        px += w * (m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12]); py += w * (m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13]); pz += w * (m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]);
        nx += w * (m[o] * a + m[o + 4] * b + m[o + 8] * c); ny += w * (m[o + 1] * a + m[o + 5] * b + m[o + 9] * c); nz += w * (m[o + 2] * a + m[o + 6] * b + m[o + 10] * c);
      }
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1, o = i * 3;
      out[o] = px; out[o + 1] = py; out[o + 2] = pz; dir[o] = nx / l; dir[o + 1] = ny / l; dir[o + 2] = nz / l;
    }
  }
  /** Sorts the faces into a grid, so that `distance` finds them. Call after `skin`. */
  sort(): void {
    const { out, faces, low, size } = this, high = [-Infinity, -Infinity, -Infinity];
    low.fill(Infinity);
    for (let i = 0; i < out.length; i++) { const k = i % 3; if (out[i] < low[k]) low[k] = out[i]; if (out[i] > high[k]) high[k] = out[i]; }
    for (let k = 0; k < 3; k++) size[k] = Math.floor((high[k] - low[k]) / CELL) + 1;
    const cells = size[0] * size[1] * size[2], a = [0, 0, 0], b = [0, 0, 0];
    if (this.head.length < cells) this.head = new Int32Array(cells);
    this.head.fill(-1); this.links = [];
    for (let t = 0; t < faces.length; t += 3) {
      for (let k = 0; k < 3; k++) { const x = out[faces[t] * 3 + k], y = out[faces[t + 1] * 3 + k], z = out[faces[t + 2] * 3 + k]; a[k] = Math.floor((Math.min(x, y, z) - low[k]) / CELL); b[k] = Math.floor((Math.max(x, y, z) - low[k]) / CELL); }
      for (let k = a[2]; k <= b[2]; k++) for (let j = a[1]; j <= b[1]; j++) for (let i = a[0]; i <= b[0]; i++) { const c = i + size[0] * (j + size[1] * k); this.links.push(t, this.head[c]); this.head[c] = this.links.length - 2; }
    }
    const seen = new Map<number, { p: number[]; list: number[] }>(), wide = 0.02;
    for (let t = 0; t < faces.length; t += 3) {
      const A = faces[t] * 3, B = faces[t + 1] * 3, C = faces[t + 2] * 3, ux = out[B] - out[A], uy = out[B + 1] - out[A + 1], uz = out[B + 2] - out[A + 2], vx = out[C] - out[A], vy = out[C + 1] - out[A + 1], vz = out[C + 2] - out[A + 2], nx = (uy * vz - uz * vy) / 2, ny = (uz * vx - ux * vz) / 2, nz = (ux * vy - uy * vx) / 2, l = Math.sqrt(nx * nx + ny * ny + nz * nz), x = (out[A] + out[B] + out[C]) / 3, y = (out[A + 1] + out[B + 1] + out[C + 1]) / 3, z = (out[A + 2] + out[B + 2] + out[C + 2]) / 3;
      const r = Math.floor((x - low[0]) / wide) + 200 * (Math.floor((y - low[1]) / wide) + 200 * Math.floor((z - low[2]) / wide));
      let q = seen.get(r); if (!q) { q = { p: [0, 0, 0, 0, 0, 0, 0], list: [] }; seen.set(r, q); }
      const { p } = q; q.list.push(t); p[0] += x * l; p[1] += y * l; p[2] += z * l; p[3] += nx; p[4] += ny; p[5] += nz; p[6] += l;
    }
    const all = [...seen.values()].filter(({ p }) => p[6] > 0);
    this.rough = Float64Array.from(all.flatMap(({ p }) => [p[0] / p[6], p[1] / p[6], p[2] / p[6], p[3], p[4], p[5]])); this.lists = all.map((q) => q.list);
  }
  /** Whether the skin closes around a place: how much of the view all around it takes up, piece by piece from afar and face by face from near by (Barill and others 2018). Clothes are open at neck, hem and sleeves. */
  private around(x: number, y: number, z: number): { far: number; inside: boolean } {
    const { rough: q, lists, faces, out } = this;
    let sum = 0, best = Infinity;
    for (let i = 0; i < q.length; i += 6) {
      const a = q[i] - x, b = q[i + 1] - y, c = q[i + 2] - z, d = a * a + b * b + c * c; if (d < best) best = d;
      if (d > 0.0016) { sum += (a * q[i + 3] + b * q[i + 4] + c * q[i + 5]) / (d * Math.sqrt(d)); continue; }
      // Van Oosterom and Strackee 1983
      for (const t of lists[i / 6]) {
        const A = faces[t] * 3, B = faces[t + 1] * 3, C = faces[t + 2] * 3, ax = out[A] - x, ay = out[A + 1] - y, az = out[A + 2] - z, bx = out[B] - x, by = out[B + 1] - y, bz = out[B + 2] - z, cx = out[C] - x, cy = out[C + 1] - y, cz = out[C + 2] - z, la = Math.sqrt(ax * ax + ay * ay + az * az), lb = Math.sqrt(bx * bx + by * by + bz * bz), lc = Math.sqrt(cx * cx + cy * cy + cz * cz);
        sum += 2 * Math.atan2(ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx), la * lb * lc + (ax * bx + ay * by + az * bz) * lc + (bx * cx + by * cy + bz * cz) * la + (cx * ax + cy * ay + cz * az) * lb);
      }
    }
    return { far: Math.sqrt(best), inside: sum > 0.5 * 4 * Math.PI };
  }
  /** Metres from a place to this skin, below 0 inside of it; from one and a half centimetres on only roughly. `near` is left with the place on the skin. */
  readonly near = [0, 0, 0];
  distance(x: number, y: number, z: number): number {
    const { out, low, size, head, links, faces, seen, near } = this, a = Math.floor((x - low[0]) / CELL), b = Math.floor((y - low[1]) / CELL), c = Math.floor((z - low[2]) / CELL), turn = ++this.turn;
    let best = Infinity, sure = 1, open = false, behind = Infinity, hems = 0;
    for (let r = 0; r <= RINGS; r++) {
      for (let k = Math.max(0, c - r); k <= Math.min(size[2] - 1, c + r); k++) for (let j = Math.max(0, b - r); j <= Math.min(size[1] - 1, b + r); j++) for (let i = Math.max(0, a - r); i <= Math.min(size[0] - 1, a + r); i++) {
        if (r > 0 && Math.abs(i - a) < r && Math.abs(j - b) < r && Math.abs(k - c) < r) continue;
        for (let l = head[i + size[0] * (j + size[1] * k)]; l >= 0; l = links[l + 1]) {
          const t = links[l];
          if (seen[t / 3] === turn) continue;
          seen[t / 3] = turn;
          const A = faces[t] * 3, B = faces[t + 1] * 3, C = faces[t + 2] * 3, q = this.hem[t / 3];
          if (q) { if (q & 1) { HEMS[hems++] = A; HEMS[hems++] = B; } if (q & 2) { HEMS[hems++] = B; HEMS[hems++] = C; } if (q & 4) { HEMS[hems++] = C; HEMS[hems++] = A; } }
          onFace(x, y, z, out, A, B, C);
          const dx = x - spot[0], dy = y - spot[1], dz = z - spot[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d > best + SAME && (!this.layers || d > behind)) continue;
          // in front of it or behind it: that depends on the order of its corners, their normals are round where the cloth has an edge
          const ux = out[B] - out[A], uy = out[B + 1] - out[A + 1], uz = out[B + 2] - out[A + 2], vx = out[C] - out[A], vy = out[C + 1] - out[A + 1], vz = out[C + 2] - out[A + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l2 = Math.sqrt(nx * nx + ny * ny + nz * nz), front = (dx * nx + dy * ny + dz * nz) / (l2 * d + 1e-12);
          if (front < -0.3 && d < behind) { behind = d; NORMAL[0] = nx / l2; NORMAL[1] = ny / l2; NORMAL[2] = nz / l2; }
          if (d > best + SAME) continue;
          // where faces meet, the one that is looked at most squarely knows
          if (d < best - SAME || Math.abs(front) > Math.abs(sure)) sure = front;
          if (d < best - SAME) open = false;
          const e = this.edge[t / 3], u = spot[3], v = spot[4], w = spot[5];
          open ||= e > 0 && ((e & 1 && w < 1e-4) || (e & 2 && u < 1e-4) || (e & 4 && v < 1e-4) || (e & 8 && u > 0.9999) || (e & 16 && v > 0.9999) || (e & 32 && w > 0.9999)) as boolean;
          if (d < best) { best = d; near[0] = spot[0]; near[1] = spot[1]; near[2] = spot[2]; }
        }
      }
      if (best <= r * CELL) {
        // beside the edge of a piece of cloth front and back mean nothing, and what lies on the cuff may be inside of the sleeve
        const sleeve = this.layers && behind < CELL, doubt = best > 0.002 && (open || Math.abs(sure) < 0.3 || (sleeve && sure > 0));
        if (!(doubt ? this.around(x, y, z).inside : sure < 0)) return best;
        // whoever is under a hem comes out from under it the shorter way
        let depth = doubt && sleeve ? behind : best;
        if (behind < Infinity) for (let i = 0; i < hems; i += 2) depth = Math.min(depth, beside(x, y, z, behind, out, HEMS[i], HEMS[i + 1]));
        return -depth;
      }
    }
    const { far, inside } = this.around(x, y, z);
    return inside ? -far : far;
  }
}
/**
 * Where cloth ends: sides that belong to one face only. Corners in one place count as one, the file has them twice along seams. The second list has only
 * hems: not where the body goes on in another part, and no small holes that remain where a fold looks inwards.
 */
function edgesOf(list: Corner[], faces: number[], cut: ReadonlySet<number>): [Uint8Array, Uint8Array] {
  const at = new Map<string, number>(), one = list.map((c, i) => { const k = c.p.toArray().map((x) => Math.round(x * 2e4)).join(); return at.get(k) ?? (at.set(k, i), i); }), n = list.length, sides = new Map<number, number>(), out = new Uint8Array(faces.length / 3), hem = new Uint8Array(faces.length / 3), rim = new Set<number>(), seams = new Set([...cut].map((i) => one[i]));
  const side = (t: number, k: number) => { const a = one[faces[t + k]], b = one[faces[t + ((k + 1) % 3)]]; return a < b ? a * n + b : b * n + a; }, up = new Map<number, number>(), top = (i: number): number => { let j = i; while (up.has(j)) j = up.get(j)!; return j; }, long = new Map<number, number>();
  for (let t = 0; t < faces.length; t += 3) for (const k of [0, 1, 2]) sides.set(side(t, k), (sides.get(side(t, k)) ?? 0) + 1);
  const ends: [t: number, k: number, a: number, b: number][] = [];
  for (let t = 0; t < faces.length; t += 3) for (const k of [0, 1, 2]) if (sides.get(side(t, k)) === 1) {
    const a = one[faces[t + k]], b = one[faces[t + ((k + 1) % 3)]]; out[t / 3] |= 1 << k; rim.add(a).add(b);
    if (!seams.has(a) || !seams.has(b)) { ends.push([t, k, a, b]); if (top(a) !== top(b)) up.set(top(a), top(b)); }
  }
  for (let t = 0; t < faces.length; t += 3) for (const k of [0, 1, 2]) if (rim.has(one[faces[t + k]])) out[t / 3] |= 8 << k;
  for (const [, , a, b] of ends) long.set(top(a), (long.get(top(a)) ?? 0) + list[a].p.distanceTo(list[b].p));
  for (const [t, k, a] of ends) if (long.get(top(a))! > 0.15) hem[t / 3] |= 1 << k;
  return [out, hem];
}
/** corners of the hems near a place, and the direction in which the cloth looks that is over it */
const HEMS: number[] = [], NORMAL = [0, 0, 0];
/** How far a place that is `deep` below the cloth is from a piece of its hem, seen along `NORMAL`; a hem of something else does not count. */
function beside(x: number, y: number, z: number, deep: number, p: Float32Array, A: number, B: number): number {
  const [n, m, o] = NORMAL; let ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2], wx = x - p[A], wy = y - p[A + 1], wz = z - p[A + 2];
  const du = ux * n + uy * m + uz * o, dw = wx * n + wy * m + wz * o; ux -= du * n; uy -= du * m; uz -= du * o; wx -= dw * n; wy -= dw * m; wz -= dw * o;
  const t = Math.min(1, Math.max(0, (wx * ux + wy * uy + wz * uz) / (ux * ux + uy * uy + uz * uz + 1e-12)));
  const d = Math.hypot(wx - ux * t, wy - uy * t, wz - uz * t);
  return Math.abs(t * du - dw - deep) < 0.002 + d * 0.4 ? d : Infinity;
}
interface Corner { raw: number[]; p: Vector3; n: Vector3; b: number[]; w: number[]; name: string }
/** width of the cells of the grid in metres, and how many of them around a place are searched */
const CELL = 0.016, RINGS = 1;
/** faces that are equally near, in metres */
const SAME = 2e-5;
/** the nearest place on a face: x, y, z, and the shares of its three corners */
const spot = [0, 0, 0, 0, 0, 0];
function onFace(x: number, y: number, z: number, p: Float32Array, A: number, B: number, C: number): void {
  const ax = p[A], ay = p[A + 1], az = p[A + 2], ux = p[B] - ax, uy = p[B + 1] - ay, uz = p[B + 2] - az, vx = p[C] - ax, vy = p[C + 1] - ay, vz = p[C + 2] - az, wx = x - ax, wy = y - ay, wz = z - az;
  const d1 = ux * wx + uy * wy + uz * wz, d2 = vx * wx + vy * wy + vz * wz, uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, d3 = d1 - uu, d4 = d2 - uv, d5 = d1 - uv, d6 = d2 - vv;
  let s: number, t: number;
  if (d1 <= 0 && d2 <= 0) { s = 0; t = 0; }
  else if (d3 >= 0 && d4 <= d3) { s = 1; t = 0; }
  else if (d1 * d4 - d3 * d2 <= 0 && d1 >= 0 && d3 <= 0) { s = d1 / (d1 - d3); t = 0; }
  else if (d6 >= 0 && d5 <= d6) { s = 0; t = 1; }
  else if (d5 * d2 - d1 * d6 <= 0 && d2 >= 0 && d6 <= 0) { s = 0; t = d2 / (d2 - d6); }
  else if (d3 * d6 - d5 * d4 <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { t = (d4 - d3) / (d4 - d3 + d5 - d6); s = 1 - t; }
  else { const va = d3 * d6 - d5 * d4, vb = d5 * d2 - d1 * d6, vc = d1 * d4 - d3 * d2, k = 1 / (va + vb + vc); s = vb * k; t = vc * k; }
  spot[0] = ax + ux * s + vx * t; spot[1] = ay + uy * s + vy * t; spot[2] = az + uz * s + vz * t; spot[3] = 1 - s - t; spot[4] = s; spot[5] = t;
}

/**
 * Of a sleeve only what can be touched. The cuff of the shirt goes on inside of the jacket, and two sleeves in one another would close around whatever lies
 * in front of them, the hand first of all.
 */
function outermost(list: Corner[], faces: number[], rest: ReadonlyMap<string, Vector3>, s: Side): number[] {
  const E = rest.get(`lowerarm_${s}`)!, ends = [[rest.get(`upperarm_${s}`)!, E], [E, rest.get(`hand_${s}`)!]] as const, n = faces.length / 3, mid = new Float32Array(n * 3), far = new Float32Array(n * 3), bins = new Map<number, number[]>(), pos = new Float32Array(list.flatMap((c) => c.p.toArray())), kind = new Uint8Array(n), v = new Vector3(), w = new Vector3();
  const axes = ends.map(([a, b]) => { const d = b.clone().sub(a).normalize(), x = new Vector3(0, 0, 1).addScaledVector(d, -d.z).normalize(); return { a, d, x, y: d.clone().cross(x) }; });
  /** along the arm in centimetres, around it in twelfths */
  const cell = (k: number, p: Vector3) => { const { a, d, x, y } = axes[k]; w.copy(p).sub(a); return [Math.floor(w.dot(d) * 100), Math.floor((Math.atan2(w.dot(y), w.dot(x)) / Math.PI + 1) * 6)]; };
  for (let t = 0; t < n; t++) {
    const c = [0, 1, 2].map((k) => list[faces[t * 3 + k]]); kind[t] = c.filter((q) => /^(low|elbow)/.test(q.name)).length > 1 ? 1 : 0;
    v.copy(c[0].p).add(c[1].p).add(c[2].p).divideScalar(3).toArray(mid, t * 3);
    const { a, d } = axes[kind[t]]; v.sub(a); v.addScaledVector(d, -v.dot(d)).normalize().toArray(far, t * 3);
    for (const k of [0, 1]) for (const b of new Set(c.map((q) => { const [i, j] = cell(k, q.p); return k + 2 * (i + 50 + 200 * ((j + 12) % 12)); }))) (bins.get(b) ?? bins.set(b, []).get(b)!).push(t);
  }
  return Array.from({ length: n }, (_, t) => t).filter((t) => {
    const k = kind[t], [i, j] = cell(k, v.fromArray(mid, t * 3)), X = mid[t * 3], Y = mid[t * 3 + 1], Z = mid[t * 3 + 2], dx = far[t * 3], dy = far[t * 3 + 1], dz = far[t * 3 + 2];
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of bins.get(k + 2 * (i + a + 50 + 200 * ((j + b + 24) % 12))) ?? []) {
      if (o === t) continue;
      // Möller and Trumbore: does the way outwards go through that face
      const A = faces[o * 3] * 3, B = faces[o * 3 + 1] * 3, C = faces[o * 3 + 2] * 3, ux = pos[B] - pos[A], uy = pos[B + 1] - pos[A + 1], uz = pos[B + 2] - pos[A + 2], vx = pos[C] - pos[A], vy = pos[C + 1] - pos[A + 1], vz = pos[C + 2] - pos[A + 2], hx = dy * vz - dz * vy, hy = dz * vx - dx * vz, hz = dx * vy - dy * vx, det = ux * hx + uy * hy + uz * hz;
      if (Math.abs(det) < 1e-12) continue;
      const sx = X - pos[A], sy = Y - pos[A + 1], sz = Z - pos[A + 2], e = (sx * hx + sy * hy + sz * hz) / det, qx = sy * uz - sz * uy, qy = sz * ux - sx * uz, qz = sx * uy - sy * ux, f = (dx * qx + dy * qy + dz * qz) / det, way = (vx * qx + vy * qy + vz * qz) / det;
      if (e >= 0 && f >= 0 && e + f <= 1 && way > 0.0012 && way < 0.05) return false;
    }
    return true;
  }).flatMap((t) => [faces[t * 3], faces[t * 3 + 1], faces[t * 3 + 2]]);
}
/** Places of a hand that touch: fleshy side of the finger bones from the palm to the tip, tip, heads of the metacarpals, heel and back of the hand. */
export type Pad = `${Digit}_${1 | 2 | 3 | 'tip'}` | 'heads' | 'heel' | 'back' | 'edge';

/** All parts of the skin of one figure. */
export class Skin {
  readonly parts = {} as Record<Part, Shell>;
  readonly pads: Record<Side, Partial<Record<Pad, number[]>>> = { l: {}, r: {} };
  /** corners of a hand by what they belong to: a finger, or the palm */
  readonly pieces: Record<Side, Record<Digit | 'palm', number[]>>;
  private figure: Figure;
  private skeletons;
  readonly matrices: Float32Array;

  /** Give it the figure as it was loaded, before anything has moved it. */
  constructor(f: Figure) {
    this.figure = f; f.root.updateMatrixWorld(true);
    // a watch belongs to the hand that wears it: nobody reaches into it
    const meshes = f.watch ? [...f.meshes, f.watch] : f.meshes;
    this.skeletons = [...new Set(meshes.map((m) => m.skeleton))];
    this.matrices = new Float32Array(this.skeletons.reduce((n, s) => n + s.bones.length * 16, 0));
    this.read();
    const lists = new Map<Part, Corner[]>(), faces = new Map<Part, number[]>(), cut = new Map<Part, Set<number>>(), { rest } = f.rig.joints, spine = rest.get('spine_02')!;
    for (const m of meshes) {
      if (m.name !== 'm_body' && m.name !== 'body' && m.name !== 'm_hands' && m !== f.watch) continue;
      const { position, normal, skinIndex, skinWeight } = m.geometry.attributes, { bones } = m.skeleton, first = this.skeletons.slice(0, this.skeletons.indexOf(m.skeleton)).reduce((n, s) => n + s.bones.length, 0);
      const place = new Map<number, [Part, number]>();
      for (let i = 0; i < position.count; i++) {
        const b = [0, 1, 2, 3].map((j) => skinIndex.getComponent(i, j)), w = [0, 1, 2, 3].map((j) => skinWeight.getComponent(i, j)), all = w[0] + w[1] + w[2] + w[3], name = m === f.watch ? 'watch_l' : bones[b[w.indexOf(Math.max(...w))]].name, s = name.slice(-1), part = PART.find(([r]) => r.test(name))?.[1](s);
        if (!part) continue;
        const r = new Vector3().fromBufferAttribute(position, i), q = new Vector3().fromBufferAttribute(normal, i).normalize(), raw = [...r.toArray(), ...q.toArray()], p = new Vector3(), n = new Vector3(), M = this.matrices;
        for (let j = 0; j < 4; j++) { const o = (b[j] + first) * 16, k = w[j] / all; if (k) { p.x += k * (M[o] * r.x + M[o + 4] * r.y + M[o + 8] * r.z + M[o + 12]); p.y += k * (M[o + 1] * r.x + M[o + 5] * r.y + M[o + 9] * r.z + M[o + 13]); p.z += k * (M[o + 2] * r.x + M[o + 6] * r.y + M[o + 10] * r.z + M[o + 14]); n.x += k * (M[o] * q.x + M[o + 4] * q.y + M[o + 8] * q.z); n.y += k * (M[o + 1] * q.x + M[o + 5] * q.y + M[o + 9] * q.z); n.z += k * (M[o + 2] * q.x + M[o + 6] * q.y + M[o + 10] * q.z); } }
        n.normalize();
        // linings look inwards and would turn inside out what lies in front of them
        if (part === 'trunk' && n.x * (p.x - spine.x) + n.z * (p.z - spine.z) < 0 && Math.abs(n.y) < 0.8) continue;
        if (part.startsWith('arm')) { const [a, c] = /^(low|elbow)/.test(name) ? [rest.get(`lowerarm_${s}`)!, rest.get(`hand_${s}`)!] : [rest.get(`upperarm_${s}`)!, rest.get(`lowerarm_${s}`)!], d = c.clone().sub(a).normalize(), o = p.clone().sub(a); if (o.addScaledVector(d, -o.dot(d)).dot(n) < 0) continue; }
        if (!lists.has(part)) { lists.set(part, []); faces.set(part, []); }
        const l = lists.get(part)!;
        place.set(i, [part, l.length]);
        l.push({ raw, p, n, b: b.map((x) => x + first), w: w.map((x) => x / all), name });
      }
      const index = m.geometry.index!, { start } = m.geometry.drawRange, end = Math.min(index.count, start + m.geometry.drawRange.count);
      for (let i = start; i < end; i += 3) {
        const [a, b, c] = [0, 1, 2].map((j) => place.get(index.getX(i + j)));
        if (a && b && c && a[0] === b[0] && a[0] === c[0]) faces.get(a[0])!.push(a[1], b[1], c[1]);
        else if (new Set([a, b, c].flatMap((q) => (q ? [q[0]] : []))).size > 1) for (const q of [a, b, c]) if (q) (cut.get(q[0]) ?? cut.set(q[0], new Set()).get(q[0])!).add(q[1]);
      }
    }
    for (const [k, l] of lists) this.parts[k] = k.startsWith('arm') ? new Shell(l, outermost(l, faces.get(k)!, rest, k.slice(-1) as Side), true, cut.get(k)) : new Shell(l, faces.get(k)!, false, cut.get(k));
    this.pieces = { l: this.split('l'), r: this.split('r') };
  }

  private split(s: Side): Record<Digit | 'palm', number[]> {
    const { parts, pads, figure: { rig } } = this, shell = parts[`hand_${s}`], hand = rig.joints.rest.get(`hand_${s}`)!, rest: HandRest = rig.arms.fingers.rest(s), out = { palm: [] as number[], index: [], middle: [], ring: [], pinky: [], thumb: [] } as Record<Digit | 'palm', number[]>, p = new Vector3(), n = new Vector3(), own = pads[s], put = (k: Pad, i: number) => { (own[k] ??= []).push(i); };
    const mirror = (v: Vector3) => { if (s === 'r') v.x = -v.x; return v; }, frame = new Quaternion().fromArray(rest.frame as number[]), axis = (v: Vector3, d?: Digit, k = 0) => (d ? v.applyQuaternion(new Quaternion().fromArray(rest.turn[d][k] as number[])) : v).applyQuaternion(frame), X = () => new Vector3(1, 0, 0), Y = () => new Vector3(0, 1, 0), Z = () => new Vector3(0, 0, 1);
    const bone = Object.fromEntries(DIGITS.map((d) => [d, [0, 1, 2].map((k) => ({ at: mirror(rig.joints.rest.get(`${d}_0${k + 1}_${s}`)!.clone().sub(hand)), x: axis(X(), d, k), y: axis(Y(), d, k) }))])), along = axis(X()), back = axis(Y()), side = axis(Z());
    for (let i = 0; i < shell.n; i++) {
      mirror(p.fromArray(shell.base, i * 6).sub(hand)); mirror(n.fromArray(shell.base, i * 6 + 3));
      const name = shell.bone[i], d = DIGITS.find((x) => name.startsWith(x));
      (d && !(name.startsWith(`${d}_h1`)) ? out[d] : out.palm).push(i);
      if (d) {
        const k = Number(/_0(\d)_/.exec(name)?.[1] ?? 0);
        if (!k || (k === 1 && d === 'thumb')) continue;
        const b = bone[d][k - 1], down = -n.dot(b.y);
        if (down > 0.75) put(`${d}_${k as 1 | 2 | 3}`, i);
        if (k === 3 && p.clone().sub(b.at).dot(b.x) > rest.tip[d] * 0.66 && down * 0.8 + n.dot(b.x) * 0.6 > 0.8) put(`${d}_tip`, i);
        continue;
      }
      if (/^(wrist|watch)/.test(name)) continue;
      const x = p.dot(along) / rest.size, z = p.dot(side) / rest.size, up = n.dot(back);
      if (up < -0.75) { if (x > 62 && x < 95) put('heads', i); else if (x > 8 && x < 44) put('heel', i); } else if (up > 0.75 && x > 18 && x < 92) put('back', i);
      if (n.dot(side) < -0.8 && x > 15 && x < 85 && z < 0) put('edge', i);
    }
    return out;
  }

  /** Takes over the present pose of the skeleton; call after the world matrices were updated. */
  read(): void {
    const { matrices: m } = this;
    let at = 0;
    for (const s of this.skeletons) { s.update(); const n = s.bones.length * 16; m.set((s.boneMatrices as Float32Array).subarray(0, n), at); at += n; }
  }
  /** Moves a part, or some corners of it. `sort`: others are going to ask for their distance to it. */
  move(part: Part, sort = false, only?: ArrayLike<number>): Shell { const p = this.parts[part]; p.skin(this.matrices, only); if (sort) p.sort(); return p; }
}

/** Distances to a part of the skin that keeps still, remembered in a grid of four millimetres, and a coarse one where nothing is near: for whoever asks hundreds of thousands of times. */
export class Field {
  private shell: Shell;
  private low: number[];
  private fine: Grid;
  private wide: Grid;
  /** cells of the fine one through which a rim goes, in steps of one millimetre */
  private rim = new Map<number, Float32Array>();
  constructor(shell: Shell) {
    const low = [9, 9, 9], high = [-9, -9, -9];
    for (let i = 0; i < shell.out.length; i++) { const k = i % 3, v = shell.out[i]; if (v < low[k]) low[k] = v; if (v > high[k]) high[k] = v; }
    this.shell = shell; this.low = low.map((x) => x - 0.12); this.fine = grid(this.low, high, STEP); this.wide = grid(this.low, high, STEP * 4);
  }
  private at({ known, step }: Grid, n: number, i: number, j: number, k: number): number {
    let d = known[n];
    if (d !== d) known[n] = d = this.shell.distance(this.low[0] + i * step, this.low[1] + j * step, this.low[2] + k * step);
    return d;
  }
  private look(g: Grid, x: number, y: number, z: number): number {
    const { low } = this, { size, step } = g, a = (x - low[0]) / step, b = (y - low[1]) / step, c = (z - low[2]) / step, i = Math.floor(a), j = Math.floor(b), k = Math.floor(c);
    if (i < 0 || j < 0 || k < 0 || i > size[0] - 2 || j > size[1] - 2 || k > size[2] - 2) return 0.15;
    const u = a - i, v = b - j, w = c - k, sx = size[0], sy = sx * size[1], n = i + sx * j + sy * k;
    const p00 = this.at(g, n, i, j, k), p10 = this.at(g, n + 1, i + 1, j, k), p01 = this.at(g, n + sx, i, j + 1, k), p11 = this.at(g, n + sx + 1, i + 1, j + 1, k), q00 = this.at(g, n + sy, i, j, k + 1), q10 = this.at(g, n + sy + 1, i + 1, j, k + 1), q01 = this.at(g, n + sy + sx, i, j + 1, k + 1), q11 = this.at(g, n + sy + sx + 1, i + 1, j + 1, k + 1);
    // no distance changes faster than one goes: here is the rim of a sleeve or of a jacket, where outside meets inside, and nothing lies in between
    const { abs, max } = Math;
    if (step === STEP && max(abs(p10 - p00), abs(p11 - p01), abs(q10 - q00), abs(q11 - q01), abs(p01 - p00), abs(p11 - p10), abs(q01 - q00), abs(q11 - q10), abs(q00 - p00), abs(q10 - p10), abs(q01 - p01), abs(q11 - p11)) > STEP * 1.15) {
      let r = this.rim.get(n); if (!r) { r = new Float32Array(125).fill(NaN); this.rim.set(n, r); }
      const e = Math.round(u * 4), f = Math.round(v * 4), h = Math.round(w * 4), m = e + 5 * (f + 5 * h);
      return r[m] === r[m] ? r[m] : (r[m] = this.shell.distance(low[0] + (i + e / 4) * step, low[1] + (j + f / 4) * step, low[2] + (k + h / 4) * step));
    }
    const p0 = p00 + (p10 - p00) * u, p1 = p01 + (p11 - p01) * u, q0 = q00 + (q10 - q00) * u, q1 = q01 + (q11 - q01) * u, p = p0 + (p1 - p0) * v, q = q0 + (q1 - q0) * v;
    return p + (q - p) * w;
  }
  distance(x: number, y: number, z: number): number { const d = this.look(this.wide, x, y, z); return d > 0.026 || d < -0.03 ? d : this.look(this.fine, x, y, z); }
}
interface Grid { step: number; size: number[]; known: Float32Array }
const STEP = 0.004;
const grid = (low: number[], high: number[], step: number): Grid => { const size = high.map((h, k) => Math.ceil((h + 0.12 - low[k]) / step) + 2); return { step, size, known: new Float32Array(size[0] * size[1] * size[2]).fill(NaN) }; };
