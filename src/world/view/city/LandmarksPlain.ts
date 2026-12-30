import { type BufferGeometry, Matrix4, Vector3 } from 'three';
import { Rng } from '@/utils/random';
import { CHANCELLERY_PLAN, COLUMN_PLAN, WAR_PLAN, warSteps } from '../../city/places';
import { figures } from './LandmarksGate';
import { victory } from './LandmarksQuadriga';
import { Shape } from './LandmarksShape';

const m = new Matrix4(), t = new Matrix4();

/** The Soviet War Memorial: a curved row of pillars under one beam, and a soldier of bronze on the pillar in the middle. Pale stone in a weak light, nothing else. */
export function warMemorial(): BufferGeometry {
  const s = new Shape(), { r, pillars, w, d, y: [ground, under, top, high], middle } = WAR_PLAN;
  const bent = (q: number, make: () => void) => { const from = s.count; make(); s.move(from, m.makeRotationY(-q).premultiply(t.makeTranslation(Math.sin(q) * r, 0, r - Math.cos(q) * r))); };
  s.as('pale', ground, 7, 1.3);
  for (const e of [-1, 1]) {
    for (const q of pillars) bent(e * q, () => s.slab(w, d, 1, under).slab(w + 0.12, d + 0.12, 1, ground + 0.5).slab(w + 0.1, d + 0.1, under - 0.4, under));
    const step = (pillars[4] - pillars[0] + 0.06) / 8, half = (step * (r + d)) / 2 + 0.02;
    for (let k = 0; k < 8; k++) bent(e * (pillars[0] - 0.03 + step * (k + 0.5)), () => s.slab(half, d + 0.05, under, top - 0.35).slab(half, d + 0.3, top - 0.35, top));
  }
  s.slab(middle + 0.5, middle + 0.5, 5.8, 6.6).slab(middle, middle, 6.6, high - 0.4).slab(middle + 0.25, middle + 0.25, high - 0.4, high);
  // each step has its own little fall of light, or they would melt into one slope
  for (const { to, high: h } of warSteps()) s.as('pale', h - 0.25, 0.3, 0.9).box(-WAR_PLAN.stairs.w, -0.5, WAR_PLAN.stairs.from, WAR_PLAN.stairs.w, h, to);
  // coat, helmet and one arm stretched out over the street
  s.as('roof'); figures(s, new Rng(1945), 0, 0.1, high, 5.6, 0.01, 1);
  return s.done();
}

/** The Victory Column: a base of red granite with pictures of bronze, the round hall with its sixteen columns, four drums that get narrower with rings of gold, and Victory on top, 67 m up. A little wider everywhere than its picture from afar in LandmarksFar.ts, which stays inside of it. */
export function victoryColumn(fine: boolean): BufferGeometry {
  const s = new Shape(), seg = fine ? 40 : 20, { base, hall, y: [G, B, H] } = COLUMN_PLAN;
  s.as('stone', G, 14, 1.1); for (const [w, d] of base) s.slab(w, d, G - 1.5, B - 0.7).slab(w + 0.25, d + 0.25, G - 1.5, G + 1.1).slab(w + 0.35, d + 0.35, B - 0.7, B);
  for (const q of [0, 1, 2, 3]) { const from = s.count; s.as('relief', G + 1, 9, 2.4).slab(6.1, 0.09, G + 4.1, B - 1.9, 0, 13.2); s.as('gold', 0, 1, 0.35).slab(6.3, 0.12, B - 1.9, B - 1.7, 0, 13.2).slab(6.3, 0.12, G + 3.9, G + 4.1, 0, 13.2); s.as('roof').slab(1.1, 0.06, G, G + 2.9, 0, 13.46); s.move(from, m.makeRotationY((q * Math.PI) / 2)); }
  // the hall: a wall of gold glass behind the columns, lit from below
  s.as('gold', 0, 1, 0.3).lathe([[4.7, B], [4.7, H - 1.6]], seg); s.as('line', 0, 1, 0.8).lathe([[7.75, B + 0.02], [7.75, B + 0.14]], seg);
  for (let i = 0; i < 16; i++) { const w = (i / 16) * Math.PI * 2, x = Math.cos(w) * 7, z = Math.sin(w) * 7; s.as('shaft', B, 9, 1.7).lathe([[0.62, B], [0.62, B + 0.4], [0.47, B + 0.5], [0.42, H - 2.2], [0.62, H - 1.8], [0.62, H - 1.5]], fine ? 12 : 7, x, z); }
  s.as('stone', B, 12, 1.3).lathe([[4.6, H - 1.5], [hall - 0.2, H - 1.5], [hall - 0.2, H - 0.5], [hall + 0.3, H - 0.4], [hall + 0.3, H], [3, H + 0.2]], seg); s.as('line', 0, 1, 1.1).lathe([[hall - 0.16, H - 1.2], [hall - 0.16, H - 1.05]], seg);
  // the drums, with gilded tubes standing in their flutes
  for (const [r0, r1, y0, y1] of [[3.75, 3.5, 20, 30.5], [3.3, 3.1, 30.5, 41.5], [2.9, 2.75, 41.5, 51.5]]) {
    s.as('shaft', y0, 14, 1.7).lathe([[r0, y0], [r1, y1 - 0.8], [r1 + 0.35, y1 - 0.6], [r1 + 0.35, y1], [r1 - 0.4, y1]], seg);
    const n = 20; s.as('gold', 0, 1, 0.5); for (let i = 0; i < n; i++) { const w = (i / n) * Math.PI * 2, r = (r0 + r1) / 2 + 0.02; s.lathe([[0.16, y0 + 2.2], [0.13, y1 - 2.6], [0.02, y1 - 2.5]], 6, Math.cos(w) * r, Math.sin(w) * r); }
    s.as('gold', 0, 1, 0.6).lathe([[r1 + 0.38, y1 - 0.5], [r1 + 0.38, y1 - 0.15]], seg);
  }
  s.as('stone', 51, 9, 1.8).lathe([[2.6, 51.4], [2.6, 52], [4.35, 53], [4.35, 53.25], [2.3, 53.3], [1.9, 55.8], [2.2, 56.4], [2.2, 58.4], [0.6, 58.7]], seg);
  // the platform for the view with its railing, and the ring of light that a visitor of the year 2061 sees from everywhere
  s.as('roof').lathe([[4.3, 53.2], [4.3, 54.4]], seg).lathe([[4.26, 54.4], [4.26, 53.2]], seg); s.as('line', 0, 1, 1.5).lathe([[4.4, 52.98], [4.4, 53.16]], seg);
  const from = s.count; s.as('gold', 0, 1, 0.75); victory(s, fine ? 14 : 8); s.move(from, m.makeRotationY(Math.PI / 2).scale(new Vector3(2.66, 2.66, 2.66)).premultiply(t.makeTranslation(0, 58.55, 0)));
  return s.done();
}

