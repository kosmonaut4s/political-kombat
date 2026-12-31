import { type BufferGeometry, Matrix4 } from 'three';
import { Rng } from '@/utils/random';
import { DOME, domeAt } from '../../city/dome';
import { HOUSE, LIFT } from '../../city/parliament';
import { REICHSTAG_PLAN } from '../../city/places';
import { corinthian, face, frame, glass, hoop, lid, outline, pediment, type Post, sharp, sweep } from './LandmarksClassic';
import { figures } from './LandmarksGate';
import { HOUSE_LOOK as L } from './LandmarksReichstagLook';
import { Shape } from './LandmarksShape';

type Row = readonly [number, number];
/** An opening in a wall: half its width, foot, head, and the steps of its arch (0: a straight head). */
type Hole = readonly [w: number, y0: number, y1: number, n: number];
const m = new Matrix4(), t = new Matrix4(), { half: HALF, foot: FOOT, base: BASE, head: HEAD, top: TOP, towers: TOWERS } = HOUSE, FLIP: Row[] = [...HALF].reverse().map(([x, z]) => [-x, z]);

/** Walls, cornice and attic at the outside, as far out as each stands: read from a photograph of the west front, 22.4 of its points to a metre. */
const PLINTH: readonly Row[] = [[0.6, FOOT], [0.6, 0.55], [0.36, 0.7], [0.36, 4.2]], CAP: readonly Row[] = [[0.36, 4.2], [0.62, 4.32], [0.62, 4.62], [0, BASE + 0.05]];
const BEAM: readonly Row[] = [[0.02, HEAD], [0.12, HEAD], [0.12, 22.72], [0.2, 22.76], [0.2, 23.12], [0.32, 23.24], [0.32, 23.36], [0.04, 23.42], [0.04, 24.5], [0.2, 24.6]], TEETH: readonly Row[] = [[0.2, 24.6], [0.34, 24.6], [0.34, 24.95]];
const CORNICE: readonly Row[] = [[0.34, 24.95], [0.98, 25.12], [0.98, 25.5], [1.2, 25.72], [1.2, 25.95], [0.2, 26.2], [0.12, 26.25], [0.12, 27.25], [0.34, 27.35], [0.34, TOP], [-0.5, TOP], [-0.5, TOP - 0.4]];

