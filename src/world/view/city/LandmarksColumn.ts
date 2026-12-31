import { type BufferGeometry, Matrix4, Vector3 } from 'three';
import { COLUMN_PLAN } from '../../city/places';
import { CROWN, FRIEZE, GLASS } from './LandmarksColumnArt';
import { type Ring, Shape } from './LandmarksShape';

const m = new Matrix4(), t = new Matrix4(), TAU = Math.PI * 2;
type Row = readonly [r: number, y: number];
/** What LandmarksColumnLook.ts makes of the marks that Shape has for stone and metal. */
export const STUFF = { granite: 'pale', sand: 'stone', flute: 'shaft', bronze: 'relief', eagles: 'green', patina: 'copper', iron: 'roof', ceiling: 'lamp', line: 'line', gold: 'gold', glass: 'white' } as const;
/** Heights in metres. The floor of the hall and its ceiling; foot of the first drum, height of each of the four and what the first has as its radius, how much less the next one has; capital, platform, and where Victoria stands. */
export const HIGH = { floor: 11.3, ceiling: 17.9, drum: 23.1, each: 6.8, r: 3.2, less: 0.16, crown: 50.3, deck: 53.25, feet: 58.55, scale: 2.2 } as const;
/** Radius of the wall in the hall, and where the mosaic on it begins. */
export const WALL = { r: 4.7, foot: 12.35 } as const;
/** The relief on each side: half its width, foot and height, and how far it lies behind the wall. */
export const PANEL = { w: 6.1, y: 4.05, behind: 0.16 } as const;
const FLUTES = 20;

const curve = (n: number, f: (u: number) => Ring): Ring[] => Array.from({ length: n + 1 }, (_, i) => f(i / n));
/** Laurel: a ring and pairs of leaves on it, upright, seen from the front. */
function wreath(s: Shape, x: number, y: number, z: number, r: number, leaves: number) {
  s.sheet(leaves, 4, true, (i, j, o) => { const w = (i / leaves) * TAU, q = (-j / 4) * TAU, k = r + Math.cos(q) * r * 0.16; o.x = x + Math.cos(w) * k; o.y = y + Math.sin(w) * k; o.z = z + Math.sin(q) * r * 0.16; o.s = w; o.t = q; });
  for (let i = 0; i < leaves; i++) for (const e of [-1, 1]) { const w = (i / leaves) * TAU, k = w + 0.5, a = r * (1 + e * 0.34), b = r * 0.1; s.body([[x + Math.cos(w) * r, y + Math.sin(w) * r, z + b * 0.6, b, b * 0.6], [x + Math.cos((w + k) / 2) * (r + a) / 2, y + Math.sin((w + k) / 2) * (r + a) / 2, z + b * 1.5, b * 1.5, b * 0.9], [x + Math.cos(k) * a, y + Math.sin(k) * a, z + b, b * 0.2, b * 0.2]], 4); }
}

/**
 * Victoria as Friedrich Drake made her: she walks to the front, the wind takes her robe back, the right hand holds up the laurel, the left one the staff with its wreath, and on her
 * helmet sits an eagle. Looks to +z, 3 m from her feet to the top of her head.
 */
