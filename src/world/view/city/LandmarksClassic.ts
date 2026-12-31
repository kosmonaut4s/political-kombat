import { Matrix4 } from 'three';
import type { Rng } from '@/utils/random';
import type { Ring, Shape } from './LandmarksShape';

// The parts that a classical building is put together from. What has a front looks to +z.
const m = new Matrix4(), t = new Matrix4();
type Row = readonly [number, number];
/** A place on the ground that a wall goes through, and the way out of it there. */
export interface Post { x: number; z: number; nx: number; nz: number }

/** What was put since `from` now looks out at the angle `w` (0 is +z, a quarter turn is +x), `r` away from the middle. */
export function face(s: Shape, from: number, w: number, r = 0, x = 0, z = 0, y = 0) { s.move(from, m.makeTranslation(x, y, z).multiply(t.makeRotationY(w)).multiply(t.makeTranslation(0, 0, r))); }
/** What was turned round the way up now stands on a wall or a dome there, its axis leaning from upright to the outside. */
export function stud(s: Shape, from: number, w: number, r: number, y: number, lean: number) { s.move(from, m.makeTranslation(0, y, 0).multiply(t.makeRotationY(w)).multiply(t.makeTranslation(0, 0, r)).multiply(t.makeRotationX(lean))); }
/** Every edge of a profile is a sharp one. */
export const sharp = (rows: readonly Row[]): Row[] => rows.flatMap((r, i) => (i && i < rows.length - 1 ? [r, r] : [r]));

/** The way round a building, from its corners in any direction. Corners stay sharp, arcs become round. */
export function outline(corners: readonly Row[], open = false): Post[] {
  let turn = 0; const n = corners.length; corners.forEach(([x, z], i) => { const [a, b] = corners[(i + 1) % n]; turn += x * b - a * z; });
  const p = turn > 0 ? corners : [...corners].reverse(), out: Post[] = [];
  for (let i = 0; i < n + (open ? 0 : 1); i++) {
    const [x, z] = p[i % n], way = (k: number, l: number): Row => { const a = p[(k + n) % n], b = p[(l + n) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / d, -(b[0] - a[0]) / d]; };
    const a = open && !i ? way(i, i + 1) : way(i - 1, i), b = open && i === n - 1 ? a : way(i, i + 1), dot = a[0] * b[0] + a[1] * b[1], k = 1 / (1 + dot), at = { x, z, nx: (a[0] + b[0]) * k, nz: (a[1] + b[1]) * k };
    out.push(at); if (dot < 0.9 && (open ? i > 0 && i < n - 1 : i < n)) out.push(at);
  }
  return out;
}
/** Draws a profile (how far out, how high) along the way round a building: walls, cornices and roofs. */
export function sweep(s: Shape, way: readonly Post[], profile: readonly Row[]): Shape {
  const n = way.length - 1; let last = 0; const far = way.map((_, i) => { if (i) last += Math.hypot(way[i].x - way[i - 1].x, way[i].z - way[i - 1].z); return last; });
  const down = profile.map((_, j) => profile.slice(1, j + 1).reduce((l, [o, y], k) => l + Math.hypot(o - profile[k][0], y - profile[k][1]), profile[0][1]));
  return s.sheet(n, profile.length - 1, false, (i, j, o) => { const p = way[i], [out, y] = profile[j]; o.x = p.x + p.nx * out; o.z = p.z + p.nz * out; o.y = y; o.s = far[i]; o.t = down[j]; });
}
/** A flat or pointed lid over it. Its middle is a very small ring: a corner without a direction would be black. */
export function lid(s: Shape, way: readonly Post[], out: number, y: number, x: number, z: number, top = y): Shape {
  const n = way.length - 1; return s.sheet(n, 1, false, (i, j, o) => { const p = way[i]; const a = p.x + p.nx * out, b = p.z + p.nz * out; o.x = j ? x + (a - x) * 0.002 : a; o.z = j ? z + (b - z) * 0.002 : b; o.y = j ? top : y; o.s = o.x; o.t = o.z; });
}