/** A wall that looks to +z, from -w to w, with openings above each other in its middle and their sides, `deep` metres into it. */
function pierced(s: Shape, w: number, y0: number, y1: number, holes: readonly Hole[], deep: number, x = 0) {
  let at = y0; const q = (a: number, b: number, c: number, d: number) => { if (c > a + 0.01 && d > b + 0.01) s.quad([x + a, b, 0], [x + c, b, 0], [x + c, d, 0], [x + a, d, 0]); };
  for (const [h, a, b, n] of holes) {
    q(-w, at, w, a); q(-w, a, -h, b); q(h, a, w, b); at = b;
    const way: Row[] = n ? [[h, a], ...Array.from({ length: n + 1 }, (_, i): Row => [h * Math.cos((i / n) * Math.PI), b - h + h * Math.sin((i / n) * Math.PI)]), [-h, a]] : [[h, a], [h, b], [h, b], [-h, b], [-h, b], [-h, a]];
    if (n) s.sheet(n, 1, false, (i, j, o) => { const [u, v] = way[i + 1]; o.x = o.s = x + u; o.y = o.t = j ? b : v; o.z = 0; });
    s.sheet(way.length - 1, 1, false, (i, j, o) => { const [u, v] = way[i]; o.x = x + u; o.y = o.t = v; o.z = j ? 0 : -deep; o.s = x + u + o.z; });
    s.quad([x - h, a, 0], [x + h, a, 0], [x + h, a, -deep], [x - h, a, -deep]);
  }
  q(-w, at, w, y1);
}
/** Draws one bay and puts it down `n` times beside each other, the middle of them all at 0. What nobody would tell apart is made only once. */
function row(s: Shape, n: number, step: number, put: () => void) { const a = s.mark(); put(); s.move(a[0], m.makeTranslation(((1 - n) / 2) * step, 0, 0)); const b = s.mark(); for (let i = 1; i < n; i++) s.again(a, b, i * step, 0, 0); }
/** The panes of a window; its look carries how wide and high it is and how bright the room behind it. */
function panes(s: Shape, w: number, y0: number, y1: number, z: number, n: number, light: number, x = 0) { const from = s.count; s.as(L.window, w * 2, y1 - y0, light); glass(s, w, y0, y1, z, n); if (x) s.move(from, m.makeTranslation(x, 0, 0)); }
/** A flat pillar on a wall: a foot in three steps, and a head of two rows of leaves between two scrolls. */
function pilaster(s: Shape, w: number, y0: number, y1: number, deep: number, fine: boolean, x = 0) {
  const c = y1 - 1.75; if (!fine) { s.box(x - w * 1.2, y0, 0, x + w * 1.2, y0 + 0.85, deep + 0.2).box(x - w, y0 + 0.85, 0, x + w, c, deep).box(x - w * 1.2, c, 0, x + w * 1.2, y1, deep + 0.2); return; }
  s.box(x - w * 1.25, y0, 0, x + w * 1.25, y0 + 0.5, deep + 0.24).box(x - w * 1.12, y0 + 0.5, 0, x + w * 1.12, y0 + 0.85, deep + 0.12).box(x - w, y0 + 0.85, 0, x + w, c, deep).box(x - w * 1.06, c, 0, x + w * 1.06, c + 0.12, deep + 0.07);
  s.box(x - w * 0.95, c + 0.12, 0, x + w * 0.95, y1 - 0.3, deep * 0.9 + 0.04).box(x - w * 1.38, y1 - 0.3, 0, x + w * 1.38, y1, deep + 0.34);
  for (const [up, list] of [[0.12, [-0.7, 0, 0.7]], [0.62, [-0.35, 0.35]]] as const) for (const k of list) s.body([[x + k * w, c + up, deep, w * 0.26, 0.04], [x + k * w, c + up + 0.42, deep + 0.06, w * 0.32, 0.06], [x + k * w, c + up + 0.66, deep + 0.2, w * 0.24, 0.06], [x + k * w, c + up + 0.6, deep + 0.29, w * 0.1, 0.03]], 5);
  for (const e of [-1, 1]) s.body([[x + e * w * 0.5, c + 1.0, deep + 0.05, 0.07, 0.08], [x + e * w * 1.05, c + 1.36, deep + 0.18, 0.12, 0.11], [x + e * w * 1.24, c + 1.24, deep + 0.24, 0.12, 0.12], [x + e * w * 1.1, c + 1.06, deep + 0.22, 0.06, 0.06]], 5);
}
/** A round column that stands half in the wall on a block of its own. */
function engaged(s: Shape, r: number, y0: number, z: number, fine: boolean, x = 0, foot = 1.35) { s.as(L.stone, BASE, 11, 2.1).box(x - r * 1.42, y0, 0, x + r * 1.42, y0 + foot, z + r * 1.42).as(L.shaft, BASE, 12, 2.3); corinthian(s, r, y0 + foot, HEAD, fine, x, z, fine ? 14 : 7); }
/** Where a great column stands, everything above it steps forward with it. */
function crown(s: Shape, w: number, out: number, x: number) {
  const way = outline([[x - w, -0.4], [x - w, out], [x + w, out], [x + w, -0.4]], true); s.as(L.stone, 20, 9, 1.8); sweep(s, way, sharp(BEAM)); s.as(L.teeth, 20, 9, 1.8); sweep(s, way, sharp(TEETH)); s.as(L.stone, 20, 9, 1.8); sweep(s, way, sharp(CORNICE)).box(x - w - 0.3, TOP - 0.02, -0.4, x + w + 0.3, TOP + 0.02, out + 0.3).box(x - w, HEAD - 0.01, -0.2, x + w, HEAD + 0.02, out);
}
/** The small gable over a window with its shelf and two brackets. */
function hood(s: Shape, w: number, y: number, high: number, fine: boolean) { s.box(-w, y - 0.26, 0, w, y, 0.42); pediment(s, w - 0.05, y, y + high, 0, 0.3, 0.16, 0.2); if (fine) for (const e of [-1, 1]) s.body([[e * (w - 0.24), y - 0.28, 0.2, 0.13, 0.17], [e * (w - 0.24), y - 0.7, 0.13, 0.11, 0.13], [e * (w - 0.24), y - 1.1, 0.07, 0.08, 0.06]], 5); }
/** A garland that hangs between two places, with a knot at each end. */
export function garland(s: Shape, x0: number, x1: number, y: number, z: number, sag: number, thick: number, n = 8) { s.body(Array.from({ length: n + 1 }, (_, i) => { const u = (i / n) * 2 - 1, k = thick * (0.45 + 0.6 * (1 - u * u)) * (i % 2 ? 1.12 : 0.88); return [x0 + ((x1 - x0) * i) / n, y - sag * (1 - u * u), z, k, k] as const; }), 6); for (const x of [x0, x1]) s.body([[x, y + thick, z, thick * 0.7, thick * 0.6], [x, y - thick, z, thick * 0.9, thick * 0.6], [x, y - sag * 0.9, z, thick * 0.3, thick * 0.2]], 5); }
/** The head of a lion that looks out of a wall. */
export function lion(s: Shape, x: number, y: number, z: number, k: number) { s.body([[x, y, z - 0.1 * k, 0.5 * k, 0.55 * k], [x, y, z + 0.16 * k, 0.56 * k, 0.6 * k], [x, y - 0.02 * k, z + 0.3 * k, 0.36 * k, 0.4 * k], [x, y - 0.06 * k, z + 0.5 * k, 0.24 * k, 0.24 * k], [x, y - 0.1 * k, z + 0.66 * k, 0.15 * k, 0.12 * k]], 7); }
/** A tree of stone in scrolls that climbs up a panel, with round shields of flowers: where the house has its coats of arms the game shows none. */
function vine(s: Shape, w: number, y0: number, y1: number, z: number) {
  const n = Math.round((y1 - y0) / (w * 1.15)), step = (y1 - y0) / n; s.body([[0, y0, z, 0.16, 0.1], [0, (y0 + y1) / 2, z, 0.12, 0.09], [0, y1, z, 0.05, 0.05]], 6);
  for (let k = 0; k < n; k++) {
    const y = y0 + k * step; if (k % 3 === 1) { hoop(s, w * 0.36, y + step * 0.5, z, 0.12, 0.2, 16); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); s.body([[0, y + step * 0.5, z + 0.16, 0.05, 0.05], [c * w * 0.18, y + step * 0.5 + q * w * 0.18, z + 0.2, 0.11, 0.05], [c * w * 0.32, y + step * 0.5 + q * w * 0.32, z + 0.1, 0.03, 0.03]], 5); } continue; }
    for (const e of [-1, 1]) {
      s.body(Array.from({ length: 9 }, (_, i) => { const u = i / 8, a = -1.3 + u * 6.2, r = w * 0.36 * (1 - 0.72 * u); return [e * (w * 0.5 + Math.cos(a) * r - (1 - u) * w * 0.14), y + step * 0.5 + Math.sin(a) * r, z + 0.04 + 0.08 * u, 0.1 - 0.05 * u, 0.09] as const; }), 5);
      for (const [a, b] of [[0.86, 0.12], [0.8, 0.84], [0.2, 0.95]]) s.body([[e * w * a * 0.8, y + step * b - 0.12, z, 0.03, 0.03], [e * w * a, y + step * b, z + 0.1, 0.14, 0.05], [e * w * (a + 0.12), y + step * b + 0.16, z + 0.04, 0.03, 0.02]], 5);
    }
  }
}
/** The ornament of stone that stands above every pillar on the edge of the roof. */
function urn(s: Shape, fine: boolean, x: number, z: number, y = TOP) {
  s.slab(0.68, 0.62, y, y + 0.42, x, z).slab(0.52, 0.5, y + 0.42, y + 0.75, x, z);
  s.lathe(fine ? [[0.42, y + 0.75], [0.27, y + 0.95], [0.24, y + 1.15], [0.52, y + 1.5], [0.6, y + 1.85], [0.44, y + 2.05], [0.36, y + 2.15], [0.5, y + 2.35], [0.46, y + 2.6], [0.24, y + 2.78], [0.3, y + 2.95], [0.13, y + 3.2], [0.02, y + 3.4]] : [[0.42, y + 0.75], [0.24, y + 1.1], [0.58, y + 1.75], [0.36, y + 2.15], [0.48, y + 2.5], [0.24, y + 2.8], [0.02, y + 3.4]], fine ? 12 : 6, x, z, fine ? (i, j) => (i % 2 && j > 2 && j < 9 ? 0.1 : 0) : undefined);
}