export function goddess(s: Shape, fine: boolean) {
  const n = fine ? 60 : 16, seg = fine ? 10 : 5, WAIST = 1.76;
  const fold = (w: number, y: number) => Math.sin(w * 9 + 2.4 * Math.sin(w * 2 + 0.6) + y * 1.9) * 0.66 + Math.sin(w * 15 - y * 2.6 + 1.7 * Math.sin(w * 3)) * 0.34;
  // the robe comes from the inside of the hem, because she is mostly seen from below
  const rows = fine ? [0.3, 0.02, 0, 0.1, 0.26, 0.46, 0.7, 0.95, 1.2, 1.45, WAIST] : [0.2, 0, 0.35, 0.8, 1.3, WAIST];
  s.sheet(n, rows.length - 1, true, (i, j, o) => {
    const w = (i / n) * TAU, y = rows[j], u = 1 - y / WAIST, c = Math.cos(w), d = Math.sin(w), inner = j === 0 ? 0.8 : j === 1 && fine ? 0.95 : 1, back = Math.max(0, -d);
    const leg = 0.1 * Math.exp(-(((y - 0.9) / 0.5) ** 2)) * Math.exp(-(((w - 1.95) / 0.38) ** 2)), k = (1 + fold(w, y) * (0.03 + 0.18 * u) * (d > 0.3 ? 0.75 : 1)) * inner;
    o.x = c * (0.25 + 0.4 * u ** 1.15) * k + 0.24 * u * u * back; o.z = d * (0.2 + 0.32 * u ** 1.2) * k - 0.5 * u * u * back + leg; o.y = y + (j && j < 4 ? 0.05 * Math.sin(w * 5 + 0.8) * u ** 3 + 0.12 * back * u ** 4 : 0); o.s = w; o.t = y;
  });
  // two more layers of cloth that hang over the belt and over the hips, with a hem that waves
  for (const [hem, top, wide, thin] of [[1.2, 1.74, 0.43, 0.27], [1.72, 2.02, 0.35, 0.3]]) s.sheet(fine ? 48 : 12, 3, true, (i, j, o) => {
    const w = (i / (fine ? 48 : 12)) * TAU, y = [hem + 0.1, hem, (hem * 2 + top) / 3, top][j], r = [wide * 0.86, wide, wide * 0.5 + thin * 0.5, thin][j] * (1 + 0.1 * Math.sin(w * 11 + hem * 7) * (j < 2 ? 1 : 0.4)), back = Math.max(0, -Math.sin(w)) * (top - y) * 0.35;
    o.x = Math.cos(w) * r; o.z = Math.sin(w) * r * 0.82 - back; o.y = y + (j < 2 ? 0.06 * Math.sin(w * 7 + 1) + 0.04 * Math.sin(w * 3) : 0); o.s = w; o.t = y;
  });
  s.body([[0, 1.7, 0, 0.262, 0.21], [0, 1.86, 0.01, 0.275, 0.215], [0, 2.02, 0.02, 0.305, 0.235], [0, 2.16, 0.02, 0.325, 0.235], [0, 2.28, 0.01, 0.33, 0.2], [0, 2.38, 0, 0.26, 0.16], [0, 2.46, 0.005, 0.13, 0.12], [0, 2.56, 0.015, 0.085, 0.09]], fine ? 18 : 8);
  if (fine) for (const e of [-1, 1]) s.body([[e * 0.12, 2.15, 0.08, 0.125, 0.125], [e * 0.122, 2.14, 0.17, 0.115, 0.11], [e * 0.124, 2.13, 0.215, 0.07, 0.065]], 8);
  // head: chin, cheeks, brow, nose and mouth; hair that rolls back, and the helmet
  s.body([[0, 2.52, 0.03, 0.07, 0.08], [0, 2.565, 0.055, 0.1, 0.12], [0, 2.63, 0.055, 0.125, 0.145], [0, 2.71, 0.045, 0.142, 0.158], [0, 2.82, 0.03, 0.142, 0.16], [0, 2.9, 0.01, 0.12, 0.14]], fine ? 14 : 7);
  if (fine) {
    s.body([[0, 2.765, 0.186, 0.014, 0.014], [0, 2.7, 0.215, 0.018, 0.022], [0, 2.668, 0.205, 0.024, 0.016], [0, 2.65, 0.186, 0.012, 0.01]], 5); s.body([[-0.04, 2.608, 0.176, 0.008, 0.008], [0, 2.612, 0.194, 0.012, 0.013], [0.04, 2.608, 0.176, 0.008, 0.008]], 5);
    for (const e of [-1, 1]) { s.body([[e * 0.022, 2.772, 0.19, 0.008, 0.01], [e * 0.062, 2.782, 0.182, 0.011, 0.014], [e * 0.105, 2.765, 0.15, 0.007, 0.008]], 4); s.body([[e * 0.03, 2.735, 0.184, 0.006, 0.006], [e * 0.06, 2.736, 0.183, 0.012, 0.012], [e * 0.09, 2.734, 0.166, 0.006, 0.006]], 4); }
  }
  for (const e of [-1, 1]) s.body([[e * 0.1, 2.86, 0.11, 0.04, 0.04], [e * 0.15, 2.77, 0.05, 0.05, 0.055], [e * 0.145, 2.66, -0.04, 0.05, 0.05], [e * 0.1, 2.52, -0.12, 0.04, 0.045], [e * 0.13, 2.36, -0.15, 0.02, 0.02]], 5);
  s.body([[0, 2.75, -0.13, 0.08, 0.07], [0, 2.7, -0.22, 0.085, 0.08], [0, 2.66, -0.27, 0.03, 0.03]], 6);
  s.body([[0, 2.82, 0.02, 0.16, 0.18], [0, 2.86, 0.015, 0.168, 0.188], [0, 2.95, 0, 0.14, 0.16], [0, 3.02, -0.01, 0.07, 0.08]], fine ? 14 : 7); s.body([[-0.16, 2.83, 0.08, 0.02, 0.02], [-0.08, 2.875, 0.19, 0.035, 0.022], [0, 2.9, 0.225, 0.045, 0.022], [0.08, 2.875, 0.19, 0.035, 0.022], [0.16, 2.83, 0.08, 0.02, 0.02]], 5);
  s.body([[0, 3.02, -0.1, 0.03, 0.03], [0, 3.05, -0.02, 0.055, 0.055], [0, 3.13, 0.05, 0.055, 0.055], [0, 3.2, 0.09, 0.035, 0.035], [0, 3.21, 0.13, 0.03, 0.03], [0, 3.19, 0.18, 0.008, 0.008]], 6);
  for (const e of [-1, 1]) for (let k = 0; k < (fine ? 5 : 2); k++) feather(s, [e * 0.04, 3.12 - k * 0.012, 0.02 - k * 0.02], [e * (1 - k * 0.06), 0.5 - k * 0.24, -0.35], 0.25 - k * 0.025, 0.028, e);
  // the right arm in its wide sleeve, up to the wreath
  s.body([[-0.26, 2.29, 0, 0.12, 0.13], [-0.4, 2.33, 0.03, 0.15, 0.15], [-0.52, 2.4, 0.06, 0.13, 0.13], [-0.57, 2.44, 0.07, 0.075, 0.075]], seg); s.body([[-0.45, 2.37, 0.05, 0.08, 0.08], [-0.62, 2.48, 0.09, 0.068, 0.068], [-0.69, 2.56, 0.11, 0.063, 0.063], [-0.71, 2.76, 0.15, 0.056, 0.058], [-0.72, 2.95, 0.18, 0.038, 0.04], [-0.72, 3.02, 0.19, 0.045, 0.034], [-0.72, 3.1, 0.2, 0.028, 0.03]], seg);
  wreath(s, -0.72, 3.3, 0.2, 0.18, fine ? 14 : 5);
  // the left one is bent and holds the staff
  s.body([[0.26, 2.29, 0, 0.12, 0.13], [0.4, 2.24, 0.02, 0.15, 0.15], [0.49, 2.12, 0.05, 0.125, 0.125], [0.52, 2.05, 0.06, 0.07, 0.07]], seg); s.body([[0.47, 2.14, 0.05, 0.08, 0.08], [0.56, 1.98, 0.1, 0.068, 0.068], [0.545, 1.97, 0.19, 0.06, 0.06], [0.49, 2.05, 0.33, 0.05, 0.05], [0.45, 2.12, 0.43, 0.038, 0.038], [0.445, 2.15, 0.47, 0.042, 0.042], [0.44, 2.19, 0.5, 0.02, 0.02]], seg);
  s.body([[0.4, 1.3, 0.5, 0.022, 0.022], [0.405, 1.36, 0.495, 0.036, 0.036], [0.41, 1.42, 0.49, 0.024, 0.024], [0.55, 3.22, 0.38, 0.022, 0.022], [0.552, 3.26, 0.378, 0.04, 0.04], [0.556, 3.3, 0.376, 0.02, 0.02]], 6); wreath(s, 0.567, 3.44, 0.366, 0.12, fine ? 10 : 5);
  s.body([[0.576, 3.54, 0.36, 0.018, 0.018], [0.578, 3.6, 0.358, 0.03, 0.02], [0.582, 3.68, 0.355, 0.05, 0.02], [0.588, 3.8, 0.35, 0.006, 0.006]], 5);
  if (fine) for (const [out, low] of [[0.62, 0.55], [0.4, 0.9]]) for (const side of [0, 1]) s.sheet(1, 9, false, (i, j, o) => { const u = j / 9, w = (i === side ? 1 : -1) * 0.028; o.x = 0.57 + out * u * 0.8 + w * Math.cos(u * 5); o.y = 3.3 - low * u * u - 0.07 * Math.sin(u * 9) + w * 0.6; o.z = 0.36 - out * u - 0.05 * Math.sin(u * 7 + 1) + w * Math.sin(u * 5); o.s = i; o.t = u; });
  // wings: an arm of bone, long feathers that open like a fan from down to far out, and two shorter layers over them
  const v = new Vector3();
  for (const e of [-1, 1]) {
    const on = (u: number) => [e * (0.12 + 0.95 * u), 2.2 + 0.98 * u - 0.28 * u * u, -0.2 - 0.56 * u] as const;
    s.body(curve(5, (u) => [...on(u), 0.1 - 0.06 * u, 0.09 - 0.055 * u]), 6);
    for (const [many, long, wide, front, from] of fine ? [[13, 1, 0.066, 0, 0], [12, 0.6, 0.066, 0.035, 0.04], [10, 0.32, 0.072, 0.065, 0.02]] : [[7, 1, 0.12, 0, 0]]) for (let k = 0; k < many; k++) {
      const u = from + (k / (many - 1)) * (1 - from), q = u ** 0.8; v.set(0.3 + 0.62 * q, -0.92 + 1.2 * q, -0.22 - 0.1 * q).normalize(); const [x, y, z] = on(u);
      feather(s, [x, y, z + front], [e * v.x, v.y, v.z], (0.62 + 0.42 * Math.sin(q * 2.2)) * long, wide, e);
    }
  }
}
/** A long leaf with an edge along its middle, open to the front; `e` says on which side of the body it is. */
function feather(s: Shape, [x, y, z]: readonly [number, number, number], [a, b, c]: readonly [number, number, number], long: number, wide: number, e: number) {
  const l = Math.hypot(a, b, c), d = [a / l, b / l, c / l], n0 = [-0.25 * e, 0.05, 1], k = n0[0] * d[0] + n0[1] * d[1] + n0[2] * d[2], q = [n0[0] - d[0] * k, n0[1] - d[1] * k, n0[2] - d[2] * k], h = Math.hypot(...q), n = q.map((v) => v / h), side = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]];
  s.sheet(4, 4, true, (i, j, o) => { const u = [0, 0.3, 0.68, 0.92, 1][j], w = [0.6, 1, 0.92, 0.55, 0.04][j] * wide, p = [1, 0, -1, 0, 1][i] * w, r = [0, 1, 0, -1, 0][i] * wide * 0.3 * (1.05 - u) + 0.05 * long * Math.sin(u * 2.4); o.x = x + d[0] * u * long + side[0] * p + n[0] * r; o.y = y + d[1] * u * long + side[1] * p + n[1] * r; o.z = z + d[2] * u * long + side[2] * p + n[2] * r; o.s = i; o.t = u; });
}