/** Divides every straight or evenly curved piece of a wall into bays of about `step` metres. `put` draws one that looks to +z, `edge` what stands between two of them. */
export function bays(s: Shape, way: readonly Post[], step: number, put: (n: number, x: number, z: number) => void, edge: () => void) {
  let count = 0;
  for (let a = 0; a < way.length - 1;) {
    let b = a, long = 0; const at = [0]; while (b < way.length - 1 && !(b > a && Math.hypot(way[b + 1].x - way[b].x, way[b + 1].z - way[b].z) < 1e-6)) { long += Math.hypot(way[b + 1].x - way[b].x, way[b + 1].z - way[b].z); at.push(long); b++; }
    const n = Math.max(1, Math.round(long / step)), on = (d: number, f: (x: number, z: number) => void) => {
      let k = 0; while (k < at.length - 2 && at[k + 1] < d) k++;
      const p = way[a + k], q = way[a + k + 1], l = at[k + 1] - at[k], t = (d - at[k]) / l, x = p.x + (q.x - p.x) * t, z = p.z + (q.z - p.z) * t, from = s.count; f(x, z); face(s, from, Math.atan2((q.z - p.z) / l, -(q.x - p.x) / l), 0, x, z);
    };
    if (long > step * 0.6) for (let i = 0; i < n; i++) { on(((i + 0.5) * long) / n, (x, z) => put(count++, x, z)); if (i) on((i * long) / n, edge); }
    a = b + 1;
  }
}

/** A smooth Corinthian column with its square plate, base and a capital of two rows of leaves. `r` at the foot. */
export function corinthian(s: Shape, r: number, y0: number, y1: number, fine: boolean, x = 0, z = 0, seg = fine ? 16 : 7) {
  const c = y1 - 2.25 * r, rows = (l: readonly Row[]) => l.map(([a, b]): Row => [a * r, y0 + b * r]), h = (y1 - y0) / r;
  s.slab(1.36 * r, 1.36 * r, y0, y0 + 0.32 * r, x, z);
  s.lathe(rows(fine ? [[1.32, 0.32], [1.4, 0.42], [1.32, 0.53], [1.12, 0.58], [1.1, 0.68], [1.21, 0.76], [1.18, 0.86], [1.02, 0.93]] : [[1.38, 0.32], [1.3, 0.55], [1.02, 0.93]]), seg, x, z);
  s.lathe(rows([[1, 0.93], [0.985, h * 0.35], [0.94, h * 0.68], [0.86, h - 2.36], [0.93, h - 2.33], [0.93, h - 2.25]]), seg, x, z);
  if (!fine) { s.lathe([[0.86 * r, c], [1.06 * r, c + 0.9 * r], [1, c + 1.2 * r], [1.36 * r, c + 1.95 * r]].map(([a, b]): Row => [a, b]), seg, x, z).slab(1.24 * r, 1.24 * r, y1 - 0.3 * r, y1, x, z); return; }
  // the leaves bend outward at their tips, the second row stands in the gaps of the first
  const leaf = [0, 0.03, 0.1, 0.02, 0.12, 0.03, 0.04, 0];
  s.lathe([[0.86, 0], [0.98, 0.3], [1.12, 0.72], [0.96, 0.8], [1.2, 1.32], [1, 1.42], [1.14, 1.75], [1.36, 1.97]].map(([a, b]): Row => [a * r, c + b * r]), 18, x, z, (i, j) => leaf[j] * ((i + (j > 2 ? 0 : 1)) % 3 === 0 ? 0 : 1.3));
  for (const e of [-1, 1]) for (const f of [-1, 1]) s.body([[x + e * 0.6 * r, c + 1.25 * r, z + f * 0.6 * r, 0.1 * r, 0.1 * r], [x + e * 0.92 * r, c + 1.75 * r, z + f * 0.92 * r, 0.17 * r, 0.15 * r], [x + e * 1.14 * r, c + 1.8 * r, z + f * 1.14 * r, 0.2 * r, 0.17 * r], [x + e * 1.14 * r, c + 1.55 * r, z + f * 1.14 * r, 0.1 * r, 0.08 * r]], 5);
  s.slab(1.22 * r, 1.22 * r, y1 - 0.29 * r, y1 - 0.12 * r, x, z).slab(1.3 * r, 1.3 * r, y1 - 0.12 * r, y1, x, z);
}