/** Three windows above each other between flat pillars: the sides and the back. */
function plain(s: Shape, n: number, step: number, fine: boolean, rng: Rng) {
  const w = step / 2, h: readonly Hole[] = [[0.92, 6.7, 9.7, 0], [0.92, 11.4, 13.9, 0], [0.92, 15.9, 19.3, 0]];
  row(s, n, step, () => {
    s.as(L.stone, BASE, 12, 2.1); pierced(s, w, BASE, HEAD, h, 0.45); for (const [a, y0, y1] of h) { if (fine) frame(s, a, y0, y1, 0, 0.2, 0.12); s.box(-a - 0.3, y0 - 0.24, 0, a + 0.3, y0, 0.26); } hood(s, 1.55, 20.2, 0.95, fine); if (fine) s.box(-w, 15.0, 0, w, 15.2, 0.1);
    s.as(L.rustic, 0.2, 4.5, 1.5); frame(s, 0.95, 1.3, 3.5, 0.36, 0.3, 0.14, fine ? 8 : 5);
  });
  for (let k = 0; k < n; k++) { const x = (k - (n - 1) / 2) * step; for (const [a, y0, y1] of h) panes(s, a, y0, y1, -0.42, 0, rng.chance(0.24) ? 0.07 : rng.range(0.35, 0.95), x); panes(s, 0.95, 1.3, 3.5, 0.4, fine ? 8 : 5, rng.chance(0.5) ? 0.06 : 0.4, x); }
  s.as(L.stone, BASE, 12, 2.4); for (let k = 0; k <= n; k++) pilaster(s, 0.62, BASE, HEAD, 0.3, fine, Math.max(0.8 - (n * step) / 2, Math.min((n * step) / 2 - 0.8, (k - n / 2) * step)));
}
/** The wings of the west front: a high arched window with a square one above it between half columns. */
function wing(s: Shape, fine: boolean, rng: Rng, urns: (x: number) => void) {
  const n = 5, step = 5.68, w = step / 2, arc = fine ? 12 : 6;
  row(s, n, step, () => {
    s.as(L.stone, BASE, 12, 2.1); pierced(s, w, BASE, HEAD, [[1.48, 5.8, 13, arc], [0.98, 16, 19.6, 0]], 0.55); frame(s, 1.48, 5.8, 13, 0, 0.42, 0.15, arc); frame(s, 0.98, 16, 19.6, 0, 0.22, 0.12);
    s.box(-0.3, 12.95, 0, 0.3, 14.35, 0.36).box(-w, 15.3, 0, w, 15.55, 0.2).box(-w, 15.55, 0, w, 15.8, 0.3).box(-1.95, 11.35, 0, -1.5, 11.75, 0.22).box(1.5, 11.35, 0, 1.95, 11.75, 0.22); hood(s, 1.75, 20.45, 1.05, fine);
    s.as(L.rustic, 0.2, 4.5, 1.5); frame(s, 1.05, 1.2, 3.3, 0.36, 0.42, 0.16, fine ? 8 : 5); if (fine) { s.as(L.metal, 5, 9, 0.6); frame(s, 1.38, 5.8, 12.9, -0.5, 0.1, 0.08, arc); }
  });
  for (let k = 0; k < n; k++) { const x = (k - 2) * step; panes(s, 1.48, 5.8, 13, -0.5, arc, rng.range(0.55, 1), x); panes(s, 0.98, 16, 19.6, -0.5, 0, rng.chance(0.2) ? 0.07 : rng.range(0.4, 0.95), x); panes(s, 1.05, 1.2, 3.3, 0.4, fine ? 8 : 5, rng.chance(0.5) ? 0.06 : 0.4, x); }
  for (let k = 0; k <= n; k++) { const x = Math.max(-13.1, Math.min(13.1, (k - n / 2) * step)); engaged(s, 0.8, BASE, 0.3, fine, x); urns(x); }
}
/** The front of a corner: two great columns, between them a niche under an arch with a half round window, and a smaller one with a gable below it. */
function pavilion(s: Shape, half: number, fine: boolean, rng: Rng) {
  const arc = fine ? 18 : 8, N = 2.95, back = -0.9; s.as(L.stone, BASE, 12, 2.1); pierced(s, half, BASE, HEAD, [[N, 5.1, 20.9, arc]], 0.9); frame(s, N, 5.1, 20.9, 0, 0.6, 0.2, arc); s.box(-0.42, 20.8, 0, 0.42, HEAD, 0.5);
  s.quad([-N, 5.1, back], [N, 5.1, back], [N, 20.9, back], [-N, 20.9, back]).box(-N, 15.75, back, N, 16.2, back + 0.3); { const from = s.count; frame(s, 2.35, 16.45, 20.35, 0.05, 0.3, 0.16, arc); s.box(-1, 16.45, 0, -0.78, 20.1, 0.2).box(0.78, 16.45, 0, 1, 20.1, 0.2).box(-1.05, 5.1, 0, -0.95, 12.3, 0.16).box(0.95, 5.1, 0, 1.05, 12.3, 0.16).box(-2.35, 12.35, 0, 2.35, 13.1, 0.62).box(-2.5, 13.1, 0, 2.5, 13.4, 0.8); pediment(s, 2.45, 13.4, 15, 0, 0.6, 0.2, 0.26); s.move(from, m.makeTranslation(0, 0, back)); }
  s.as(L.shaft, BASE, 10, 2.2); for (const e of [-1, 1]) { s.lathe([[0.5, 5.1], [0.52, 5.4], [0.38, 5.55], [0.36, 8.5], [0.32, 11.8], [0.44, 11.9], [0.4, 12.1], [0.5, 12.35]], fine ? 12 : 6, e * 1.72, back + 0.36); }
  panes(s, 2.35, 16.45, 20.35, back + 0.06, arc, rng.range(0.6, 1)); panes(s, 0.95, 5.5, 12.3, back + 0.06, 0, rng.range(0.6, 1)); s.as(L.rustic, 0.2, 4.5, 1.5); frame(s, 1.15, 0.6, 3.6, 0.36, 0.5, 0.2, fine ? 10 : 5); panes(s, 1.15, 0.6, 3.6, 0.4, fine ? 10 : 5, 0.5);
  for (const e of [-1, 1]) { s.as(L.rustic, 0.2, 4.5, 1.6).box(e * 4.95 - 1.75, FOOT, 0.3, e * 4.95 + 1.75, BASE, 2.05); engaged(s, 1.02, BASE, 0.62, fine, e * 4.95); crown(s, 1.22, 1.4, e * 4.95); }
}
/** The middle of the two sides: a gate as high as two floors, three narrow windows over it and a small gable. */
function gateway(s: Shape, half: number, fine: boolean, rng: Rng) {
  const arc = fine ? 14 : 7, side = half - 3.9, c = 3.9 + side / 2, h: readonly Hole[] = [[0.8, 6.7, 9.9, 0], [0.8, 11.4, 13.9, 0], [0.8, 15.9, 19.4, 0]];
  s.as(L.stone, BASE, 12, 2.2); pierced(s, 3.9, BASE, 14.6, [[2.5, BASE, 13.4, arc]], 0.7); frame(s, 2.5, BASE, 13.4, 0, 0.6, 0.24, arc); s.box(-0.4, 13.2, 0, 0.4, 14.9, 0.6).box(-3.9, 14.6, 0, 3.9, 15.1, 0.34); for (const x of [-2.6, 0, 2.6]) { pierced(s, 1.3, 15.1, HEAD, [[0.78, 15.7, 20.8, 0]], 0.5, x); const from = s.count; frame(s, 0.78, 15.7, 20.8, 0, 0.18, 0.12); s.move(from, m.makeTranslation(x, 0, 0)); }
  for (const e of [-1, 1]) pierced(s, side / 2, BASE, HEAD, h, 0.45, e * c); for (const e of [-1, 1]) { const from = s.count; for (const [a, y0, y1] of h) { if (fine) frame(s, a, y0, y1, 0, 0.18, 0.12); s.box(-a - 0.25, y0 - 0.22, 0, a + 0.25, y0, 0.24); } s.move(from, m.makeTranslation(e * c, 0, 0)); for (const [a, y0, y1] of h) panes(s, a, y0, y1, -0.42, 0, rng.range(0.3, 0.9), e * c); }
  panes(s, 2.5, BASE, 13.4, -0.6, arc, 0.85); for (const x of [-2.6, 0, 2.6]) panes(s, 0.78, 15.7, 20.8, -0.45, 0, rng.range(0.6, 0.95), x);
  // the gate itself stands before the blocks of the base
  s.as(L.rustic, 0.2, 4.5, 1.7).box(-3.9, FOOT, 0.3, -2.35, 4.4, 1.2).box(2.35, FOOT, 0.3, 3.9, 4.4, 1.2); s.as(L.stone, 0.2, 5, 1.7).box(-4.1, 4.4, 0, 4.1, 4.95, 1.4); panes(s, 2.35, -1, 4.4, 0.75, 0, 0.8); if (fine) { s.as(L.lamp, 0, 1, 0.9); for (const e of [-1, 1]) s.box(e * 3.1 - 0.16, 3.1, 1.2, e * 3.1 + 0.16, 3.7, 1.5); }
  for (const x of [-half + 1, -4.45, 4.45, half - 1]) { engaged(s, 0.78, BASE, 0.42, fine, x); crown(s, 0.95, 1.1, x); }
  s.as(L.stone, TOP, 5, 1.2); pediment(s, half - 0.2, TOP, 31, -1.6, -0.1, 0.7, 0.42); s.as(L.metal, TOP, 5, 0.2).gable(half - 0.2, TOP, 31.1, -9, -0.6); if (fine) { s.as(L.relief, TOP, 4, 1.6); for (let x = -6; x < 6.2; x += 1.2) figures(s, rng, x, x + 0.1, TOP + 0.15, Math.max(0.5, (1 - Math.abs(x) / half) * 2.5), 0, 9); hoop(s, 0.7, TOP + 1.3, -0.05, 0.22, 0.24, 14); }
}
/** The middle of the back: three open arches between four great columns on blocks, three narrow windows over each. */
function porchEast(s: Shape, half: number, fine: boolean, rng: Rng) {
  const arc = fine ? 16 : 8, W = 4.035, deep = 1.1;
  for (const x of [-2 * W, 0, 2 * W]) {
    s.as(L.stone, 0.2, 14, 2.2); pierced(s, W, FOOT, 15.7, [[2.45, FOOT + 0.1, 14.7, arc]], deep, x); s.as(L.stone, 14, 7, 1.7); for (const k of [-1, 0, 1]) pierced(s, W / 3, 16.2, HEAD, [[0.78, 16.7, 21.4, 0]], 0.5, x + k * 2 * (W / 3));
    const from = s.count; s.as(L.stone, 0.2, 14, 2.3); frame(s, 2.45, 11.2, 14.7, 0, 0.55, 0.22, arc); s.box(-0.4, 14.5, 0, 0.4, 15.9, 0.55).box(-W, 15.7, 0, W, 16.2, 0.34).box(-3, 11.9, 0, -2.45, 12.3, 0.3).box(2.45, 11.9, 0, 3, 12.3, 0.3); s.move(from, m.makeTranslation(x, 0, 0));
    panes(s, 2.45, FOOT + 0.1, 14.7, -deep + 0.05, arc, 0.75, x); for (const k of [-1, 0, 1]) panes(s, 0.78, 16.7, 21.4, -0.45, 0, rng.range(0.4, 0.95), x + k * 2 * (W / 3));
  }
  for (const e of [-1, 1]) { s.as(L.stone, BASE, 12, 2); s.box(e * (half + 3 * W) / 2 - (half - 3 * W) / 2, FOOT, -0.4, e * (half + 3 * W) / 2 + (half - 3 * W) / 2, HEAD, 0); }
  for (const x of [-3 * W + 0.1, -W, W, 3 * W - 0.1]) { s.as(L.rustic, 0.2, 6, 1.8).box(x - 1.5, FOOT, 0, x + 1.5, 6.4, 2.2); s.as(L.stone, 0.2, 7, 1.8).box(x - 1.65, 6.4, 0, x + 1.65, 6.8, 2.35); engaged(s, 1.05, 6.8, 0.8, fine, x, 0.5); crown(s, 1.25, 1.65, x); }
}
/** The wall behind the porch: glass between pillars, and a tree of stone to each side of it. */
function hall(s: Shape, half: number, fine: boolean) {
  const P = REICHSTAG_PLAN.floor; s.as(L.stone, P, 13, 1.9); for (const x of [-5.44, 0, 5.44]) pierced(s, 2.72, P, HEAD, [[1.95, P + 0.05, 21.6, 0]], 0.8, x);
  for (const e of [-1, 1]) {
    s.as(L.stone, P, 13, 1.9).quad([e * 11.95 - 3.8, P, 0], [e * 11.95 + 3.8, P, 0], [e * 11.95 + 3.8, HEAD, 0], [e * 11.95 - 3.8, HEAD, 0]).quad([e * (half + 15.75) / 2 - (half - 15.75) / 2, FOOT, 0], [e * (half + 15.75) / 2 + (half - 15.75) / 2, FOOT, 0], [e * (half + 15.75) / 2 + (half - 15.75) / 2, HEAD, 0], [e * (half + 15.75) / 2 - (half - 15.75) / 2, HEAD, 0]);
    const from = s.count; frame(s, 1.75, 6, 21, 0, 0.24, 0.22); s.box(-2.1, P, 0, 2.1, 5.8, 0.3); s.as(L.relief, P, 13, 2.5); if (fine) vine(s, 1.6, 6.2, 20.6, 0.05); else for (let y = 7; y < 20; y += 2.6) hoop(s, 0.7, y, 0, 0.3, 0.16, 8); s.move(from, m.makeTranslation(e * 10.88, 0, 0));
  }
  s.as(L.stone, P, 13, 2.3); for (const x of [-13.6, -8.16, -2.72, 2.72, 8.16, 13.6]) pilaster(s, 0.7, P, HEAD + 0.5, 0.42, fine, x);
  for (const x of [-5.44, 0, 5.44]) panes(s, 1.95, P + 0.05, 21.6, -0.7, 0, 0.9, x);
  { // the door of the lift to the terrace
    const x = LIFT.low.a; s.as(L.relief, P, 5, 3.4).box(x - 0.95, P, 0.3, x - 0.01, P + 2.05, 0.36).box(x + 0.01, P, 0.3, x + 0.95, P + 2.05, 0.36); s.as(L.lamp, 0, 1, 0.45).box(x - 1.05, P, 0.3, x - 0.97, P + 2.1, 0.42).box(x + 0.97, P, 0.3, x + 1.05, P + 2.1, 0.42).box(x - 1.05, P + 2.07, 0.3, x + 1.05, P + 2.15, 0.42); }
}
/** Everything that stands in a wall, for every piece of the way round the house that looks to where `mine` says. */
function walls(fine: boolean, seed: number, mine: (nx: number, nz: number) => boolean): BufferGeometry {
  const s = new Shape(), rng = new Rng(seed), way = outline([...HALF, ...FLIP]);
  for (let i = 0; i < way.length - 1; i++) {
    const p = way[i], q = way[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z); if (l < 0.1) continue; const w = Math.atan2((q.z - p.z) / l, -(q.x - p.x) / l), nx = Math.sin(w), nz = Math.cos(w); if (!mine(nx, nz)) continue;
    const from = s.count, half = l / 2, is = (long: number) => Math.abs(l - long) < 0.35, urns = (x: number) => { s.as(L.relief, TOP - 2, 5, 1.1); urn(s, fine, x, -0.12); };
    if (nz > 0.5 && is(28.4)) wing(s, fine, rng, urns); else if (is(28.4)) { plain(s, 6, l / 6, fine, rng); for (let k = 1; k < 6; k++) urns((k - 3) * (l / 6)); } else if (is(12.45)) pavilion(s, half, fine, rng); else if (is(17.25)) { plain(s, 3, l / 3, fine, rng); for (const k of [-0.5, 0.5]) urns((k * l) / 3); }
    else if (is(17.8)) gateway(s, half, fine, rng); else if (is(27.5)) porchEast(s, half, fine, rng); else if (is(39.1)) hall(s, half, fine);
    else if (is(5)) { const h: readonly Hole[] = [[0.42, 6.7, 9.7, 0], [0.42, 11.4, 13.9, 0], [0.42, 15.9, 19.3, 0]]; s.as(L.stone, BASE, 12, 2); pierced(s, half, BASE, HEAD, h, 0.4); for (const [a, y0, y1] of h) { s.as(L.stone, BASE, 12, 2); frame(s, a, y0, y1, 0, 0.16, 0.1); panes(s, a, y0, y1, -0.36, 0, rng.range(0.2, 0.8)); } }
    else { s.as(L.stone, BASE, 12, 2).quad([-half, BASE, 0], [half, BASE, 0], [half, HEAD, 0], [-half, HEAD, 0]); if (l > 2.4) pilaster(s, 0.66, BASE, HEAD, 0.3, fine); }
    face(s, from, w, 0, (p.x + q.x) / 2, (p.z + q.z) / 2);
  }
  return s.done();
}
export const houseWest = (fine: boolean) => walls(fine, 1894, (_, nz) => nz > 0.5);
export const houseEast = (fine: boolean) => walls(fine, 1884, (_, nz) => nz < -0.5);
export const houseSides = (fine: boolean) => walls(fine, 1999, (nx) => Math.abs(nx) > 0.5);

