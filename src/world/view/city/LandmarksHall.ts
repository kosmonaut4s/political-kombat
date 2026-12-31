import { type BufferGeometry, Matrix4 } from 'three';
import { Rng } from '@/utils/random';
import { HALL_PLAN } from '../../city/places';
import { bays, face, frame, glass, outline, pediment, ridge, sharp, statue, sweep } from './LandmarksClassic';
import { figures } from './LandmarksGate';
import { horse } from './LandmarksQuadriga';
import { Shape } from './LandmarksShape';

const QUARTER = Math.PI / 2, m = new Matrix4(), t = new Matrix4();

/** A lion that looks to +z, 2.4 m high; with an eagle's head and wings it is a griffin. */
function beast(s: Shape, seg: number, griffin: boolean) {
  s.body([[0, 1.3, -1.25, 0.26, 0.3], [0, 1.32, -0.85, 0.4, 0.46], [0, 1.26, 0, 0.36, 0.42], [0, 1.38, 0.6, 0.43, 0.56], [0, 1.68, 0.98, 0.36, 0.5], [0, 2, 1.2, 0.22, 0.3]], seg);
  if (griffin) s.body([[0, 1.95, 1.05, 0.2, 0.26], [0, 2.3, 1.25, 0.23, 0.27], [0, 2.32, 1.5, 0.17, 0.2], [0, 2.22, 1.72, 0.08, 0.12], [0, 2.02, 1.8, 0.02, 0.03]], seg); else s.body([[0, 1.95, 0.88, 0.3, 0.34], [0, 2.05, 1.12, 0.5, 0.56], [0, 2.08, 1.36, 0.38, 0.42], [0, 2, 1.62, 0.21, 0.22], [0, 1.94, 1.82, 0.14, 0.13], [0, 1.92, 1.88, 0.05, 0.05]], seg);
  for (const x of [-0.26, 0.26]) for (const z of [-0.95, 0.72]) s.body([[x, 1.35, z, 0.17, 0.28], [x, 0.75, z - 0.06, 0.12, 0.15], [x, 0.14, z, 0.1, 0.11], [x, 0.09, z + 0.14, 0.14, 0.09], [x, 0.05, z + 0.3, 0.06, 0.05]], 6);
  s.body([[0, 1.45, -1.2, 0.07, 0.07], [0.1, 1.2, -1.6, 0.06, 0.06], [0.22, 1.5, -1.9, 0.05, 0.05], [0.24, 1.85, -1.8, 0.11, 0.11], [0.22, 2, -1.7, 0.02, 0.02]], 5);
}
/** Two open wings that start at the shoulders, `k` times 1.7 m long. */
function wings(s: Shape, many: number, y: number, z: number, k: number) {
  for (const e of [-1, 1]) for (let i = 0; i < many; i++) { const u = i / (many - 1), l = (1.05 + 0.75 * Math.sin(u * 2.4)) * k, a = 0.35 + u * 1.15, w = (1.1 * k) / many, x = e * (0.3 + 0.3 * u); s.body([[x, y, z - 0.2 * u, w, 0.06], [x + e * Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.55, z - 0.25 - 0.3 * u, w * 1.25, 0.05], [x + e * Math.cos(a) * l, y + Math.sin(a) * l, z - 0.5 - 0.45 * u, w * 0.4, 0.02]], 5); }
}
/** A fluted Ionic column: the scrolls lie to the left and the right, their ends look to +z. */
function ionic(s: Shape, r: number, y0: number, y1: number, fine: boolean, x: number, z: number) {
  const row = (l: readonly (readonly [number, number])[]) => l.map(([a, b]) => [a * r, b] as const), n = fine ? 48 : 10;
  s.slab(1.35 * r, 1.35 * r, y0, y0 + 0.22, x, z).lathe(row([[1.32, y0 + 0.22], [1.38, y0 + 0.34], [1.28, y0 + 0.45], [1.1, y0 + 0.5], [1.12, y0 + 0.58], [1.22, y0 + 0.66], [1.16, y0 + 0.76], [1.01, y0 + 0.8]]), fine ? 20 : 8, x, z);
  s.lathe(row([[1, y0 + 0.8], [1, y0 + 1], [0.97, (y0 + y1) / 2], [0.86, y1 - 0.95], [0.86, y1 - 0.8], [1.02, y1 - 0.6]]), n, x, z, fine ? (i, j) => (i % 2 && j > 0 && j < 4 ? 0.055 : 0) : undefined);
  const from = s.count, k = 0.5 * r; for (const e of [-1, 1]) { const a = s.count; s.lathe(fine ? [[0.02, 1.05 * r], [0.3 * k, 1.05 * r], [0.34 * k, 0.95 * r], [0.5 * k, 0.95 * r], [0.54 * k, 1.04 * r], [0.7 * k, 1.04 * r], [0.74 * k, 0.95 * r], [0.84 * k, 0.95 * r], [0.88 * k, 1.04 * r], [k, 1.02 * r], [0.72 * k, 0], [k, -1.02 * r], [0.02, -1.02 * r]].map(([q, w]) => [q, -w] as const) : [[0.02, -r], [k, -r], [k, r], [0.02, r]], fine ? 18 : 8); lay(s, a, e * 0.98 * r, y1 - 0.56); }
  s.box(-0.98 * r, y1 - 0.62, -0.95 * r, 0.98 * r, y1 - 0.16, 0.95 * r).slab(1.2 * r, 1.12 * r, y1 - 0.16, y1); face(s, from, 0, 0, x, z);
}
/** What was turned upright now lies along z, its lower end in front. */
function lay(s: Shape, from: number, x: number, y: number) { s.move(from, m.makeTranslation(x, y, 0).multiply(t.makeRotationX(-QUARTER))); }

