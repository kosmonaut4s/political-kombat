import { Matrix4 } from 'three';
import type { Shape } from './LandmarksShape';

/** The outline of the cathedral from the data of the city, x and z in metres from the middle of its dome, with what sticks out by half a metre or more. */
export const OUTLINE: readonly number[] = [14.4, -47.6, 15, -48, 18.4, -41.2, 20.4, -42.4, 23.5, -37.2, 20.6, -35.5, 23.9, -30.1, 24.9, -30.7, 26.6, -27.9, 32.3, -26, 35.6, -22.6, 36.9, -19.2, 37, -15.6, 36, -12.1, 37.7, -9.3, 36.7, -8.7, 39.9, -3.3, 43.3, -5.3, 46.1, -0.6, 43.6, 0.9, 44.5, 2.4, 45, 2.1, 47.5, 6.3, 46.8, 6.7, 48.4, 9.4, 40.5, 14.1, 43.1, 18.4, 36.1, 22.6, 38.6, 26.8, 35.8, 28.5, 37, 30.5, 23.3, 38.7, 22.1, 36.7, 19.3, 38.4, 16.5, 33.8, 9.4, 38, 9, 37.3, 6.8, 38.6, 8.8, 41.9, 6.1, 43.5, 6.3, 44.9, 4.7, 45.8, 4.3, 45.1, -0, 47.7, 0.4, 48.4, -1.2, 49.3, -2.4, 48.5, -5, 50.1, -7, 47, -7.8, 47.5, -12.4, 39.7, -11.6, 39.2, -13.5, 36, -11.1, 34.5, -15.1, 27.9, -18.9, 30.2, -19.6, 29, -20.2, 29.3, -23.1, 24.4, -22.6, 24, -23.3, 22.9, -21.4, 21.8, -22.3, 20.2, -20.4, 19.1, -27.7, 7, -29.5, 8.1, -30.5, 6.5, -32.4, 7.7, -36.5, 1.9, -36, 1.6, -36.7, 0.4, -32.9, -1.9, -36.8, -8.5, -39.2, -7.1, -41.2, -10.4, -42, -9.8, -46.5, -17.4, -45.7, -17.9, -47.6, -21.2, -44.2, -23.2, -44.8, -24.3, -43.5, -25, -42.9, -24, -38.3, -26.8, -38.9, -27.8, -37.6, -28.6, -37, -27.5, -33.6, -29.6, -31.6, -26.2, -32.2, -25.8, -28.3, -19.1, -19.2, -24.5, -19.7, -25.2, -13.8, -28.2, -15.6, -31.3, -6.4, -36.9, -4.5, -33.8, 1, -37.5, 1.4, -36.8, 7.8, -40.7, 5.6, -44.3, 7.2, -45.2, 6.9, -45.7, 13.2, -49.5];
/** How the church is turned: the way along its front, and the way out of it towards the garden. */
const ALONG = [0.519, 0.855], OUT = [-0.855, 0.519];
/** Metres the stone lies in front of the plain walls of the data, and how high those are. */
const COAT = 0.6, ROOF = 41.7;
const m = new Matrix4();
type P3 = readonly [number, number, number];