/** What goes all the way round, base and cornice, and the four towers with their figures. */
export function houseCrown(fine: boolean): BufferGeometry {
  const s = new Shape(), way = outline([...HALF, ...FLIP]);
  // the base leaves out the porch in front and the arches at the back
  for (const half of [HALF, FLIP]) { const open = outline(half, true); s.as(L.rustic, 0.2, 4.5, 1.5); sweep(s, open, sharp(PLINTH)); s.as(L.stone, 0.2, 5, 1.5); sweep(s, open, sharp(CAP)); }
  s.as(L.stone, 20, 9, 1.7); sweep(s, way, sharp(BEAM)); s.as(L.teeth, 20, 9, 1.8); sweep(s, way, sharp(TEETH)); s.as(L.stone, 20, 9, 1.7); sweep(s, way, sharp(CORNICE));
  if (fine) { s.as(L.stone, 20, 9, 1.7); // brackets under the cornice
    for (let i = 0; i < way.length - 1; i++) { const p: Post = way[i], q = way[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z); if (l < 3 || (l > 39 && p.z > 0)) continue; const w = Math.atan2((q.z - p.z) / l, -(q.x - p.x) / l), n = Math.round(l / 1.12), from = s.count; for (let k = 0; k < n; k++) { const x = ((k + 0.5) / n - 0.5) * l; s.box(x - 0.17, 24.98, 0.3, x + 0.17, 25.24, 0.94); } face(s, from, w, 0, (p.x + q.x) / 2, (p.z + q.z) / 2); } }

  // ---------------------------------------------------------------- the towers: a block, a floor with three arches on every side, a wide cornice, and a wall with lions round the roof
  const [[x0, z0], ...more] = TOWERS, from = s.mark(), arc = fine ? 8 : 5, A = 6.6;
  s.as(L.stone, TOP, 7, 1.7).slab(7.3, 7.3, TOP - 0.3, 28.6).slab(7, 7, 28.6, 31).slab(7.25, 7.25, 31, 31.5);
  for (let k = 0; k < 4; k++) {
    const side = s.count; s.as(L.stone, 31.3, 6, 1.9); for (const x of [-2.5, 0, 2.5]) { pierced(s, 1.25, 31.5, 37.4, [[0.72, 32.7, 36.2, arc]], 0.55, x); const b = s.count; frame(s, 0.72, 32.7, 36.2, 0, 0.2, 0.1, arc); s.box(-1.25, 32.2, 0, 1.25, 32.45, 0.3).box(-0.14, 36.1, 0, 0.14, 36.8, 0.2); s.move(b, m.makeTranslation(x, 0, 0)); }
    for (const e of [-1, 1]) s.quad([e * 5.175 - 1.425, 31.5, 0], [e * 5.175 + 1.425, 31.5, 0], [e * 5.175 + 1.425, 37.4, 0], [e * 5.175 - 1.425, 37.4, 0]).box(e * 3.95 - 0.5, 31.5, 0, e * 3.95 + 0.5, 37.3, 0.3).box(e * 6 - 0.62, 31.5, 0, e * 6 + 0.62, 37.3, 0.36);
    s.as(L.shaft, 31.3, 6, 2); for (const x of [-1.25, 1.25]) s.lathe([[0.56, 31.5], [0.56, 32.1], [0.44, 32.25], [0.42, 34], [0.37, 36.7], [0.5, 36.85], [0.5, 37.3]], fine ? 10 : 6, x, 0.22);
    for (const x of [-2.5, 0, 2.5]) panes(s, 0.72, 32.7, 36.2, -0.5, arc, 0.85, x); face(s, side, (k * Math.PI) / 2, A);
  }
  const square = outline([[A, A], [A, -A], [-A, -A], [-A, A]]); s.as(L.stone, 31.3, 7, 1.7); sweep(s, square, sharp([[0, 37.3], [0.42, 37.35], [0.42, 37.8], [0.3, 37.85], [0.3, 38.3]])); s.as(L.teeth, 31.3, 7, 1.8); sweep(s, square, sharp([[0.3, 38.3], [0.46, 38.3], [0.46, 38.62]])); s.as(L.stone, 31.3, 7, 1.7); sweep(s, square, sharp([[0.46, 38.62], [1.2, 38.8], [1.2, 39.15], [1.42, 39.35], [1.42, 39.6], [0.15, 39.8]]));
  s.as(L.relief, 36, 6, 1); sweep(s, square, sharp([[0.15, 39.75], [0.15, 40.9], [0.32, 40.95], [0.32, 41.2], [-0.4, 41.2], [-0.4, 39.9]])); s.as(L.metal, 36, 6, 0.3).slab(A - 0.3, A - 0.3, 39.7, 39.95);
  if (fine) { for (let k = 0; k < 4; k++) { const b = s.count; s.as(L.stone, 31.3, 7, 1.7); for (let x = -6.8; x < 7; x += 0.97) s.box(x - 0.15, 38.64, 0.4, x + 0.15, 38.88, 1.14); s.as(L.relief, 36, 6, 1.4); for (const x of [-5.4, -1.8, 1.8, 5.4]) lion(s, x, 40.55, 0.3, 0.72); face(s, b, (k * Math.PI) / 2, A); } }
  s.as(L.metal, 36, 9, 0.6).lathe([[0.3, 39.9], [0.16, 40.6], [0.13, 44], [0.06, HOUSE.pole]], 7);
  s.move(from[0], m.makeTranslation(x0, 0, z0)); const to = s.mark(); for (const [x, z] of more) s.again(from, to, x - x0, 0, z - z0);
  // somebody sits or stands above every great column, sixteen in all: trades, sciences and arts
  for (const e of [-1, 1]) for (const f of [-1, 1]) {
    const mid = f > 0 ? 32.42 : -37.9, out = f > 0 ? 44.15 : -49.6; let k = 0;
    for (const [x, z, w] of [[e * 57 - 4.95, out + f * 0.45, f > 0 ? 0 : Math.PI], [e * 57 + 4.95, out + f * 0.45, f > 0 ? 0 : Math.PI], [e * (68.65 + 0.45), mid - 4.95, (e * Math.PI) / 2], [e * (68.65 + 0.45), mid + 4.95, (e * Math.PI) / 2]] as const) {
      s.as(L.stone, TOP - 2, 6, 1.3).slab(1.15, 1.15, TOP, TOP + 0.75, x, z); s.as(L.relief, TOP - 1, 6, 2); const b = s.count, sits = k++ % 2 === 0; s.somebody(sits ? 'seated' : 'muse', sits ? 2.7 : 3.4); face(s, b, w, 0, x, z, TOP + 0.75);
    }
  }
  return s.done();
}

