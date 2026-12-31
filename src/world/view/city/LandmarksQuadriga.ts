import { Matrix4 } from 'three';
import type { Ring, Shape } from './LandmarksShape';

const m = new Matrix4(), t = new Matrix4();

/** A horse that looks to +z, its hooves at 0 and its head 3.5 m up. `gait` says which front leg is in the air. */
export function horse(s: Shape, seg: number, gait: 0 | 1) {
  s.body([[0, 2.02, -1.2, 0.2, 0.26], [0, 1.95, -1.02, 0.36, 0.45], [0, 1.9, -0.7, 0.43, 0.52], [0, 1.86, -0.25, 0.41, 0.46], [0, 1.88, 0.25, 0.43, 0.48], [0, 1.96, 0.66, 0.37, 0.54], [0, 2.2, 0.98, 0.25, 0.5], [0, 2.6, 1.17, 0.165, 0.36], [0, 3.02, 1.27, 0.125, 0.26], [0, 3.32, 1.38, 0.115, 0.18]], seg);
  s.body([[0, 3.48, 1.3, 0.09, 0.1], [0, 3.42, 1.5, 0.155, 0.17], [0, 3.2, 1.72, 0.145, 0.17], [0, 2.9, 1.92, 0.1, 0.12], [0, 2.66, 2.06, 0.085, 0.1], [0, 2.52, 2.12, 0.095, 0.1], [0, 2.46, 2.14, 0.04, 0.05]], seg);
  // mane and tail
  s.body([[0, 3.5, 1.42, 0.05, 0.08], [0, 3.36, 1.18, 0.07, 0.17], [0, 3.02, 0.98, 0.07, 0.2], [0, 2.62, 0.78, 0.06, 0.18], [0, 2.38, 0.55, 0.04, 0.08]], 6);
  s.body([[0, 2.2, -1.15, 0.08, 0.08], [0, 2.26, -1.42, 0.11, 0.11], [0, 1.95, -1.72, 0.14, 0.15], [0, 1.45, -1.86, 0.15, 0.16], [0, 0.95, -1.84, 0.1, 0.11], [0, 0.62, -1.76, 0.03, 0.04]], 7);
  for (const e of [-1, 1]) {
    s.body([[e * 0.09, 3.44, 1.36, 0.05, 0.05], [e * 0.12, 3.62, 1.36, 0.05, 0.04], [e * 0.13, 3.82, 1.4, 0.012, 0.012]], 5);
    const x = e * 0.25, high = (e > 0 ? 1 : 0) === gait, back = !high;
    const front: Ring[] = high
      ? [[x, 1.95, 0.7, 0.17, 0.27], [x, 1.5, 0.86, 0.13, 0.18], [x, 1.42, 1.3, 0.1, 0.12], [x, 1.36, 1.47, 0.09, 0.1], [x, 1.02, 1.42, 0.065, 0.075], [x, 0.74, 1.32, 0.07, 0.08], [x, 0.58, 1.3, 0.1, 0.11]]
      : [[x, 1.95, 0.7, 0.17, 0.27], [x, 1.4, 0.76, 0.12, 0.16], [x, 0.95, 0.82, 0.09, 0.1], [x, 0.85, 0.83, 0.09, 0.1], [x, 0.42, 0.86, 0.062, 0.07], [x, 0.2, 0.9, 0.075, 0.08], [x, 0.0, 0.94, 0.11, 0.13]];
    const hind: Ring[] = back
      ? [[x, 1.95, -0.8, 0.2, 0.38], [x, 1.42, -0.66, 0.16, 0.24], [x, 1.0, -1.02, 0.1, 0.13], [x, 0.88, -1.12, 0.09, 0.12], [x, 0.45, -1.04, 0.066, 0.075], [x, 0.2, -1.0, 0.075, 0.08], [x, 0.0, -0.94, 0.11, 0.13]]
      : [[x, 1.95, -0.8, 0.2, 0.38], [x, 1.44, -0.86, 0.16, 0.24], [x, 1.04, -1.34, 0.1, 0.13], [x, 0.94, -1.46, 0.09, 0.12], [x, 0.5, -1.5, 0.066, 0.075], [x, 0.22, -1.52, 0.075, 0.08], [x, 0.02, -1.46, 0.11, 0.13]];
    s.body(front, Math.max(5, seg - 5)); s.body(hind, Math.max(5, seg - 5));
  }
}

