import { type BufferGeometry, Matrix4 } from 'three';
import { Rng } from '@/utils/random';
import { CHANCELLERY_PLAN, WAR_PLAN, warSteps } from '../../city/places';
import { figures } from './LandmarksGate';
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

/** The monument to the unknown form as long as its model is not there: a slab of stone on a step. */
export function formSlab(): BufferGeometry { const s = new Shape(); s.as('pale', 0, 2, 2.4).box(-6.5, -1, -2.9, 6.5, 0.28, 2.9); s.as('green', 0.3, 15, 1.5).box(-4.6, 0.28, -0.3, 4.6, 14.3, 0.1); return s.done(); }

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
