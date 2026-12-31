import { type BufferGeometry, Matrix4 } from 'three';
import { Rng } from '@/utils/random';
import { TWIN_PLAN } from '../../city/places';
import { corinthian, face, frame, glass, hoop, oculus, pediment, seated, sharp, statue, stud } from './LandmarksClassic';
import { figures } from './LandmarksGate';
import { Shape } from './LandmarksShape';

const TAU = Math.PI * 2, QUARTER = Math.PI / 2;
type Row = readonly [number, number];

/**
 * One of the two domed towers on Gendarmenmarkt, which are the same but for the figure on top. Its porches look to +x, +z and -z, the church stands at -x.
 * The measures are those of the official data and of a photograph: every height is one above the sea.
 */
export function twin(fine: boolean): BufferGeometry {
  const s = new Shape(), rng = new Rng(1785), { wall, half, row, r, floor, top, cols } = TWIN_PLAN, seg = fine ? 64 : 24, arc = fine ? 10 : 4;
  /** a cross without the arm to the church */
  const cross = (w: number, d: number, y0: number, y1: number) => s.box(-w, y0, -d, w, y1, d).box(w, y0, -w, d, y1, w);
  const lathe = (rows: readonly Row[], n = seg) => s.lathe(sharp(rows), n);
  const round = (n: number, off: number, f: (i: number, w: number) => void) => { for (let i = 0; i < n; i++) f(i, ((i + off) / n) * TAU); };

  // ---------------------------------------------------------------- the house: a cross with a porch at three of its ends
  s.as('stone', 0.4, 3, 0.7); cross(half + 0.35, wall + 0.35, 0, floor); for (let k = 0; k < TWIN_PLAN.steps; k++) { const o = k * TWIN_PLAN.tread, y = floor - k * TWIN_PLAN.rise; cross(half + 0.7 + o, TWIN_PLAN.edge + o, 0, y); }
  s.as('stone', floor, 7, 2.4); cross(half, wall, floor, top); s.as('stone', floor, 7, 2.2); cross(half + 0.12, wall + 0.12, floor, floor + 0.7);
  for (const w of [0, QUARTER, Math.PI]) {
    const from = s.count, on = (x: number, f: () => void) => { const k = s.count; f(); face(s, k, 0, 0, x); };
    s.as('stone', floor, 6, 2.8); for (const x of cols) s.box(x - 0.62, floor, wall, x + 0.62, top - 1.5, wall + 0.2).box(x - 0.72, top - 1.5, wall, x + 0.72, top - 0.9, wall + 0.3).box(x - 0.78, top - 0.9, wall, x + 0.78, top - 0.62, wall + 0.36).box(x - 0.7, floor, wall, x + 0.7, floor + 0.7, wall + 0.28);
    s.box(-half, top - 0.55, wall, half, top - 0.2, wall + 0.2);
    // a door in the middle, windows beside it, and a row of low ones above
    s.as('lamp', 1, 1, 0.8); glass(s, 1.15, floor, 7.2, wall + 0.03, arc); s.as('stone', floor, 6, 3.4); frame(s, 1.15, floor, 7.2, wall, 0.42, 0.3, arc); s.box(-2, 8.15, wall, 2, 8.4, wall + 0.55).box(-0.3, 7.3, wall, 0.3, 8.15, wall + 0.45); pediment(s, 1.95, 8.4, 9.25, wall, wall + 0.25, 0.3, 0.16);
    for (const x of [-9.4, -4.7, 4.7, 9.4]) on(x, () => {
      s.as('lamp', 1, 1, 0.25 + 0.5 * rng.next()); glass(s, 0.8, 3.1, 6.7, wall + 0.03); s.as('stone', floor, 6, 3); frame(s, 0.8, 3.1, 6.7, wall, 0.26, 0.2); s.box(-1.15, 2.85, wall, 1.15, 3.1, wall + 0.36).box(-1.2, 7.1, wall, 1.2, 7.3, wall + 0.42);
      if (Math.abs(x) > 5) pediment(s, 1.2, 7.3, 8.1, wall, wall + 0.2, 0.22, 0.14); else s.box(-0.8, 7.3, wall, 0.8, 7.75, wall + 0.3);
    });
    for (const x of [-9.4, -4.7, 0, 4.7, 9.4]) on(x, () => { s.as('lamp', 1, 1, 0.2 + 0.6 * rng.next()); glass(s, 0.95, 10.4, 11.9, wall + 0.03); s.as('stone', floor, 8, 2.6); frame(s, 0.95, 10.4, 11.9, wall, 0.22, 0.18); });
    // the short walls on both sides of the porch
    for (const e of [-1, 1]) { const k = s.count; s.as('lamp', 1, 1, 0.5); glass(s, 0.8, 3.1, 6.7, 0.03); glass(s, 0.95, 10.4, 11.9, 0.03); s.as('stone', floor, 6, 2.8); frame(s, 0.8, 3.1, 6.7, 0, 0.26, 0.2); frame(s, 0.95, 10.4, 11.9, 0, 0.22, 0.18); s.box(-1.15, 2.85, 0, 1.15, 3.1, 0.36).box(-1.2, 7.1, 0, 1.2, 7.3, 0.42).box(-1.6, 9, 0, 1.6, 9.2, 0.16); face(s, k, e * QUARTER, half, 0, 15.1); }
    // a warm light below the ceiling of every bay
    s.as('white', 0, 1, 1); for (let k = 0; k < 5; k++) { const x = (cols[k] + cols[k + 1]) / 2; s.box(x - 0.16, top - 0.1, row - 0.9, x + 0.16, top - 0.02, row - 0.58); }
    s.as('stone', 16.9, 7, 1.15); if (fine) for (let x = -10.6; x < 10.8; x += 1.45) figures(s, rng, x, x + 0.1, 17.05, Math.max(0.7, (1 - Math.abs(x) / 12.6) * 4.6), row + 0.72, 9);
    s.as('stone', 16.9, 9, 1.5); pediment(s, half + 0.75, 16.9, 22.3, row - 0.2, row + 0.7, 0.75, 0.6); s.as('copper', 16, 9, 0.5).gable(half + 1.4, 16.9, 22.65, 10.6, row + 0.6);
    // three figures on the gable
    for (const [x, y, h] of fine ? [[0, 22.7, 3.4], [-12.4, 17.6, 3], [12.4, 17.6, 3]] : [[0, 22.7, 3.4]]) { const k = s.count; s.as('stone', 17, 9, 0.8).slab(0.62, 0.62, y - 0.9, y); s.as('relief', y - 1, 5, 0.75); const b = s.count; statue(s, rng, h, fine); face(s, b, 0, 0, 0, 0, y); face(s, k, 0, row + 0.55, x); }
    face(s, from, w);
  }
  { // eighteen columns, made once
    const at = [0, QUARTER, Math.PI].flatMap((w) => cols.map((a): Row => [Math.sin(w) * row + Math.cos(w) * a, Math.cos(w) * row - Math.sin(w) * a])), a = s.mark();
    s.as('shaft', floor, 7, 2); corinthian(s, r, floor, top, fine, at[0][0], at[0][1]); const b = s.mark(); for (const [x, z] of at.slice(1)) s.again(a, b, x - at[0][0], 0, z - at[0][1]);
  }
  s.as('stone', top - 1, 5, 2.2); cross(half + 0.5, row + 0.78, top, top + 0.75); cross(half + 0.58, row + 0.86, top + 0.75, top + 0.95); cross(half + 0.45, row + 0.72, top + 0.95, top + 1.65);
  s.as('green', top - 1, 5, 2.4); cross(half + 0.75, row + 1, top + 1.65, top + 1.95); s.as('stone', top, 5, 2.6); cross(half + 1.1, row + 1.35, top + 1.95, top + 2.3); cross(half + 1.25, row + 1.5, top + 2.3, 16.9);

  // ---------------------------------------------------------------- the two storeys above it
  s.as('stone', 16.9, 4, 1.6).slab(13, 13, 16.9, 19.3).slab(13.3, 13.3, 19.3, 19.65);
  s.as('stone', 19.6, 5, 4.2).slab(11.2, 11.2, 19.6, 23.7).slab(11.35, 11.35, 19.65, 20.2); s.as('green', 19.6, 6, 4).slab(11.4, 11.4, 23.7, 23.95); s.as('stone', 19.6, 6, 3.6).slab(11.75, 11.75, 23.95, 24.35);
  for (const w of [0, QUARTER, Math.PI, -QUARTER]) {
    const from = s.count; for (const x of [-9.3, 9.3]) { const k = s.count; s.as('lamp', 1, 1, 1.5); oculus(s, 0.72, 21.8, 0.03, fine ? 18 : 8); s.as('stone', 19.6, 5, 4.6); hoop(s, 0.72, 21.8, 0, 0.3, 0.22, fine ? 18 : 8); face(s, k, 0, 11.2, x); }
    face(s, from, w);
  }
  for (const w of [0.5, 1.5, 2.5, 3.5].map((k) => k * QUARTER)) {
    // on every corner somebody who stands, and above them a group that sits
    let from = s.count; s.as('stone', 19, 4, 1.4).slab(0.8, 0.8, 19.6, 20.5); s.as('relief', 19, 6, 0.7); const b = s.count; statue(s, rng, 3.7, fine); face(s, b, 0, 0, 0, 0, 20.5); face(s, from, w, 17.1);
    from = s.count; s.as('stone', 24, 4, 1.4).slab(1.5, 1, 24.3, 24.9); s.as('relief', 24, 6, 0.75);
    for (const [x, z, h, turn] of fine ? [[0, 0.1, 3.3, 0], [-1.25, -0.2, 2.7, -0.7], [1.25, -0.2, 2.7, 0.7]] : [[0, 0, 3.2, 0]]) { const k = s.count; seated(s, rng, h, fine); face(s, k, turn, 0, x, z, 24.9); }
    face(s, from, w, 13.1);
  }

  // ---------------------------------------------------------------- the ring of twelve free columns
  s.as('stone', 24.3, 5, 3.2); lathe([[9.75, 24.3], [9.75, 25], [9.4, 25.15], [9.4, 29], [9.6, 29.1], [9.75, 29.4], [9.75, 29.9], [6, 29.9]]);
  round(12, 0.5, (_, w) => { const k = s.count; s.as('stone', 24.3, 5, 3.4).box(-0.72, 25.2, 0, 0.72, 28.95, 0.16); face(s, k, w, 9.38); });
  { const R = 8.35, a = s.mark(), put = (w: number): Row => [Math.sin(w) * R, Math.cos(w) * R], [x0, z0] = put(TAU / 24); s.as('shaft', 29.9, 7, 3.2); corinthian(s, 0.72, 29.9, 41.6, false, x0, z0, fine ? 12 : 6); const b = s.mark(); round(12, 0.5, (i, w) => { if (i) { const [x, z] = put(w); s.again(a, b, x - x0, 0, z - z0); } }); }
  s.as('stone', 29.9, 7, 4.4); lathe([[7.15, 29.9], [7.15, 30.7], [6.9, 30.8], [6.9, 40.4], [7.1, 40.5], [7.1, 41.6]]);
  round(12, 0, (i, w) => {
    const from = s.count;
    if (i % 2) { // somebody in a niche
      s.as('relief', 29.9, 6, 1.4); glass(s, 0.85, 31.4, 36, 0.05, arc); s.as('stone', 29.9, 7, 5); frame(s, 0.85, 31.4, 36, 0, 0.24, 0.24, arc); s.box(-0.8, 31, 0, 0.8, 31.4, 0.62);
      if (fine) { s.as('stone', 29.9, 7, 2.6); const k = s.count; statue(s, rng, 3.3, false, false); face(s, k, 0, 0.32, 0, 0, 31.4); }
    } else { s.as('lamp', 1, 1, 1.5); glass(s, 0.85, 30.9, 36, 0.05, arc); s.as('stone', 29.9, 7, 5); frame(s, 0.85, 30.9, 36, 0, 0.28, 0.26, arc); s.box(-1.3, 36.4, 0, 1.3, 36.65, 0.4); }
    s.as('stone', 29.9, 9, 4.6).box(-1.15, 37.3, 0, 1.15, 39.5, 0.14); if (fine) { s.as('stone', 29.9, 9, 3); figures(s, rng, -0.8, 0.9, 37.45, 1.8, 0.16, 0.55); }
    face(s, from, w, 6.88);
  });
  s.as('white', 0, 1, 1.1); round(12, 0, (_, w) => { const k = s.count; s.box(-0.14, 41.5, -0.14, 0.14, 41.58, 0.14); face(s, k, w, 7.75); });
  s.as('stone', 40, 4, 4); lathe([[6.9, 41.6], [9.1, 41.6], [9.1, 42.2], [9.2, 42.2], [9.2, 42.85]]); s.as('green', 40, 4, 4); lathe([[9.2, 42.85], [9.32, 42.85], [9.32, 43.1]]); s.as('stone', 40, 5, 4.2); lathe([[9.32, 43.1], [9.8, 43.2], [9.8, 43.5], [9.95, 43.6], [9.95, 43.9], [7, 43.9]]);

  // ---------------------------------------------------------------- balustrade with vases, the upper drum with round windows
  s.as('stone', 43.5, 3, 3.6); lathe([[9.3, 43.9], [9.65, 43.9], [9.65, 44.25], [9.3, 44.25]]); lathe([[9.3, 45.35], [9.7, 45.35], [9.7, 45.65], [9.3, 45.65], [9.3, 45.35]]);
  { const n = fine ? 72 : 24, a = s.mark(); s.lathe([[0.09, 44.2], [0.15, 44.6], [0.07, 45], [0.12, 45.4]], fine ? 6 : 4, 0, 9.48); const b = s.mark(); round(n, 0, (i, w) => { if (i) s.again(a, b, Math.sin(w) * 9.48, 0, Math.cos(w) * 9.48 - 9.48); }); }
  round(12, 0.5, (_, w) => { const k = s.count; s.as('stone', 43.5, 3, 2.4).slab(0.34, 0.34, 43.9, 45.85); s.as('relief', 43.5, 4, 1.1).lathe([[0.18, 45.85], [0.1, 46.05], [0.34, 46.5], [0.42, 46.9], [0.26, 47.1], [0.32, 47.3], [0.05, 47.6]], fine ? 10 : 6); face(s, k, w, 9.48); });
  s.as('stone', 44, 6, 4.6); lathe([[7.6, 43.9], [7.6, 45], [7.2, 45.15], [7.2, 51.5], [7.35, 51.6], [7.35, 51.9]]); s.as('green', 44, 7, 4); lathe([[7.35, 51.9], [7.5, 51.9], [7.5, 52.15]]); s.as('stone', 44, 7, 4); lathe([[7.5, 52.15], [7.95, 52.3], [7.95, 52.75], [6, 52.95]]);
  round(12, 0, (_, w) => { const k = s.count; s.as('lamp', 1, 1, 1.7); oculus(s, 0.78, 48.7, 0.05, fine ? 20 : 8); s.as('stone', 44, 6, 5.4); hoop(s, 0.78, 48.7, 0, 0.34, 0.24, fine ? 20 : 8); s.box(-0.95, 46, 0, 0.95, 47.1, 0.1); face(s, k, w, 7.17); });
  round(12, 0.5, (_, w) => { const k = s.count; s.as('stone', 44, 6, 4.6).box(-0.45, 45.2, 0, 0.45, 51.5, 0.18).box(-0.55, 50.8, 0, 0.55, 51.5, 0.26); face(s, k, w, 7.17); });
  round(12, 0.5, (_, w) => { const k = s.count; s.as('stone', 52, 3, 2.4).slab(0.3, 0.3, 52.8, 53.5).lathe([[0.26, 53.5], [0.13, 54.8], [0.02, 55]], 4); s.as('gold', 0, 1, 0.8).lathe([[0.02, 54.75], [0.17, 54.95], [0.02, 55.18]], fine ? 8 : 5); face(s, k, w, 7.15); });

  // ---------------------------------------------------------------- the dome of copper with twelve pairs of ribs, and what carries the figure
  const curve = (u: number, o = 0): Row => [1.25 + (4.9 + o) * Math.cos(u) ** 0.92, 53.7 + (8.4 + o) * Math.sin(u)], up = fine ? 14 : 7;
  s.as('stone', 52, 3, 2); lathe([[6.6, 52.8], [6.6, 53.3], [6.3, 53.4], [6.3, 53.7], [5, 53.7]]);
  s.as('copper', 53, 7, 1.2).lathe(Array.from({ length: up + 1 }, (_, j) => curve((j / up) * 1.55)), seg);
  round(12, 0.5, (_, w) => { for (const e of [-1, 1]) s.sheet(3, up, false, (i, j, o) => { const [q, y] = curve((j / up) * 1.55, i % 3 ? 0.13 : -0.02), a = w + e * 0.058 + (i < 2 ? 1 : -1) * 0.028; o.x = Math.sin(a) * q; o.z = Math.cos(a) * q; o.y = y; o.s = a * 6; o.t = y; }); });
  s.as('gold', 0, 1, 0.75); round(12, 0, (_, w) => { const [q] = curve(0.62), k = s.count; s.lathe([[0.42, 0.02], [0.3, 0.12], [0.16, 0.08], [0.02, 0.2]], fine ? 10 : 6, 0, 0, fine ? (i, j) => (j < 2 && i % 2 ? 0.16 : 0) : undefined); stud(s, k, w, q, 53.7 + 8.4 * Math.sin(0.62), 1.05); });
  s.as('stone', 60, 4, 2.4); lathe([[1.5, 61.9], [1.6, 62.2], [1.25, 62.4], [1.1, 63.5], [1.4, 63.7], [1.4, 64], [0.3, 64.2]], fine ? 24 : 10);
  return s.done();
}

/** The gilded figure on the lantern, 5.8 m: on the French tower her raised hand holds the palm, on the German one it lies at her shoulder. */
export function crown(fine: boolean, raised: boolean): BufferGeometry {
  const s = new Shape(); s.as('gold', 0, 1, 1.15); statue(s, new Rng(raised ? 4 : 9), raised ? 4.4 : 5, fine, raised);
  if (!raised) s.body([[0.42, 2.7, 0.55, 0.05, 0.05], [0.62, 4, 0.3, 0.1, 0.07], [0.72, 5, -0.05, 0.16, 0.06], [0.62, 5.75, -0.4, 0.03, 0.03]], 6);
  s.move(0, new Matrix4().makeRotationY(QUARTER).setPosition(0, 64.15, 0));
  return s.done();
}