/** The outline of the base, a square with a bay on each side, `d` metres further out; goes round against the clock as seen from below. */
function outline(d: number): [number, number][] {
  const [[a], [b, c]]: readonly (readonly number[])[] = COLUMN_PLAN.base, all: [number, number][] = [];
  for (let q = 0; q < 4; q++) for (let [x, z] of [[b, c], [b, a], [a, a], [a, b], [c, b]]) { x += d; z += d; for (let k = 0; k < q; k++) [x, z] = [z, -x]; all.push([x, z]); }
  return all;
}
/** Each row is a ring that goes around the base, given by how far out and how high it is. In row `open` the front of the bays is left out. */
function moulding(s: Shape, rows: readonly Row[], open = -1) {
  const at = rows.map(([d]) => outline(d));
  for (let j = 1; j < rows.length; j++) for (let i = 0; i < 20; i++) if (j !== open || i % 5 !== 4) { const k = (i + 1) % 20, p = at[j - 1], q = at[j], y0 = rows[j - 1][1], y1 = rows[j][1]; s.quad([p[i][0], y0, p[i][1]], [p[k][0], y0, p[k][1]], [q[k][0], y1, q[k][1]], [q[i][0], y1, q[i][1]]); }
}
/** On a lathe with a sharp edge at every row. */
const turned = (s: Shape, rows: readonly Row[], seg: number) => { for (let k = 1; k < rows.length; k++) s.lathe([rows[k - 1], rows[k]], seg); };