/** The concert hall between the two towers, built 1818 to 1821 by Karl Friedrich Schinkel. Its front looks to +x; the measures are those of the official data and of a photograph. */
export function hall(fine: boolean): BufferGeometry {
  const s = new Shape(), rng = new Rng(1821), { floor, half, from: x0, steps, rise, tread, side, out, row, r, cols, top } = HALL_PLAN, W = 2.58;
  const front = (f: () => void, w = QUARTER, back = 0) => { const k = s.count; f(); face(s, k, w, back, 0, -0.25); };
  // ---------------------------------------------------------------- the lower house: a base, then two storeys of narrow pillars with nothing but windows between them
  const way = outline([[25, -22.9], [25, 22.9], [15.3, 22.9], [15.3, 38.5], [-22, 38.5], [-22, 14.8], [-25.5, 14.8], [-25.5, -15.3], [-22, -15.3], [-22, -39], [15.3, -39], [15.3, -22.9]]);
  s.as('stone', 0.7, 3.5, 1.5); sweep(s, way, sharp([[0.4, 0], [0.4, 1.5], [0.24, 1.7], [0.1, 1.7], [0.1, 4.25], [0.34, 4.4], [0.34, 4.8], [0, 4.9]]));
  s.as('stone', 4.8, 7, 2.1); sweep(s, way, sharp([[0, 4.9], [0, 5.6], [0.14, 5.65], [0.14, 5.9], [0, 5.95], [0, 11.35], [0.16, 11.4], [0.16, 11.9], [0, 11.95], [0, top], [0.16, top], [0.16, 17.6], [0.1, 17.6], [0.1, 18.7]]));
  s.as('green', 12, 6, 1.5); sweep(s, way, sharp([[0.1, 18.7], [0.34, 18.7], [0.34, 19]])); s.as('stone', 12, 6, 1.8); sweep(s, way, sharp([[0.34, 19], [0.8, 19.15], [0.8, 19.5], [0.98, 19.65], [0.98, 19.9], [0.1, 20], [0.1, 20.8], [-0.5, 20.8], [-0.5, 19.9]]));
  bays(s, way, W, (_, x, z) => {
    const door = x > 24.5 && Math.abs(z + 0.25) < 13.2, pane = (w: number, a: number, b: number, light: number, foot: number) => { s.as('lamp', 1, 1, light); glass(s, w, a, b, 0.04); if (fine) { s.as('stone', foot, 7, 2.4); frame(s, w, a, b, 0, 0.16, 0.14); } };
    if (door) pane(0.86, floor, 9.8, 0.75, 4.8); else { pane(0.62, 2.2, 3.9, 0.12 + 0.4 * rng.next(), 0.7); pane(0.82, 6.3, 11, 0.2 + 0.6 * rng.next(), 4.8); }
    pane(0.82, 12.2, 16.3, 0.2 + 0.6 * rng.next(), 4.8);
  }, () => { s.as('stone', 4.8, 7, 2.5).box(-0.34, 4.9, 0, 0.34, top - 0.5, 0.3); if (fine) s.box(-0.42, top - 0.5, 0, 0.42, top, 0.4).box(-0.42, 4.9, 0, 0.42, 5.4, 0.38); });

  // ---------------------------------------------------------------- the wings with their gables, the flat corners beside the porch
  for (const e of [-1, 1]) {
    const k = s.count, end = e > 0 ? 38.5 : 39; s.as('copper', 20, 5, 0.5).gable(18.9, 19.9, 24.6, 14, end); ridge(s, 24.6, 14.9, end, 1.2); s.as('stone', 20, 5, 1.5); pediment(s, 18.6, 19.9, 24.3, end - 1.4, end + 0.1, 0.9, 0.5);
    if (fine) { s.as('stone', 20, 6, 1.3); for (let x = -15; x < 15.2; x += 1.6) figures(s, rng, x, x + 0.1, 20.1, Math.max(0.6, (1 - Math.abs(x) / 18.6) * 3.6), end + 0.14, 9); }
    s.as('relief', 20, 6, 0.8); for (const [x, y, h] of [[0, 24.9, 2.8], [-18.2, 20.8, 2.4], [18.2, 20.8, 2.4]]) { const b = s.count; s.somebody(rng.chance(0.4) ? 'faith' : 'muse', h); face(s, b, 0, end - 0.6, x, 0, y); } face(s, k, e > 0 ? 0 : Math.PI, 0, -3.35);
    s.as('copper', 20, 5, 0.4).box(15, 19.9, e > 0 ? 14.9 : -22.6, 24.7, 20.4, e > 0 ? 22.6 : -14.9);
  }

  // ---------------------------------------------------------------- the great hall rises out of the middle
  const high = outline([[25, -15.3], [25, 14.8], [-25.5, 14.8], [-25.5, -15.3]]);
  s.as('stone', 20, 6, 2.3); sweep(s, high, sharp([[0, 19.9], [0, 21.5], [0.2, 21.6], [0.2, 22], [0, 22.1], [0, 27], [0.14, 27], [0.14, 27.7]])); s.as('green', 20, 7, 2); sweep(s, high, sharp([[0.14, 27.7], [0.38, 27.7], [0.38, 28]])); s.as('stone', 20, 7, 2.2); sweep(s, high, sharp([[0.38, 28], [0.85, 28.15], [0.85, 28.6], [1, 28.75], [1, 29.1], [0, 29.3]]));
  bays(s, high, W, () => { s.as('lamp', 1, 1, 0.3 + 0.6 * rng.next()); glass(s, 0.8, 22.4, 26.5, 0.04); if (fine) { s.as('stone', 20, 7, 2.8); frame(s, 0.8, 22.4, 26.5, 0, 0.16, 0.14); } }, () => { s.as('stone', 20, 7, 2.8).box(-0.36, 22.1, 0, 0.36, 26.6, 0.3).box(-0.44, 26.6, 0, 0.44, 27, 0.4); });
  front(() => { s.as('copper', 28, 6, 0.6).gable(16, 29.2, 33.2, -25.6, 25.1); ridge(s, 33.2, -23, 22.5, 1.2); });
  for (const [w, at] of [[QUARTER, 25], [-QUARTER, 25.5]]) front(() => {
    s.as('stone', 29, 5, 1.8); pediment(s, 15.6, 29.2, 33, -1.4, 0.2, 0.8, 0.5);
    if (fine) { s.as('stone', 29, 6, 1.5); for (let x = -12; x < 12.2; x += 1.45) figures(s, rng, x, x + 0.1, 29.4, Math.max(0.6, (1 - Math.abs(x) / 15.6) * 3.1), 0.24, 9); }
  }, w, at);
  { // Apollo in a chariot that two griffins pull, and at the other end the horse with wings
    front(() => {
      s.as('stone', 31, 4, 1.8).slab(2.5, 1.5, 32, 33.9, 0, 0.1); s.as('copper', 31, 7, 3); const k = s.count, seg = fine ? 10 : 6;
      for (const e of [-1, 1]) { let b = s.count; beast(s, seg, true); wings(s, fine ? 7 : 4, 1.6, 0.5, 1); face(s, b, e * 0.12, 0, e * 1.05, 0.55); b = s.count; s.lathe([[0.1, -0.1], [0.62, -0.08], [0.62, 0.08], [0.1, 0.1]], fine ? 18 : 8); s.move(b, m.makeTranslation(e * 0.95, 0.62, -1.7).multiply(t.makeRotationZ(QUARTER))); }
      s.lathe([[0.02, 0.55], [0.72, 0.55], [0.82, 1.1], [0.9, 1.75], [0.84, 1.75], [0.7, 0.7]], fine ? 18 : 8, 0, -1.7); const b = s.count; s.somebody('muse', 3.4); face(s, b, 0, 0, 0, -1.7, 0.7); face(s, k, 0, 0.4, 0, 0, 33.9);
    }, QUARTER, 24.4);
    front(() => { s.as('stone', 31, 4, 1.4).slab(1, 1.9, 32, 33.7); s.as('copper', 31, 7, 2); const k = s.count; horse(s, fine ? 10 : 6, 1); wings(s, fine ? 8 : 4, 2.2, 0.5, 1.25); face(s, k, 0, 0, 0, 0, 33.7); }, -QUARTER, 24);
  }

  // ---------------------------------------------------------------- the porch: six fluted columns, a gable, and the stair between two walls with bronze beasts
  front(() => {
    s.as('stone', 0.7, 4, 1.3).box(-side, 0, 24, side, floor, x0); for (let k = 1; k <= steps; k++) s.box(-half, 0, 25, half, floor - k * rise, x0 + k * tread);
    { const a = s.mark(); s.as('shaft', floor, 7, 2.2); ionic(s, r, floor, top, fine, cols[0], row); const b = s.mark(); for (const x of cols.slice(1)) s.again(a, b, x - cols[0], 0, 0); }
    s.as('stone', 15, 5, 2.4).box(-side, top, 25, side, 17.6, row + 0.98).box(-side + 0.12, 17.6, 25, side - 0.12, 18.7, row + 0.86); s.as('green', 15, 5, 2.4).box(-side - 0.1, 18.7, 25, side + 0.1, 19, row + 1.08); s.as('stone', 15, 5, 2.4).box(-side - 0.6, 19, 25, side + 0.6, 19.5, row + 1.6).box(-side - 0.75, 19.5, 25, side + 0.75, 19.9, row + 1.75);
    s.as('white', 0, 1, 1); for (let k = 0; k < 5; k++) for (const z of [26.6, 29]) { const x = (cols[k] + cols[k + 1]) / 2; s.box(x - 0.17, top - 0.08, z - 0.17, x + 0.17, top + 0.01, z + 0.17); }
    s.as('stone', 19.9, 7, 1.9); pediment(s, side + 0.3, 19.9, 23.4, row - 0.4, row + 1, 0.75, 0.5); s.as('copper', 19, 6, 0.6).gable(side + 0.6, 19.9, 23.75, 24.8, row + 0.8); ridge(s, 23.75, 25, row - 0.3, 1.2);
    if (fine) { s.as('stone', 19.9, 7, 1.5); for (let x = -11.4; x < 11.6; x += 1.4) figures(s, rng, x, x + 0.1, 20.05, Math.max(0.6, (1 - Math.abs(x) / 14.2) * 2.9), row + 1.04, 9); }
    for (const [x, y, h] of [[0, 24, 3], [-side, 20.6, 2.6], [side, 20.6, 2.6]]) { s.as('stone', 19, 6, 1).slab(0.5, 0.5, y - 0.9, y, x, row + 0.2); s.as('relief', 19, 7, 0.9); const b = s.count; s.somebody(rng.chance(0.4) ? 'faith' : 'muse', h); face(s, b, 0, row + 0.2, x, 0, y); }
    for (const e of [-1, 1]) {
      const a = (e * (half + side)) / 2, w = (side - half) / 2; s.as('stone', 0.7, 4, 1.9).slab(w, (out - x0) / 2, 0, floor - 0.25, a, (out + x0) / 2).slab(w + 0.15, (out - x0) / 2 + 0.15, floor - 0.25, floor + 0.1, a, (out + x0) / 2).slab(w + 0.12, (out - x0) / 2 + 0.12, 0, 1.3, a, (out + x0) / 2).slab(1, 1.9, floor, floor + 0.7, a, out - 2.3);
      s.as('relief', floor, 5, 2.2); let b = s.count; beast(s, fine ? 12 : 6, false); face(s, b, 0, out - 2.3, a, 0, floor + 0.7); b = s.count; s.somebody('seated', 1.7); face(s, b, 0, out - 2.5, a, 0, floor + 1.7);
      s.as('stone', floor, 3, 1.5).lathe([[0.3, floor + 0.1], [0.22, floor + 0.4], [0.16, floor + 1.4], [0.5, floor + 1.7], [0.62, floor + 1.95], [0.5, floor + 1.95]], fine ? 14 : 7, a, x0 + 1.2); s.as('lamp', 1, 1, 2.2).lathe([[0.5, floor + 1.96], [0.3, floor + 2.02], [0.02, floor + 2.05]], fine ? 14 : 7, a, x0 + 1.2);
    }
  });
  return s.done();
}