/** The porch with its six columns and the stairs, and what rises behind its gable: a wall with garlands between two pillars that end in towers of ornament. In the coordinates of the house. */
export function housePorch(fine: boolean): BufferGeometry {
  const s = new Shape(), p = REICHSTAG_PLAN, rng = new Rng(1916), [first] = p.posts, Z = 49, B = 42.55, W = 16.1;
  // each step has its own little fall of light, or they would melt into one slope
  for (let k = 0; k < p.steps; k++) { const to = p.to + (p.steps - 1 - k) * p.tread, high = (p.floor - p.foot) / p.steps, w = p.w + (p.steps - 1 - k) * 0.02 /* never two walls in one plane */; s.as(k < p.steps - 1 ? L.relief : L.paving, p.foot + high * k, 0.2, 2.6).box(-w, -1.5, p.from - 0.5, w, p.foot + high * (k + 1), to); }
  s.as(L.line, 0, 1, 0.8); for (const x of [-p.w + 0.1, p.w - 0.1]) s.slab(0.05, (p.to - p.from) / 2, p.floor, p.floor + 0.04, x, (p.to + p.from) / 2);
  { const a = s.mark(); s.as(L.stone, p.floor, 9, 2.4).slab(p.pedestal, p.pedestal, 2, 5.1, first, p.row).slab(p.pedestal + 0.12, p.pedestal + 0.12, 5.1, 5.5, first, p.row).as(L.shaft, 5.2, 12, 2.9); corinthian(s, 1.12, 5.5, 22.9, fine, first, p.row, fine ? 20 : 9); const b = s.mark(); for (const x of p.posts.slice(1)) s.again(a, b, x - first, 0, 0); }
  // lamps in the ceiling between the columns, and beams of stone that carry it
  s.as(L.stone, 17, 8, 2).box(-W + 0.1, 23.3, B - 0.4, W - 0.1, 23.6, Z - 0.1); for (const x of [-13.6, -8.16, -2.72, 2.72, 8.16, 13.6]) s.box(x - 0.6, 22.9, B, x + 0.6, 23.4, Z - 0.3); s.as(L.lamp, 0, 1, 1.1); for (const x of [-10.88, -5.44, 0, 5.44, 10.88]) s.box(x - 0.2, 23.26, 45, x + 0.2, 23.34, 45.4);
  const way = outline([[-W, B], [-W, Z], [W, Z], [W, B]], true); s.as(L.stone, 20, 9, 2.2); sweep(s, way, sharp([[-0.9, 22.9], [0.1, 22.9], [0.1, 23.5], [0.18, 23.55], [0.18, 24.15], [0.3, 24.25], [0.3, 24.5], [0, 24.6], [0, 26.8], [0.2, 26.9]])); s.as(L.teeth, 20, 9, 2.2); sweep(s, way, sharp([[0.2, 26.9], [0.36, 26.9], [0.36, 27.22]])); s.as(L.stone, 20, 9, 2.2); sweep(s, way, sharp([[0.36, 27.22], [1, 27.38], [1, 27.62], [1.15, 27.76], [1.15, 27.95], [0, 28.05]]));
  s.as(L.stone, 26, 10, 1.9); pediment(s, W + 0.9, 28, 35.2, 40.6, Z + 0.05, 0.95, 0.6); s.as(L.metal, 27, 6, 0.3).gable(W + 0.6, 28, 35.3, 40.4, Z - 0.2);
  if (fine) {
    const a = Math.atan2(7.2, W + 0.9), long = Math.hypot(7.2, W + 0.9); s.as(L.stone, 26, 10, 2.1); for (let x = -16; x < 16.2; x += 1) s.box(x - 0.16, 27.24, Z + 0.3, x + 0.16, 27.44, Z + 0.95);
    for (const e of [-1, 1]) for (let k = 1; k < 18; k++) { const b = s.count; s.box(-0.16, -0.3, Z, 0.16, -0.06, Z + 0.8); s.move(b, m.makeTranslation(e * (W + 0.9 - Math.cos(a) * (k / 18) * long), 28 + Math.sin(a) * (k / 18) * long, 0).multiply(t.makeRotationZ(-e * a))); }
    // the relief: people around a great wreath of leaves
    s.as(L.relief, 27, 7, 3); for (let x = -12.2; x < 12.4; x += 1.25) if (Math.abs(x) > 1.6) figures(s, rng, x, x + 0.1, 28.25, Math.max(0.7, (1 - Math.abs(x) / 16.5) * 5), Z + 0.2, 9); for (let i = 0; i < 26; i++) { const w = (i / 26) * Math.PI * 2, r = 1.5; s.body([[Math.cos(w) * r, 31 + Math.sin(w) * r, Z + 0.15, 0.1, 0.12], [Math.cos(w + 0.2) * (r + 0.25), 31 + Math.sin(w + 0.2) * (r + 0.25), Z + 0.35, 0.2, 0.12], [Math.cos(w + 0.4) * (r + 0.3), 31 + Math.sin(w + 0.4) * (r + 0.3), Z + 0.2, 0.04, 0.05]], 5); } garland(s, -1.4, 1.4, 29.3, Z + 0.2, 0.5, 0.24); for (const e of [-1, 1]) garland(s, e * 12.6, e * 15, 28.9, Z + 0.1, 0.3, 0.16, 5);
  }
  // the two pillars beside the gable
  for (const x of [-HOUSE.turret[0], HOUSE.turret[0]]) {
    const z = HOUSE.turret[1], b = s.count; s.as(L.stone, TOP, 6, 1.4).slab(2.6, 2.6, TOP - 0.2, 28.4).slab(2.4, 2.4, 28.4, 30.2).slab(2.6, 2.6, 30.2, 30.5).slab(3, 3, 30.5, 30.8).slab(3.15, 3.15, 30.8, 31.05).slab(2.1, 2.1, 31.05, 33).slab(2.3, 2.3, 33, 33.3).slab(1.75, 1.75, 33.3, 33.7);
    s.as(L.relief, 31, 6, 1.7).slab(1.02, 1.02, 33.7, 37.6).slab(1.5, 1.5, 37.6, 37.9).slab(1.62, 1.62, 37.9, 38.15).slab(0.95, 0.95, 38.15, 38.6).lathe([[0.75, 38.6], [0.42, 38.8], [0.62, 39.15], [0.7, 39.5], [0.55, 39.85], [0.24, 40.1], [0.28, 40.3], [0.04, 40.9]], fine ? 14 : 7);
    if (fine) for (let k = 0; k < 4; k++) { const c = s.count; vine(s, 0.75, 33.9, 37.4, 0); lion(s, 0, 32.1, 1.12, 0.9); garland(s, -1.5, -0.4, 32.6, 1.12, 0.4, 0.15, 5); garland(s, 0.4, 1.5, 32.6, 1.12, 0.4, 0.15, 5); s.body([[1.02, 33.75, 0.02, 0.3, 0.3], [1.02, 34.6, 0.02, 0.16, 0.16], [1.02, 36.6, 0.02, 0.16, 0.16], [1.02, 37.5, 0.02, 0.32, 0.32]], 6); face(s, c, (k * Math.PI) / 2, 1.02); }
    s.move(b, m.makeTranslation(x, 0, z));
  }
  { // and the wall between them, whose garlands and lions look to the terrace
    const z = HOUSE.turret[1], w = HOUSE.turret[0] - 2.4; s.as(L.stone, TOP, 5, 1.3).box(-w, TOP - 0.2, z - 0.5, w, 31, z + 0.5).box(-w, 31, z - 0.8, w, 31.25, z + 0.7).box(-w, 31.25, z - 0.95, w, 31.5, z + 0.8); if (fine) { const b = s.count; s.as(L.relief, TOP, 5, 1.8); for (let k = 0; k < 6; k++) { const x = (k - 2.5) * 4.1; garland(s, x - 1.45, x + 1.45, 30.5, 0.06, 0.7, 0.26); lion(s, x, 30.45, 0.08, 0.8); } face(s, b, Math.PI, 0.5, 0, z); }
  }
  return s.done();
}

