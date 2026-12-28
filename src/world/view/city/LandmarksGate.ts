import { type BufferGeometry, Matrix4 } from 'three';
import { Rng } from '@/utils/random';
import { GATE_PLAN } from '../../city/places';
import { quadriga } from './LandmarksQuadriga';
import { Shape } from './LandmarksShape';

const m = new Matrix4(), t = new Matrix4();
type Row = readonly [number, number];

/** A fluted column that gets thinner towards its top, with the ring under it and the capital above it, but without the square plates. */
export function column(s: Shape, r: number, y0: number, y1: number, flutes: number, parts: number, x: number, z: number) {
  const h = y1 - y0, top = r * 0.82, seg = flutes * parts, foot = y0 + r * 0.34, neck = y1 - r * 0.62, q = r * 0.1, round = Math.max(9, Math.round(seg / 4)), big = parts > 2;
  const rows: Row[] = big ? [[r * 0.99, foot], [r * 0.985, foot + h * 0.012], [r * 0.98, foot + h * 0.016], [r * 0.93, y0 + h * 0.5], [top * 1.01, neck - h * 0.02], [top, neck - h * 0.016], [top, neck]] : [[r * 0.99, foot], [r * 0.93, y0 + h * 0.5], [top, neck]], dip = big ? [0, 0.085, 0.115, 0.085] : [0, 0.1];
  s.lathe(rows, seg, x, z, (i, j) => (big && (j < 2 || j > 4) ? 0 : dip[i % parts]));
  s.lathe(big ? [[r * 1.12, y0], [r * 1.19, y0 + q * 0.6], [r * 1.19, y0 + q * 1.4], [r * 1.09, y0 + q * 2], [r * 1.02, y0 + q * 2.1], [r * 1.07, y0 + q * 2.8], [r, foot + q * 0.2]] : [[r * 1.18, y0], [r * 1.18, y0 + q * 1.8], [r, foot + q * 0.2]], round, x, z);
  s.lathe(big ? [[top, neck], [top * 1.06, neck + q * 0.5], [top * 1.06, neck + q], [top, neck + q * 1.2], [top, neck + q * 2.6], [top * 1.08, neck + q * 2.8], [top * 1.36, neck + q * 5], [top * 1.4, neck + q * 6.2]] : [[top, neck], [top * 1.04, neck + q * 2.2], [top * 1.4, neck + q * 5], [top * 1.4, neck + q * 6.2]], round, x, z);
}

/** People in relief: only what comes out of the wall. They stand on y0 in front of z and look to the side it is on. */
export function figures(s: Shape, rng: Rng, from: number, to: number, y0: number, high: number, z: number, step: number) {
  const out = Math.sign(z);
  for (let x = from; x < to; x += step * rng.range(0.8, 1.2)) {
    const h = high * rng.range(0.82, 1), w = h * 0.13, lean = rng.range(-0.12, 0.12) * h, arm = rng.range(0.35, 0.95), e = rng.chance(0.5) ? -1 : 1;
    s.body([[x - lean * 0.4, y0, z, w * 1.15, w * 0.6], [x + lean * 0.2, y0 + h * 0.42, z, w * 0.95, w * 0.75], [x + lean * 0.6, y0 + h * 0.57, z, w * 0.72, w * 0.7], [x + lean, y0 + h * 0.74, z, w * 1.12, w * 0.75], [x + lean, y0 + h * 0.81, z, w * 0.4, w * 0.5]], 6);
    s.body([[x + lean, y0 + h * 0.82, z + out * w * 0.3, w * 0.35, w * 0.4], [x + lean, y0 + h * 0.9, z + out * w * 0.4, w * 0.62, w * 0.66], [x + lean, y0 + h * 0.98, z + out * w * 0.3, w * 0.35, w * 0.4]], 5);
    s.body([[x + lean + e * w, y0 + h * 0.73, z, w * 0.32, w * 0.3], [x + lean + e * w * 2.6, y0 + h * arm, z + out * w * 0.5, w * 0.24, w * 0.24]], 4);
  }
}