/** The domes of the New Synagogue: gilded ribs over the drum, 50 m up, and a small one on each of the two towers at the street. They only catch the light of the city, nothing on them shines by itself. */
export function synagogueDomes(fine: boolean): BufferGeometry {
  const s = new Shape(), n = fine ? 96 : 32;
  const dome = (r: number, y: number, x: number, z: number) => {
    s.as('stone', y - r, 9, 0.5).lathe([[r * 1.0, y - r * 0.22], [r * 1.07, y - r * 0.16], [r * 1.07, y], [r * 0.9, y]], n, x, z);
    s.as('gold', 0, 1, 0.1).lathe([[0.98, 0], [1.05, 0.16], [1.06, 0.34], [1, 0.56], [0.86, 0.8], [0.64, 1.02], [0.4, 1.18], [0.2, 1.3], [0.1, 1.4]].map(([a, b]): [number, number] => [a * r, y + b * r]), n, x, z, (i, j) => (j < 8 && i % 4 ? 0.035 : 0));
    s.lathe([[0.02, 1.38], [0.09, 1.44], [0.02, 1.5], [0.02, 1.7], [0, 1.72]].map(([a, b]): [number, number] => [a * r, y + b * r]), 8, x, z);
  };
  dome(8.3, 38.4, 0, 0); dome(2.7, 33, -13.8, 4.6);
  // the official model has lost the upper part of the eastern tower
  s.as('pale', 0, 40, 1).lathe([[2.75, 19.5], [2.75, 33]], 8, 6.7, 14.4); dome(2.7, 33, 6.7, 14.4);
  return s.done();
}