/** The whole house as it is seen from other parts of the city, where the models above are not loaded: a body with bright windows, the towers and a dome that glows. */
export function houseFar(): BufferGeometry {
  const s = new Shape(), way = outline([...HALF, ...FLIP]); s.as(L.stone, BASE, 12, 2.1); sweep(s, way, sharp([[0, FOOT], [0, 24.6], [1.1, 25.4], [1.1, 26], [0, 26.2], [0, TOP]])); lid(s, way, 0, TOP, 0, 0);
  for (let i = 0; i < way.length - 1; i++) {
    const p = way[i], q = way[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z), n = Math.round(l / 5.4); if (l < 5) continue; const from = s.count;
    for (let k = 0; k < n; k++) for (const [y0, y1] of [[6, 13], [16, 19.6]]) panes(s, 1.2, y0, y1, l > 39 ? 0.6 : 0.1, 0, (i + k) % 4 ? 0.9 : 0.4, ((k + 0.5) / n - 0.5) * l); face(s, from, Math.atan2((q.z - p.z) / l, -(q.x - p.x) / l), 0, (p.x + q.x) / 2, (p.z + q.z) / 2);
  }
  for (const [x, z] of TOWERS) { s.as(L.stone, TOP, 8, 1.8).slab(6.8, 6.8, TOP, 38.4, x, z).slab(7.8, 7.8, 38.4, 39.6, x, z).slab(6.8, 6.8, 39.6, 41.2, x, z); for (let k = 0; k < 4; k++) { const from = s.count; panes(s, 2.6, 32.7, 36.2, 0.1, 0, 0.9); face(s, from, (k * Math.PI) / 2, 6.8, x, z); } }
  s.as(L.stone, 5, 14, 2.4); for (const x of REICHSTAG_PLAN.posts) s.slab(1, 1, 1, HEAD, x, REICHSTAG_PLAN.row); s.box(-16.1, HEAD, 42, 16.1, 28, 49).gable(16.8, 28, 35.2, 40.6, 49.4);
  s.as(L.lamp, 0, 1, 0.13).lathe(Array.from({ length: 9 }, (_, i) => { const y = DOME.y + (DOME.high * i) / 8; return [Math.max(0.2, domeAt(y)), y] as const; }), 24); return s.done();
}