/**
 * The Victory Column as it stands on the Großer Stern, 67 m high: steps, a base of polished red granite with a bronze relief on each side, the round hall with its sixteen columns around the
 * mosaic, four fluted drums of sandstone with gilded barrels standing in their flutes and garlands on the last, the capital with its eagles, the platform and Victoria, who looks to the west.
 */
export function victoryColumn(fine: boolean): BufferGeometry {
  const s = new Shape(), seg = fine ? 72 : 18, { hall, base: [[A], [W, D]], y: [G, B, H] } = COLUMN_PLAN, { floor: F, ceiling: C } = HIGH;

  // ---------------------------------------------------------------- base
  const BACK = -1, wall = D + BACK, top = PANEL.y + FRIEZE.high; s.as(STUFF.granite, G + 1.2, 7, 1.25);
  moulding(s, [[0.25, -1], [0.25, 0.6], [0.02, 0.6], [0.02, 0.8], [-0.21, 0.8], [-0.21, 1], [-0.44, 1], [-0.44, 1.2], [-0.56, 1.2], [-0.56, 1.95], [-0.66, 2.05], [-0.68, 2.2], [-0.92, 2.52], [BACK, 2.64], [BACK, 7.9], [-0.9, 7.96], [-0.9, 8.26], [-0.82, 8.3], [-0.68, 8.54], [-0.36, 8.78], [-0.36, 8.92], [0.04, 8.94], [0.04, 9.42], [0.15, 9.5], [0.15, 9.84], [0, 9.9], [0, B]], 14);
  s.quad([-W, B, D], [W, B, D], [W, B, -D], [-W, B, -D]); for (const e of [-1, 1]) { const strip = (x0: number, x1: number, z: number) => s.quad([e * (e > 0 ? x0 : x1), B, z], [e * (e > 0 ? x1 : x0), B, z], [e * (e > 0 ? x1 : x0), B, -z], [e * (e > 0 ? x0 : x1), B, -z]); strip(W, A, A); strip(A, D, W); }
  for (const q of [0, 1, 2, 3]) {
    const from = s.count, side = W + BACK, { w, y, behind } = PANEL, z = wall - behind; s.as(STUFF.granite, G + 1.2, 7, 1.25);
    s.quad([-side, 2.64, wall], [side, 2.64, wall], [side, y, wall], [-side, y, wall]).quad([-side, top, wall], [side, top, wall], [side, 7.9, wall], [-side, 7.9, wall]).quad([-side, y, wall], [-w, y, wall], [-w, top, wall], [-side, top, wall]).quad([w, y, wall], [side, y, wall], [side, top, wall], [w, top, wall]);
    const rim = wall - 0.06; s.slab(w + 0.16, 0.13, y - 0.16, y, 0, rim).slab(w + 0.16, 0.13, top, top + 0.16, 0, rim).slab(0.08, 0.13, y, top, -w - 0.08, rim).slab(0.08, 0.13, y, top, w + 0.08, rim);
    // the four sides are two halves of one procession, and each of them once more the other way round
    s.as(STUFF.bronze, G + 1.4, 6, 1.7).sheet(1, 1, false, (i, j, o) => { o.x = i ? -w : w; o.y = y + j * FRIEZE.high; o.z = z; o.s = (q % 2) * FRIEZE.long * 0.5 + (1 - i) * 2 * w; o.t = j * FRIEZE.high; });
    if (q % 2 === 0) { s.as(STUFF.granite, G + 1.2, 7, 1.25).slab(1.25, 0.34, 1.2, 3.72, 0, wall).slab(1.4, 0.42, 3.5, 3.72, 0, wall); s.as(STUFF.iron, G + 1, 3, 1).slab(0.95, 0.03, 1.2, 3.42, 0, wall + 0.35); }
    // the lamps that light the relief stand on the ledge below it
    s.as(STUFF.line, 0, 1, 1); for (let k = -2; k <= 2; k++) if (q % 2 || k) s.slab(0.3, 0.05, 1.96, 2.03, k * 2.6, D - 0.6);
    s.move(from, m.makeRotationY((q * Math.PI) / 2));
  }
  s.as(STUFF.line, 0, 1, 0.8); moulding(s, [[-0.32, 8.83], [-0.32, 8.89]]);
  // lamps for the beams, on the corners and in the middle of the sides
  for (const [x, z] of BEAMS) { s.as(STUFF.iron, 0, 1, 1).lathe([[0.42, B], [0.42, B + 0.12], [0.26, B + 0.14], [0.3, B + 0.5], [0.36, B + 0.52], [0.34, B + 0.6]], fine ? 12 : 6, x, z); s.as(STUFF.line, 0, 1, 1.6).lathe([[0.34, B + 0.6], [0.01, B + 0.6]], fine ? 12 : 6, x, z); }

  // ---------------------------------------------------------------- hall
  s.as(STUFF.granite, B, 6, 1); turned(s, [[8.15, B], [8.15, B + 0.2], [7.96, B + 0.34], [7.8, B + 0.94], [7.92, B + 1], [7.92, F], [WALL.r, F]], seg);
  const post = (i: number, make: () => void) => { const from = s.count; make(); s.move(from, m.makeRotationY((-i / 16) * TAU)); }, n = fine ? 12 : 6, neck = C - 0.95;
  for (let i = 0; i < 16; i++) post(i, () => {
    s.as(STUFF.granite, F, 7, 0.6).slab(0.58, 0.58, F, F + 0.14, 7).as(STUFF.granite, F, 7, 1.5).lathe([[0.455, F + 0.46], [0.45, F + 2.6], [0.4, neck]], n, 7);
    s.as(STUFF.patina, F, 7, 1.4); s.lathe(fine ? [[0.56, F + 0.14], [0.6, F + 0.2], [0.57, F + 0.27], [0.5, F + 0.32], [0.53, F + 0.4], [0.46, F + 0.46]] : [[0.58, F + 0.14], [0.46, F + 0.46]], n, 7);
    s.lathe(fine ? [[0.4, neck], [0.45, neck + 0.05], [0.41, neck + 0.1], [0.42, neck + 0.4], [0.58, neck + 0.78]] : [[0.42, neck], [0.58, neck + 0.78]], n, 7).slab(0.6, 0.6, neck + 0.78, C, 7);
    // two rows of leaves whose tips roll outwards
    if (fine) for (let k = 0; k < 12; k++) s.sheet(2, 3, false, (a, j, o) => { const w = ((k + 0.5) / 12) * TAU * 2 + (k > 5 ? TAU / 12 : 0) + (a - 1) * [0.4, 0.42, 0.3, 0.08][j], r = 0.43 + [0, 0.04, 0.12, 0.2][j] + (a === 1 ? 0.03 : 0) + (k > 5 ? 0.03 : 0); o.x = 7 + Math.cos(w) * r; o.z = Math.sin(w) * r; o.y = neck + (k > 5 ? 0.34 : 0.1) + [0, 0.24, 0.38, 0.32][j]; o.s = a; o.t = j; });
  });
  s.as(STUFF.granite, F, 5, 1.2).lathe([[4.78, F], [4.78, WALL.foot - 0.14]], seg).lathe([[4.76, WALL.foot + GLASS.high + 0.14], [4.76, C]], seg); s.as(STUFF.gold, 0, 1, 0.5); for (const y of [WALL.foot - 0.14, WALL.foot + GLASS.high]) turned(s, [[4.7, y], [4.84, y + 0.02], [4.84, y + 0.12], [4.7, y + 0.14]], seg);
  s.as(STUFF.glass, 0, 1, 1).lathe([[WALL.r, WALL.foot], [WALL.r, WALL.foot + GLASS.high]], seg); s.as(STUFF.ceiling, 0, 1, 1).lathe([[WALL.r, C], [7.72, C]], seg);
  s.as(STUFF.granite, C - 1, 6, 1.3); turned(s, [[7.72, C], [7.72, C + 0.3], [7.8, C + 0.3], [7.8, C + 0.76], [7.88, C + 0.8], [7.88, C + 0.94], [7.8, C + 0.98], [7.8, C + 1.35], [8, C + 1.52], [hall + 0.3, C + 1.58], [hall + 0.3, C + 1.8]], seg);
  s.as(STUFF.patina, C, 5, 1); turned(s, [[hall + 0.3, C + 1.8], [hall + 0.37, C + 1.84], [hall + 0.37, H - 0.06], [hall + 0.3, H], [hall - 0.1, H], [4.1, H + 0.34]], seg); if (fine) for (let i = 0; i < 16; i++) post(i + 0.5, () => s.body([[8.2, H - 0.12, 0, 0.1, 0.1], [8.38, H - 0.1, 0, 0.12, 0.12], [8.5, H - 0.14, 0, 0.07, 0.07]], 6));
  s.as(STUFF.line, 0, 1, 1.1).lathe([[7.95, C + 1.38], [7.95, C + 1.45]], seg);
  if (fine) { // a railing between the columns
    s.as(STUFF.iron, F, 5, 1); for (const y of [F + 0.16, F + 0.95]) s.lathe([[7.36, y], [7.39, y + 0.025], [7.36, y + 0.05], [7.33, y + 0.025], [7.36, y]], 48); for (let i = 0; i < 80; i++) if (i % 5 !== 2) post((i + 0.5) / 5, () => s.lathe([[0.013, F + 0.18], [0.013, F + 0.97]], 3, 7.36));
  }

  // ---------------------------------------------------------------- shaft: its foot, and the drums, each a little thinner than the one below
  s.as(STUFF.sand, H + 0.3, 5, 1.6); turned(s, [[4.1, H + 0.3], [4.1, H + 0.95], [3.95, H + 1.02], [3.88, H + 1.2], [3.88, H + 1.62]], seg);
  s.lathe([[3.88, H + 1.62], [3.8, H + 1.74], [3.62, H + 1.95], [3.54, H + 2.28]], seg).lathe(fine ? [[3.54, H + 2.28], [3.72, H + 2.34], [3.8, H + 2.48], [3.77, H + 2.64], [3.6, H + 2.74], [3.42, H + 2.76]] : [[3.54, H + 2.28], [3.8, H + 2.5], [3.42, H + 2.76]], seg); turned(s, [[3.42, H + 2.76], [3.38, H + 2.94], [3.24, HIGH.drum]], seg);
  const each = fine ? 5 : 3, R = 0.42;
  for (let k = 0; k < 4; k++) {
    const y0 = HIGH.drum + k * HIGH.each, y1 = y0 + HIGH.each, r0 = HIGH.r - k * HIGH.less, r1 = r0 - 0.07, lo = y0 + 0.2, hi = y1 - 0.74, reach = 6.5;
    const ys = fine ? [y0, lo, lo + 0.13, lo + R, y0 + 3.2, hi - R, hi - 0.13, hi, y1 - 0.56] : [y0, lo, lo + R, hi - R, hi, y1 - 0.56], at = (y: number) => r0 + ((r1 - r0) * (y - y0)) / (y1 - y0);
    s.as(STUFF.flute, y0, reach, 1.7).lathe(ys.map((y) => [at(y), y] as const), FLUTES * each, 0, 0, (i, j) => { const u = ((i % each) / each - 0.5) / 0.41, v = Math.max(0, lo + R - ys[j], ys[j] - hi + R) / R; return (0.24 * Math.sqrt(Math.max(0, 1 - u * u - v * v))) / at(ys[j]); });
    // two rolls on top, with a line of light between them
    s.as(STUFF.sand, y0 + 1, reach, 1.9).lathe(fine ? [[r1, y1 - 0.56], [r1 + 0.12, y1 - 0.54], [r1 + 0.17, y1 - 0.45], [r1 + 0.12, y1 - 0.35], [r1 + 0.05, y1 - 0.32]] : [[r1, y1 - 0.56], [r1 + 0.17, y1 - 0.45], [r1 + 0.05, y1 - 0.32]], seg).lathe(fine ? [[r1 + 0.05, y1 - 0.26], [r1 + 0.16, y1 - 0.23], [r1 + 0.21, y1 - 0.13], [r1 + 0.15, y1 - 0.03], [r1 - 0.06, y1]] : [[r1 + 0.05, y1 - 0.26], [r1 + 0.21, y1 - 0.13], [r1 - 0.06, y1]], seg);
    s.as(STUFF.line, 0, 1, 0.9).lathe([[r1 + 0.09, y1 - 0.33], [r1 + 0.09, y1 - 0.25]], seg);
    for (let i = 0; i < FLUTES; i++) {
      const from = s.count, y = y0 + 0.24, b = fine ? 7 : 4;
      // a garland that hangs from one edge of the flute to the other, so that it goes on all around
      const tie = (h: number, low: number) => s.body(curve(fine ? (low > 0.3 ? 12 : 6) : 3, (u) => { const w = u * 2 - 1, thick = (fine ? [0.05, 0.11, 0.08, 0.13, 0.08, 0.11, 0.05][Math.round(u * 6)] : 0.11); return [r0 + 0.02 + 0.2 * Math.sqrt(Math.max(0, 1 - w * w)), y + h - low * (1 - w * w), w * r0 * 0.155, thick, thick * 1.2]; }), fine ? 5 : 3);
      if (k < 3) { s.as(STUFF.gold, 1, 0, 1).lathe(fine ? [[0.17, y], [0.172, y + 0.3], [0.15, y + 0.36], [0.143, y + 1.2], [0.123, y + 1.34], [0.11, y + 2.1], [0.15, y + 2.24], [0.05, y + 2.38]] : [[0.17, y], [0.11, y + 2.1], [0.15, y + 2.3], [0.02, y + 2.34]], b, r0 - 0.03); if (fine) { s.as(STUFF.gold, 1, 1, 1); tie(1.5, 0.26); } }
      else { s.as(STUFF.gold, 1, 1, 1); tie(2.35, 0.5); s.body(curve(fine ? 9 : 3, (u) => { const w = [0.05, 0.12, 0.085, 0.15, 0.1, 0.16, 0.1, 0.13, 0.08, 0.02][Math.round(u * 9)]; return [r0 + 0.02 - 0.05 * u, y + 1.8 - 1.7 * u, 0, w, w * 0.8]; }), fine ? 5 : 3); }
      s.move(from, m.makeRotationY((-(i + 0.5) / FLUTES) * TAU));
    }
  }

  // ---------------------------------------------------------------- capital, platform and what carries Victoria
  const { crown: K, deck: P, feet: V, scale } = HIGH;
  s.as(STUFF.eagles, K - 0.5, 4, 1.7).lathe([[2.66, K], [2.7, K + 0.6], [2.82, K + 1.2], [3.1, K + 1.8], [3.5, K + CROWN.high]], seg);
  s.as(STUFF.sand, K, 4, 1.8); turned(s, [[3.5, K + CROWN.high], [3.72, K + 2.44], [3.72, K + 2.62], [4.1, K + 2.76], [4.34, K + 2.8], [4.34, P], [2.3, P + 0.04]], seg); s.as(STUFF.line, 0, 1, 1.3).lathe([[4.05, K + 2.68], [4.05, K + 2.76]], seg);
  s.as(STUFF.gold, 0, 0, 0.8); const cells = fine ? 44 : 14, rail = 4.2, high = P + 1.15;
  const strip = (a: number, y0: number, b: number, y1: number, w: number) => { for (const e of [0, 1]) s.sheet(1, 1, false, (i, j, o) => { const q = (j ? b : a) + (i === e ? -w : w); o.x = Math.cos(q) * rail; o.y = j ? y1 : y0; o.z = Math.sin(q) * rail; o.s = i; o.t = j; }); };
  for (let i = 0; i < cells; i++) { const a = (i / cells) * TAU, b = ((i + 1) / cells) * TAU; strip(a, P + 0.12, b, high - 0.08, 0.005); strip(b, P + 0.12, a, high - 0.08, 0.005); if (i % 4 === 0) s.lathe([[0.05, P], [0.05, high + 0.02], [0.075, high + 0.08], [0.02, high + 0.18]], 5, Math.cos(a) * rail, Math.sin(a) * rail); }
  for (const y of [P + 0.08, high - 0.08]) turned(s, [[rail + 0.045, y], [rail + 0.045, y + 0.08], [rail - 0.045, y + 0.08], [rail - 0.045, y], [rail + 0.045, y]], seg);
  s.as(STUFF.sand, P, 4, 2); turned(s, [[2.4, P], [2.4, P + 0.34], [2.14, P + 0.5], [2.06, V - 1.1], [2.16, V - 1.02], [2.34, V - 0.94], [2.34, V - 0.6], [2.1, V - 0.5]], seg); s.lathe([[2.1, V - 0.5], [1.95, V - 0.22], [1.6, V - 0.04], [0.01, V]], seg);
  const from = s.count; s.as(STUFF.gold, 2, 0, 1); goddess(s, fine); s.move(from, m.makeRotationY(-Math.PI / 2).scale(new Vector3(scale, scale, scale)).premultiply(t.makeTranslation(0, V, 0)));
  return s.done();
}
/** Where the lamps of the beams stand on the base. */
export const BEAMS = [[10.6, 10.6], [12.3, 0], [10.6, -10.6], [0, -12.3], [-10.6, -10.6], [-12.3, 0], [-10.6, 10.6], [0, 12.3]] as const;