/** The front of the Chancellery: a pale wall with one huge round opening, warm light on all floors behind it, and four free pillars before it. */
export function chancellery(fine: boolean): BufferGeometry {
  const s = new Shape(), W = 24, G = CHANCELLERY_PLAN.ground, TOP = 37.6, Y = 20.4, R = 13.6, OUT = 1.9, IN = 0.7, seg = fine ? 64 : 32;
  const corner = (y: number) => Math.atan2(y - Y, W), at = [...Array.from({ length: seg }, (_, i) => (i / seg) * Math.PI * 2), corner(TOP), Math.PI - corner(TOP), Math.PI - corner(G - 2), Math.PI * 2 + corner(G - 2)].sort((a, b) => a - b), n = at.length;
  // the wall reaches from the circle to its own edge
  const edge = (w: number) => { const c = Math.cos(w), d = Math.sin(w); return Math.min(W / Math.max(Math.abs(c), 1e-6), (d > 0 ? TOP - Y : Y - G + 2) / Math.max(Math.abs(d), 1e-6)); };
  s.as('pale', G, 30, 1.9).sheet(n, 1, true, (i, j, o) => { const w = at[i % n] + (i === n ? Math.PI * 2 : 0), r = j ? edge(w) : R; o.x = o.s = Math.cos(w) * r; o.y = o.t = Y + Math.sin(w) * r; o.z = OUT; });
  s.quad([W, G - 2, OUT], [W, G - 2, -2], [W, TOP, -2], [W, TOP, OUT]).quad([-W, G - 2, -2], [-W, G - 2, OUT], [-W, TOP, OUT], [-W, TOP, -2]).quad([-W, TOP, OUT], [W, TOP, OUT], [W, TOP, -2], [-W, TOP, -2]);
  s.as('pale', 0, 60, 2.6).sheet(seg, 1, true, (i, j, o) => { const w = (i / seg) * Math.PI * 2; o.x = Math.cos(w) * R; o.y = Y + Math.sin(w) * R; o.z = j ? OUT : IN; o.s = w * R; o.t = o.z; });
  // the glass: floors of warm light, some brighter, with dark steel before them. What is beyond the circle lies behind the wall.
  const rng = new Rng(2001);
  for (let y = -16; y < 16; y += 4) for (let x = -14; x < 14; x += 4) s.as('lamp', 0, 1, rng.chance(0.2) ? 0.18 : rng.range(0.42, 0.75)).quad([x, Y + y, IN], [x + 4, Y + y, IN], [x + 4, Y + y + 4, IN], [x, Y + y + 4, IN]);
  s.as('roof'); for (let y = -12; y <= 12; y += 4) s.slab(R, 0.1, Y + y - 0.22, Y + y + 0.22, 0, IN + 0.1); for (let x = -14; x <= 14; x += fine ? 2 : 4) s.slab((x + 14) % 4 ? 0.05 : 0.11, 0.08, Y - R, Y + R, x, IN + 0.1);
  s.as('line', 0, 1, 0.5).slab(W - 0.3, 0.03, TOP - 0.5, TOP - 0.42, 0, OUT);
  for (const [x, high] of CHANCELLERY_PLAN.pillars) s.as('pale', G, 26, 3.4).slab(CHANCELLERY_PLAN.w, CHANCELLERY_PLAN.w, G - 2, high, x, CHANCELLERY_PLAN.out);
  return s.done();
}

/** The old traffic light tower: a green shaft with five corners, a cabin for the policeman, a clock and three lights across on each side. */
export function signalTower(): BufferGeometry {
  const s = new Shape(), at = (k: number, r: number, y: number): [number, number, number] => [Math.sin((k * Math.PI * 2) / 5) * r, y, Math.cos((k * Math.PI * 2) / 5) * r];
  const prism = (r0: number, y0: number, r1: number, y1: number) => { for (let k = 0; k < 5; k++) { s.quad(at(k, r0, y0), at(k + 1, r0, y0), at(k + 1, r1, y1), at(k, r1, y1)); s.quad(at(k, r1, y1), at(k + 1, r1, y1), [0, y1, 0], [0, y1, 0]); s.quad(at(k + 1, r0, y0), at(k, r0, y0), [0, y0, 0], [0, y0, 0]); } };
  s.as('green', 1.2, 6, 1.5); prism(1.42, -3.6, 1.42, 1.7); prism(1.2, 1.7, 1.2, 4.7); prism(1.2, 4.7, 1.6, 5.1); prism(1.6, 5.1, 1.6, 5.5); prism(1.6, 6.35, 1.6, 7.5); prism(1.85, 7.5, 1.7, 7.75); prism(1.5, 7.75, 0.2, 8.3);
  s.as('lamp', 1, 1, 0.8); prism(1.5, 5.5, 1.5, 6.35);
  const side = 1.6 * Math.cos(Math.PI / 5);
  for (let k = 0; k < 5; k++) {
    const from = s.count;
    // three lights, one of them on, and the clock below
    [-0.52, 0, 0.52].forEach((x, i) => s.as('roof').slab(0.22, 0.05, 6.68, 7.14, x, side + 0.03).as('white', i + 1, 1, 2.4).slab(0.16, 0.02, 6.75, 7.07, x, side + 0.09));
    s.as('white', 0, 1, 0.75); const clock = s.count; s.lathe([[0.42, -0.06], [0.42, 0], [0.42, 0], [0.01, 0]], 16); s.move(clock, m.makeRotationX(Math.PI / 2).premultiply(t.makeTranslation(0, 3.9, 1.2 * Math.cos(Math.PI / 5) + 0.08)));
    s.as('roof').slab(0.025, 0.02, 3.9, 4.22, 0, 1.2 * Math.cos(Math.PI / 5) + 0.1).slab(0.11, 0.02, 3.88, 3.93, 0.1, 1.2 * Math.cos(Math.PI / 5) + 0.1);
    s.move(from, m.makeRotationY(((k + 0.5) * Math.PI * 2) / 5));
  }
  return s.done();
}