/** Somebody in a long robe who looks to +z, `high` metres tall. `raised`: one hand holds something up. */
export function statue(s: Shape, rng: Rng, high: number, fine: boolean, raised = rng.chance(0.4)) {
  const from = s.count, seg = fine ? 14 : 7, e = rng.chance(0.5) ? -1 : 1, lean = rng.range(-0.1, 0.1), k = high / 3;
  s.lathe([[0.52, 0], [0.5, 0.25], [0.42, 0.95], [0.35, 1.5], [0.29, 1.75], [0.35, 2.05], [0.39, 2.28], [0.3, 2.42], [0.13, 2.5], [0.11, 2.58]], seg, 0, 0, fine ? (i, j) => (i % 2 && j < 7 ? [0.13, 0.15, 0.13, 0.08, 0.03, 0.03, 0.02][j] : 0) : undefined);
  s.move(from, m.makeScale(1, 1, 0.72));
  s.body([[0, 2.5, 0.02, 0.09, 0.09], [0, 2.62, 0.04, 0.14, 0.16], [0, 2.78, 0.03, 0.165, 0.19], [0, 2.93, 0, 0.13, 0.15], [0, 3, -0.03, 0.04, 0.04]], fine ? 8 : 5);
  // a cloak from one shoulder across to the other hip, down to the ground
  s.body([[-e * 0.3, 2.32, 0.02, 0.12, 0.12], [-e * 0.05, 1.9, 0.2, 0.15, 0.1], [e * 0.26, 1.5, 0.18, 0.17, 0.13], [e * 0.34, 0.8, 0.14, 0.15, 0.13], [e * 0.36, 0.12, 0.12, 0.11, 0.1]], fine ? 6 : 4);
  if (raised) { s.body([[e * 0.3, 2.28, 0, 0.11, 0.11], [e * 0.6, 2.5, 0.12, 0.085, 0.085], [e * 0.66, 2.98, 0.2, 0.06, 0.06]], 5); s.body([[e * 0.68, 2.6, 0.2, 0.03, 0.03], [e * 0.7, 3.5, 0.18, 0.09, 0.04], [e * 0.62, 4, 0.12, 0.02, 0.02]], 5); }
  else s.body([[e * 0.32, 2.28, 0, 0.11, 0.11], [e * 0.5, 1.8, 0.1, 0.09, 0.09], [e * 0.2, 1.62, 0.34, 0.07, 0.07]], 5);
  s.body([[-e * 0.32, 2.28, 0, 0.11, 0.11], [-e * 0.5, 1.78, 0.02, 0.09, 0.09], [-e * 0.44, 1.35, 0.18, 0.07, 0.07]], 5);
  s.move(from, m.makeScale(k, k, k).multiply(t.makeRotationZ(lean * 0.3)));
}
/** Somebody who sits on a block and looks to +z, `high` metres to the top of the head. */
export function seated(s: Shape, rng: Rng, high: number, fine: boolean) {
  const from = s.count, k = high / 2.2, seg = fine ? 8 : 5, e = rng.chance(0.5) ? -1 : 1, body = (l: Ring[]) => s.body(l, seg);
  s.slab(0.42, 0.42, 0, 0.72, 0, -0.18);
  body([[0, 0.78, -0.25, 0.42, 0.34], [0, 0.84, 0.3, 0.4, 0.22], [0, 0.78, 0.62, 0.37, 0.2], [0, 0.4, 0.72, 0.34, 0.22], [0, 0, 0.78, 0.42, 0.3]]);
  body([[0, 0.7, -0.2, 0.38, 0.3], [0, 1.15, -0.16, 0.29, 0.21], [0, 1.45, -0.12, 0.36, 0.22], [0, 1.62, -0.14, 0.26, 0.16], [0, 1.74, -0.1, 0.09, 0.09]]);
  body([[0, 1.72, -0.08, 0.09, 0.09], [0, 1.86, -0.04, 0.15, 0.17], [0, 2.02, -0.05, 0.16, 0.18], [0, 2.2, -0.1, 0.05, 0.05]]);
  s.body([[e * 0.34, 1.48, -0.1, 0.1, 0.1], [e * 0.52, 1.1, 0.1, 0.09, 0.09], [e * 0.3, 0.98, 0.5, 0.07, 0.07]], 5).body([[-e * 0.34, 1.48, -0.1, 0.1, 0.1], [-e * 0.62, 1.25, 0.12, 0.09, 0.09], [-e * 0.6, 1.62, 0.36, 0.07, 0.07]], 5);
  s.move(from, m.makeScale(k, k, k));
}