/** Friedrich Schiller in white marble in front of the stair, four women at his feet: poetry, drama, history and philosophy. By Reinhold Begas, 1871. */
export function schiller(fine: boolean): BufferGeometry {
  const s = new Shape(), rng = new Rng(1871), n = fine ? 32 : 12;
  s.as('stone', 0.4, 2, 1.2).lathe(sharp([[3.5, 0], [3.5, 0.85], [3.1, 0.85], [3.1, 1.05], [2.7, 1.05], [2.7, 1.25], [0.5, 1.25]]), n);
  s.as('pale', 0.9, 5, 1.3).slab(1.55, 1.55, 1.25, 1.75).slab(1.15, 1.15, 1.75, 2.1).slab(0.92, 0.92, 2.1, 4.7).slab(1.05, 1.05, 4.7, 4.85).slab(1.18, 1.18, 4.85, 5.05).slab(0.75, 0.75, 5.05, 5.3);
  for (let k = 0; k < 4; k++) { const w = ((k + 0.5) * Math.PI) / 2, a = s.count; s.somebody('seated', 2); face(s, a, w, 1.75, 0, 0, 1.4); if (fine) { const b = s.count; s.lathe([[0.5, 2.5], [0.56, 2.6], [0.5, 2.66], [0.2, 2.56]], 14); face(s, b, k * QUARTER, 0.95); } }
  { const a = s.count; statue(s, rng, 3.1, fine); face(s, a, QUARTER, 0, 0, 0, 5.3); }
  // a fence of wrought iron with a lantern at every corner
  s.as('relief', 0.4, 2, 0.9); for (const y of [0.75, 1.45]) s.lathe([[3.72, y], [3.78, y], [3.78, y + 0.05], [3.72, y + 0.05], [3.72, y]], n);
  if (fine) { const a = s.mark(); s.box(-0.016, 0.3, 3.734, 0.016, 1.62, 3.766); const b = s.mark(); for (let i = 1; i < 96; i++) { const w = (i / 96) * Math.PI * 2; s.again(a, b, Math.sin(w) * 3.75, 0, Math.cos(w) * 3.75 - 3.75); } }
  for (let k = 0; k < 8; k++) { const w = ((k + 0.5) * Math.PI) / 4, x = Math.sin(w) * 3.75, z = Math.cos(w) * 3.75; s.as('relief', 0.4, 2, 0.9).lathe([[0.09, 0.2], [0.06, 0.4], [0.05, 1.9]], 6, x, z); s.as('white', 0, 1, 0.9).lathe([[0.02, 1.9], [0.12, 1.98], [0.12, 2.12], [0.02, 2.2]], fine ? 8 : 5, x, z); }
  return s.done();
}