/** A woman with wings who looks to +z and holds a staff with a wreath: 3 m from her feet to the top of her head. */
export function victory(s: Shape, seg: number) {
  s.body([[0, 0, 0, 0.62, 0.52], [0, 0.35, -0.02, 0.5, 0.42], [0, 1.0, 0, 0.36, 0.31], [0, 1.5, 0.02, 0.3, 0.25], [0, 1.72, 0.02, 0.25, 0.2], [0, 2.05, 0.03, 0.31, 0.23], [0, 2.3, 0.0, 0.34, 0.2], [0, 2.44, 0, 0.16, 0.14], [0, 2.55, 0.01, 0.09, 0.09]], seg);
  s.body([[0, 2.52, 0.02, 0.09, 0.09], [0, 2.62, 0.04, 0.14, 0.16], [0, 2.78, 0.03, 0.165, 0.19], [0, 2.92, 0.0, 0.14, 0.16], [0, 3.0, -0.03, 0.05, 0.05]], 8);
  s.body([[0, 2.78, -0.14, 0.07, 0.07], [0, 2.8, -0.27, 0.09, 0.09], [0, 2.78, -0.36, 0.03, 0.03]], 6);
  // the right hand holds the staff, the left one the reins
  s.body([[0.32, 2.3, 0, 0.11, 0.11], [0.66, 2.0, 0.18, 0.085, 0.085], [0.8, 2.28, 0.5, 0.06, 0.06]], 6); s.body([[-0.32, 2.3, 0, 0.11, 0.11], [-0.58, 1.86, 0.12, 0.085, 0.085], [-0.5, 1.72, 0.55, 0.06, 0.06]], 6);
  s.body([[0.82, 0.6, 0.5, 0.035, 0.035], [0.8, 3.5, 0.5, 0.035, 0.035]], 6);
  // wreath, and a bird with open wings above it
  const n = seg > 8 ? 20 : 10; s.sheet(n, 6, true, (i, j, o) => { const w = (i / n) * Math.PI * 2, q = (-j / 6) * Math.PI * 2, r = 0.42 + Math.cos(q) * 0.085; o.x = 0.8 + Math.cos(w) * r; o.y = 3.9 + Math.sin(w) * r; o.z = 0.5 + Math.sin(q) * 0.085; });
  s.body([[0.8, 4.28, 0.5, 0.05, 0.05], [0.8, 4.48, 0.5, 0.1, 0.09], [0.8, 4.68, 0.52, 0.06, 0.06], [0.8, 4.78, 0.6, 0.02, 0.02]], 6);
  for (const e of [-1, 1]) {
    s.body([[0.8 + e * 0.05, 4.5, 0.5, 0.05, 0.03], [0.8 + e * 0.3, 4.7, 0.48, 0.12, 0.03], [0.8 + e * 0.56, 4.66, 0.45, 0.08, 0.02]], 5);
    // a wing: an arm that goes up, and feathers that hang from it, the longest outside
    s.body([[e * 0.16, 2.2, -0.2, 0.1, 0.12], [e * 0.5, 2.95, -0.42, 0.12, 0.1], [e * 0.86, 3.55, -0.62, 0.11, 0.08], [e * 1.1, 3.72, -0.72, 0.03, 0.03]], 6);
    const many = seg > 8 ? 9 : 5;
    for (let k = 0; k < many; k++) {
      const u = k / (many - 1), x = e * (0.2 + 0.86 * u), y = 2.35 + 1.3 * Math.sin(u * 1.45), z = -0.24 - 0.46 * u, l = 1.25 + 1.0 * u, w = 1.5 / many;
      s.body([[x, y, z, w * 0.9, 0.03], [x + e * l * 0.1, y - l * 0.35, z - 0.06, w, 0.035], [x + e * l * 0.17, y - l * 0.75, z - 0.08, w * 0.8, 0.03], [x + e * l * 0.2, y - l, z - 0.06, w * 0.25, 0.015]], 6);
    }
  }
}

/** Four horses side by side, the chariot and its driver. Looks to +z and stands on y = 0; 6 m wide and 6.8 m high. */
export function quadriga(s: Shape, fine: boolean) {
  const seg = fine ? 14 : 8;
  [-2.35, -0.8, 0.8, 2.35].forEach((x, i) => { const from = s.count; horse(s, seg, i % 2 ? 1 : 0); s.move(from, m.makeRotationY(x * 0.07).premultiply(t.makeTranslation(x, 0, 0.9))); });
  // chariot: a shield that is open behind, its floor, two wheels and the shaft
  const parts = fine ? 16 : 8;
  for (const inside of [false, true]) s.sheet(parts, 3, false, (i, j, o) => { const w = Math.PI * (inside ? 1 - i / parts : i / parts), r = [0.86, 1.0, 1.04, 1.12][j] - (inside ? 0.05 : 0); o.x = Math.cos(w) * r; o.y = 0.8 + [0, 0.4, 0.8, 1][j] * (0.9 + 0.4 * Math.sin(w)); o.z = -1.75 + Math.sin(w) * r; });
  s.slab(0.92, 0.75, 0.72, 0.84, 0, -1.95); s.body([[0, 0.9, -1.2, 0.07, 0.07], [0, 1.6, 0.9, 0.05, 0.05], [0, 2.0, 1.7, 0.05, 0.05]], 6); s.body([[-2.5, 2.12, 1.5, 0.05, 0.05], [2.5, 2.12, 1.5, 0.05, 0.05]], 6);
  for (const e of [-1, 1]) {
    const n = fine ? 22 : 12, x = e * 1.12; s.sheet(n, 6, true, (i, j, o) => { const w = (i / n) * Math.PI * 2, q = (-j / 6) * Math.PI * 2, r = 0.68 + Math.cos(q) * 0.07; o.x = x + Math.sin(q) * 0.06; o.y = 0.75 + Math.cos(w) * r; o.z = -1.95 + Math.sin(w) * r; });
    for (let k = 0; k < 4; k++) { const w = (k * Math.PI) / 4; s.body([[x, 0.75 + Math.cos(w) * 0.66, -1.95 + Math.sin(w) * 0.66, 0.035, 0.035], [x, 0.75 - Math.cos(w) * 0.66, -1.95 - Math.sin(w) * 0.66, 0.035, 0.035]], 5); }
  }
  const from = s.count; victory(s, seg); s.move(from, m.makeScale(1.25, 1.25, 1.25).premultiply(t.makeTranslation(0, 0.82, -1.85)));
}