/** The way round an opening from its right foot over the top to its left one: straight or, with `n` steps, with an arch on top. */
function edge(w: number, y0: number, y1: number, n: number): Post[] {
  if (!n) return [[w, y0, 1, 0], [w, y1, 1, 1], [w, y1, 1, 1], [-w, y1, -1, 1], [-w, y1, -1, 1], [-w, y0, -1, 0]].map(([x, z, nx, nz]) => ({ x, z, nx, nz }));
  const spring = y1 - w; return [{ x: w, z: y0, nx: 1, nz: 0 }, ...Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI, c = Math.cos(a), d = Math.sin(a); return { x: c * w, z: spring + d * w, nx: c, nz: d }; }), { x: -w, z: y0, nx: -1, nz: 0 }];
}
/** What goes round an opening like that: `wide` broad, from the wall at `z` out to `z + deep`. */
export function frame(s: Shape, w: number, y0: number, y1: number, z: number, wide: number, deep: number, n = 0) {
  const e = edge(w, y0, y1, n), p = [[0, 0], [0, deep], [0, deep], [wide, deep], [wide, deep], [wide, 0]];
  s.sheet(e.length - 1, 5, false, (i, j, o) => { const { x, z: y, nx, nz } = e[i], [a, b] = p[j]; o.x = x + nx * a; o.y = y + nz * a; o.z = z + b; o.s = o.x; o.t = o.y; });
}
/** Glass in it. Its panes are counted from its own corner. */
export function glass(s: Shape, w: number, y0: number, y1: number, z: number, n = 0) {
  if (!n) { s.sheet(1, 1, false, (i, j, o) => { o.x = i ? -w : w; o.y = j ? y1 : y0; o.z = z; o.s = o.x + w; o.t = o.y - y0; }); return; }
  s.sheet(n, 1, false, (i, j, o) => { const x = w * Math.cos((i / n) * Math.PI); o.x = x; o.y = j ? y1 - w + Math.sqrt(Math.max(0, w * w - x * x)) : y0; o.z = z; o.s = x + w; o.t = o.y - y0; });
}
/** A round window with its frame. `look` for the glass is set between the two. */
export function oculus(s: Shape, r: number, y: number, z: number, n: number) { s.sheet(n, 1, true, (i, j, o) => { const a = (i / n) * Math.PI * 2, q = j ? r : 0.01; /* a corner without a direction would be black */ o.x = Math.cos(a) * q; o.y = y + Math.sin(a) * q; o.z = z; o.s = o.x + r; o.t = o.y - y + r; }); }
export function hoop(s: Shape, r: number, y: number, z: number, wide: number, deep: number, n: number) {
  const p = [[0, 0], [0, deep], [0, deep], [wide, deep], [wide, deep], [wide, 0]]; s.sheet(n, 5, true, (i, j, o) => { const a = (i / n) * Math.PI * 2, [q, b] = p[j]; o.x = Math.cos(a) * (r + q); o.y = y + Math.sin(a) * (r + q); o.z = z + b; o.s = o.x; o.t = o.y; });
}

/** A gable with its sloping cornices: half as wide as `w`, its field at `z1`, the cornices from `z0` to `over` in front of it. */
export function pediment(s: Shape, w: number, y0: number, y1: number, z0: number, z1: number, over: number, thick = 0.5) {
  s.quad([-w, y0, z1], [w, y0, z1], [0, y1, z1], [0, y1, z1]);
  const a = Math.atan2(y1 - y0, w), l = Math.hypot(w, y1 - y0) / 2 + over * 0.5;
  for (const e of [-1, 1]) { const from = s.count; s.box(-l, -0.12, z0, l, thick * 0.45, z1 + over * 0.6).box(-l, thick * 0.45, z0, l, thick, z1 + over); s.move(from, m.makeTranslation((e * w) / 2 + e * over * 0.18, (y0 + y1) / 2 - over * 0.12, 0).multiply(t.makeRotationZ(-e * a))); }
}