/** A line of light round a box, just outside of it. */
function ring(s: Shape, w: number, d: number, y: number, h: number, x = 0, z = 0) { const o = 0.05; s.slab(w + o, o, y, y + h, x, z + d).slab(w + o, o, y, y + h, x, z - d).slab(o, d - o, y, y + h, x + w, z).slab(o, d - o, y, y + h, x - w, z); }

/** The Brandenburg Gate with its two houses and the Quadriga, its front to +z, its middle at x = z = 0 and its height that of the world. */
export function gate(fine: boolean): BufferGeometry {
  const s = new Shape(), { across, row, plinth, wall, y: [, low, under], steps, house, roofs, under: eaves, small, posts } = GATE_PLAN, rng = new Rng(1791);
  const GROUND = 0.9, FAR = 8.5;

  // ---------------------------------------------------------------- columns, walls and passages
  let from = s.mark();
  s.as('shaft', GROUND, FAR, 4.6); column(s, 0.88, low, under - 0.32, fine ? 20 : 10, fine ? 4 : 2, across[0], row);
  s.as('stone', GROUND, FAR, 4.4).slab(plinth, plinth, 0.3, low, across[0], row).slab(1.02, 1.02, under - 0.32, under, across[0], row);
  let to = s.mark();
  for (const z of [row, -row]) for (const x of across) if (x !== across[0] || z < 0) s.again(from, to, x - across[0], 0, z - row);
  for (const x of across) {
    s.as('stone', GROUND, FAR, 6).slab(wall.w, wall.d, 0.3, under, x).slab(wall.w + 0.09, wall.d + 0.04, 0.3, 1.75, x).slab(wall.w + 0.08, wall.d + 0.04, 12.9, 13.25, x);
    for (const e of [-1, 1]) if (Math.abs(x + e) < 15.5) {
      // a framed field in the wall of every passage, with a relief above it
      const at = x + e * (wall.w + 0.02);
      s.as('relief', GROUND, FAR, 6).slab(0.05, 2.6, 9.6, 11.9, at);
      if (fine) { const f = s.count; s.as('relief', GROUND, FAR, 8); figures(s, rng, -2.2, 2.3, 9.68, 2.05, 0.05, 0.85); s.move(f, m.makeRotationY((e * Math.PI) / 2).premultiply(t.makeTranslation(at + e * 0.03, 0, 0))); }
      s.as('stone', GROUND, FAR, 5);
      for (const [d, y0, y1, z] of [[2.75, 9.4, 9.62, 0], [2.75, 11.9, 12.12, 0], [0.1, 9.6, 11.9, 2.65], [0.1, 9.6, 11.9, -2.65], [2.3, 2.6, 2.75, 0], [2.3, 8.55, 8.7, 0], [0.08, 2.6, 8.7, 2.22], [0.08, 2.6, 8.7, -2.22]]) s.slab(0.09, d, y0, y1, at, z);
    }
  }
  for (let i = 1; i < 6; i++) {
    const x = (across[i - 1] + across[i]) / 2, w = (across[i] - across[i - 1]) / 2 - wall.w;
    s.as('stone', GROUND, FAR * 1.4, 3.6); for (const z of [-3.55, -1.2, 1.2, 3.55]) s.slab(w, 0.22, under - 0.35, under, x, z);
    s.as('lamp', 0, 1, 1.2); for (const z of [-2.35, 0, 2.35]) s.slab(w * 0.42, 0.07, under - 0.14, under - 0.06, x, z);
  }

  // ---------------------------------------------------------------- beam, frieze and cornice
  s.as('stone', 12, 6, 3).slab(15.98, 5.52, under, 15.05).slab(16.05, 5.6, 15.05, 15.7).slab(16.18, 5.74, 15.7, 15.84);
  s.as('relief', 13, 6, 2.6).slab(15.95, 5.5, 15.84, 17.3);
  const beats: number[] = [], sides = Array.from({ length: 7 }, (_, k) => (k - 3) * 1.573);
  for (let i = 0; i < 5; i++) { const n = i === 2 ? 5 : 4; for (let k = 0; k < n; k++) beats.push(across[i] + ((across[i + 1] - across[i]) * k) / n); } beats.push(across[5]);
  s.as('stone', 13, 6, 3.2);
  const bar = (x: number, z: number, w: number, d: number, y0: number, y1: number) => { s.slab(w, d, y0, y1, x, z); };
  for (const e of [-1, 1]) {
    for (const x of beats) { for (const k of fine ? [-0.27, 0, 0.27] : [0]) bar(x + k, e * 5.55, fine ? 0.095 : 0.36, 0.1, 15.84, 17.08); bar(x, e * 5.56, 0.39, 0.12, 17.06, 17.3); if (fine) { bar(x, e * 5.68, 0.37, 0.07, 15.6, 15.7); bar(x, e * 5.92, 0.36, 0.24, 17.5, 17.62); } }
    for (const z of sides) { for (const k of fine ? [-0.27, 0, 0.27] : [0]) bar(e * 16, z + k, 0.1, fine ? 0.095 : 0.36, 15.84, 17.08); bar(e * 16.01, z, 0.12, 0.39, 17.06, 17.3); }
  }
  if (fine) { s.as('relief', 9, 8, 3.4); for (const e of [-1, 1]) for (let i = 1; i < beats.length; i++) figures(s, rng, beats[i - 1] + 0.58, beats[i] - 0.45, 15.9, 1.1, e * 5.52, 0.42); }
  s.as('stone', 13, 6, 3).slab(16.12, 5.68, 17.3, 17.52).slab(16.7, 6.24, 17.62, 17.98).slab(16.86, 6.4, 17.98, 18.14).slab(16.3, 5.86, 17.5, 17.64);

  // ---------------------------------------------------------------- attica with steps, and what is on it
  s.as('stone', 18.1, 3.2, 3).slab(15.4, 5.15, 18.1, 18.5).slab(15, 4.8, 18.5, 20.3).slab(15.3, 5.1, 20.3, 20.62);
  for (const e of [-1, 1]) {
    s.as('stone', 18.3, 3, 3.6).slab(8.4, 0.12, 18.5, 20.3, 0, e * 4.86);
    for (const x of [-11.8, 11.8]) s.slab(2.6, 0.07, 18.85, 20.0, x, e * 4.83);
    s.as('relief', 18.3, 3, 3).slab(7.7, 0.03, 18.68, 20.16, 0, e * 4.99);
    if (fine) { s.as('relief', 18.3, 3, 4.6); figures(s, rng, -7.3, 7.4, 18.72, 1.38, e * 5.02, 0.52); }
  }
  s.as('stone', 20.4, 1.6, 2.6).slab(10.4, 4.6, 20.62, 20.92).slab(8.4, 4.2, 20.92, 21.22).slab(5.1, 3.7, 21.22, 21.75).slab(4.85, 3.5, 21.75, 21.95);
  const chariot = s.count; s.as('copper', 21, 5, 4); quadriga(s, fine); s.move(chariot, m.makeScale(1.08, 1.08, 1.08).premultiply(t.makeTranslation(0, 21.95, 0.1)));

  // ---------------------------------------------------------------- the houses to the left and to the right
  for (const e of [-1, 1]) {
    for (const [w, d, x, z, h] of steps) s.as('stone', 0.9, 3, 1).slab(w, d, 0.2, h, e * x, z);
    s.as('stone', 1.4, 4.5, 4).slab(house[0], house[1], 1.4, eaves, e * house[2], house[3]).slab(house[0] + 0.08, house[1] + 0.08, 1.4, 2.1, e * house[2], house[3]);
    s.as('lamp', 1, 1, 0.9);
    for (const z of [9.6, 12.7, 15.8, 18.9]) s.slab(house[0] + 0.03, 0.55, 3.1, 6.6, e * house[2], z);
    s.slab(0.85, 0.05, 1.4, 5.9, e * house[2], house[3] + house[1]); s.slab(0.4, 0.05, 3.1, 5.9, e * house[2] - 2, house[3] + house[1]); s.slab(0.4, 0.05, 3.1, 5.9, e * house[2] + 2, house[3] + house[1]);
    from = s.mark();
    s.as('shaft', 1.4, 3.6, 2.9); column(s, small * 0.96, 1.4, eaves - 0.18, fine ? 14 : 7, 2, e * posts[0][0], posts[0][1]); s.as('stone', 1.4, 3.6, 2.9).slab(0.52, 0.52, eaves - 0.18, eaves, e * posts[0][0], posts[0][1]);
    to = s.mark();
    for (const [x, z] of posts.slice(1)) s.again(from, to, e * (x - posts[0][0]), 0, z - posts[0][1]);
    for (const [w, d, x, z] of roofs) {
      s.as('stone', 7, 4, 1.9).slab(w, d, eaves, 9.7, e * x, z).as('relief', 7, 4, 1.8).slab(w - 0.05, d - 0.05, 9.7, 10.25, e * x, z).as('stone', 7, 4, 2).slab(w + 0.3, d + 0.3, 10.25, 10.52, e * x, z);
      s.as('lamp', 0, 1, 1); for (let k = -1; k < 2; k++) s.slab(0.3, 0.3, eaves - 0.05, eaves + 0.02, e * x + (d > w ? -4.1 : k * 5.2), z + (d > w ? k * 5.6 : 0)); // between columns and wall, or under the hall
    }
    s.as('stone', 7, 4, 2.2); for (let k = 0; k < 11; k++) s.slab(0.17, 0.05, 9.7, 10.25, e * 25.6 - 4.9 + k * 0.98, 23); for (let k = 0; k < 19; k++) s.slab(0.05, 0.17, 9.7, 10.25, e * (25.6 - 5.2), 5.3 + k * 0.98);
    // roofs: one to the square with a gable, one across behind it
    s.as('roof').gable(5.5, 10.52, 11.95, 5, 23.3, e * 25.6);
    const across2 = s.count; s.gable(5.35, 10.52, 11.8, -8.3, 8.3); s.move(across2, m.makeRotationY(Math.PI / 2).premultiply(t.makeTranslation(e * 24.3, 0, 0)));
    s.as('relief', 9, 3, 3.4).quad([e * 25.6 - 5, 10.52, 23.34], [e * 25.6 + 5, 10.52, 23.34], [e * 25.6, 11.82, 23.34], [e * 25.6, 11.82, 23.34]);
    s.as('stone', 9, 3, 3); for (const k of [-1, 1]) { const edge = s.count; s.slab(2.92, 0.16, 0, 0.17, 0, 0); s.move(edge, m.makeRotationZ(-k * Math.atan2(1.43, 5.5)).premultiply(t.makeTranslation(e * 25.6 + k * 2.76, 11.2, 23.42))); }
    s.as('line', 0, 1, 0.55); ring(s, 5.52, 9.3, 10.33, 0.05, e * 25.6, 14);
  }

  // ---------------------------------------------------------------- lines of light: along the beam, and up in two flutes of every column
  s.as('line', 0, 1, 1); ring(s, 16.18, 5.74, 15.73, 0.07); ring(s, 16.86, 6.4, 18.02, 0.07); ring(s, 15.3, 5.1, 20.45, 0.05);
  // they follow the swelling of the shaft, just in front of the bottom of the flute
  const flute = fine ? 0.471 : 0.314, bend = [[0.865, 1.8], [0.818, 7.64], [0.73, 13.2]].map(([r, y]) => [r * (fine ? 0.885 : 0.9) + 0.02, y]);
  for (const x of across) for (const z of [row, -row]) for (const w of [flute, Math.PI - flute]) {
    const c = Math.cos(w), d = Math.sin(w) * Math.sign(z);
    s.sheet(1, 2, false, (i, j, o) => { const [r, y] = bend[j], k = i ? 0.035 : -0.035; o.x = x + c * r - d * k; o.y = o.s = y; o.z = z + d * r + c * k; });
  }
  return s.done();
}