/** The church below the domes: a coat of sandstone around the plain block of the data, with a base, two storeys of arched windows between pilasters, cornices and a balustrade, the great portal, and roofs of copper that lead up to the dome. */
export function cathedral(s: Shape, fine: boolean, x: number, z: number) {
  const n = OUTLINE.length / 2, at = (i: number) => [OUTLINE[((i + n) % n) * 2], OUTLINE[((i + n) % n) * 2 + 1]] as const;
  const out = (i: number) => { const [a, b] = at(i), [c, d] = at(i + 1), l = Math.hypot(c - a, d - b); return [(d - b) / l, -(c - a) / l, l] as const; };
  // the corner i moved out by so much, along both walls that meet there
  const corner = (i: number, far: number) => { const [a, b] = at(i), [p, q] = out(i - 1), [r, t] = out(i), k = far / Math.max(0.45, 1 + p * r + q * t); return [x + a + (p + r) * k, z + b + (q + t) * k] as const; };
  const rows: readonly (readonly [number, number])[] = [[0.7, -2], [0.7, 4.6], [0.35, 5], [0, 5.1], [0, 18], [0.7, 18.5], [0.9, 19.3], [0, 19.6], [0, 35.6], [0.6, 36.2], [1.5, 37.3], [1.6, 38.2], [0.2, 38.6], [0.2, 42.6], [0.5, 42.8], [0.5, 43.4], [-0.6, 43.4], [-0.6, ROOF]];
  s.as('stone');
  for (let i = 0; i < n; i++) for (let j = 1; j < rows.length; j++) {
    const [f, low] = rows[j - 1], [g, high] = rows[j], [a, b] = corner(i, COAT + f), [c, d] = corner(i + 1, COAT + f), [e, h] = corner(i + 1, COAT + g), [k, l] = corner(i, COAT + g);
    s.quad([c, low, d], [a, low, b], [k, high, l], [e, high, h]);
  }
  for (let i = 0; i < n; i++) {
    const [ox, oz, long] = out(i), [a, b] = at(i), ax = -oz, az = ox; if (long < 2.6) continue;
    const p = (along: number, y: number, far: number): P3 => [x + a + ax * along + ox * (COAT + far), y, z + b + az * along + oz * (COAT + far)];
    const block = (from: number, to: number, y0: number, y1: number, far: number) => {
      s.quad(p(to, y0, far), p(from, y0, far), p(from, y1, far), p(to, y1, far)).quad(p(from, y0, far), p(from, y0, 0), p(from, y1, 0), p(from, y1, far));
      s.quad(p(to, y0, 0), p(to, y0, far), p(to, y1, far), p(to, y1, 0)).quad(p(to, y1, far), p(from, y1, far), p(from, y1, 0), p(to, y1, 0));
    };
    // a window with a round arch, a frame around it and a sill below
    const window = (mid: number, half: number, y0: number, y1: number, far: number, power: number) => {
      const arch = (r: number, f: number, base: number) => { const k = fine ? 8 : 4; s.quad(p(mid + r, base, f), p(mid - r, base, f), p(mid - r, y1, f), p(mid + r, y1, f)); for (let j = 0; j < k; j++) { const v = (j / k) * Math.PI, w = ((j + 1) / k) * Math.PI; s.quad(p(mid, y1, f), p(mid + Math.cos(w) * r, y1 + Math.sin(w) * r, f), p(mid + Math.cos(v) * r, y1 + Math.sin(v) * r, f), p(mid, y1, f)); } };
      s.as('white'); arch(half + 0.38, far + 0.12, y0 - 0.3); s.as('lamp', 0, 1, power); arch(half, far + 0.2, y0);
      s.as('stone'); block(mid - half - 0.6, mid + half + 0.6, y0 - 0.8, y0 - 0.3, far + 0.5);
    };
    const front = ox * OUT[0] + oz * OUT[1] > 0.9 && long > 12;
    const bays = front ? 1 : Math.max(1, Math.round(long / 5)), wide = long / bays;
    for (let k = 0; k <= bays; k++) { const w = Math.min(0.55, wide * 0.12), mid = Math.min(long - w - 0.1, Math.max(w + 0.1, k * wide)); s.as('stone'); for (const [y0, y1] of [[5.1, 18], [19.6, 35.6]]) { block(mid - w, mid + w, y0, y1 - 1.1, 0.5); block(mid - w - 0.2, mid + w + 0.2, y1 - 1.1, y1, 0.75); } }
    if (front) {
      // the portal: an arch as high as both storeys, a gate in it, and a gable with a cross above
      const mid = long / 2; s.as('stone'); block(mid - 6.4, mid + 6.4, 4, 33.4, 1.1); window(mid, 4.6, 5.5, 23, 1.1, 0.55); s.as('stone'); block(mid - 4.6, mid + 4.6, 12.6, 13.6, 1.7);
      for (const e of [-1, 1]) for (const c of [5.3, 7]) s.lathe([[0.75, 4], [0.75, 5.4], [0.55, 5.8], [0.48, 31.8], [0.8, 32.8], [0.8, 33.4]], fine ? 12 : 6, p(mid + e * c, 0, 2.3)[0], p(mid + e * c, 0, 2.3)[2]);
      block(mid - 8.2, mid + 8.2, 33.4, 35.2, 3.1); for (const f of [3.1, 0]) s.quad(p(mid + 8.2, 43.4, f), p(mid - 8.2, 43.4, f), p(mid, 49.5, f), p(mid, 49.5, f)); block(mid - 8.2, mid + 8.2, 38.2, 43.4, 3.1);
      s.as('copper').quad(p(mid - 8.6, 43.1, 3.5), p(mid - 8.6, 43.1, -8), p(mid, 49.9, -8), p(mid, 49.9, 3.5)).quad(p(mid + 8.6, 43.1, -8), p(mid + 8.6, 43.1, 3.5), p(mid, 49.9, 3.5), p(mid, 49.9, -8));
      s.as('gold'); const [cx, , cz] = p(mid, 0, 3); s.slab(0.14, 0.14, 49.5, 53, cx, cz).slab(0.8, 0.14, 51.4, 51.7, cx, cz);
      continue;
    }
    for (let k = 0; k < bays; k++) { const mid = (k + 0.5) * wide, half = Math.min(1.25, wide * 0.24); window(mid, half, 7.4, 14.6, 0, 0.26); window(mid, half, 22.4, 31, 0, 0.36); }
  }
  // one roof of copper over all of it, from behind the balustrade up to the podium: the data only have a flat black lid there
  s.as('copper'); const ring = (i: number) => { const [a, b] = at(i), l = Math.hypot(a, b); return [x + (a / l) * 19.5, 46.2, z + (b / l) * 19.5] as const; };
  for (let i = 0; i < n; i++) { const [a, b] = corner(i, 0), [c, d] = corner(i + 1, 0); s.quad([c, 42.3, d], [a, 42.3, b], ring(i), ring(i + 1)); }
  // podium of the dome, eight-sided, and four roofs of copper that meet there
  const from = s.count;
  s.as('stone').lathe([[21.5, ROOF - 1], [21.5, 46.4], [22.2, 46.8], [22.2, 47.6], [21, 47.6]], 8).as('copper').lathe([[21, 47.6], [17.2, 50]], 8);
  s.gable(7.5, 43, 49, -33, -12).gable(7.5, 43, 49, 12, 33);
  const cross = s.count; s.gable(7.5, 43, 49, 12, 26); s.move(cross, m.makeRotationY(Math.PI / 2));
  s.move(from, m.set(OUT[0], 0, -ALONG[0], x, 0, 1, 0, 0, OUT[1], 0, -ALONG[1], z, 0, 0, 0, 1));
}
