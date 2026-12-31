import { type BufferGeometry, InstancedBufferAttribute, InstancedBufferGeometry, Sphere, Vector3 } from 'three';
import { Rng } from '@/utils/random';
import { coneAt, DOME, domeAt, DOME_ROWS, rampAt } from '../../city/dome';
import { roofPeople } from './LandmarksReichstagRoof';
import { type Look, Shape } from './LandmarksShape';

/** What the parts of the dome are made of, as looks of a Shape; LandmarksReichstagDomeLook.ts knows the same names. The panes of glass are a model of their own. */
export const DOME_LOOK = { floor: 'stone', white: 'white', steel: 'roof', mirror: 'gold', shade: 'copper', lamp: 'lamp', chamber: 'green', board: 'relief', dark: 'line' } as const satisfies Record<string, Look>;
type P3 = readonly [number, number, number];
const TAU = Math.PI * 2, { y: Y, r: R, sill, top, ribs, deck, climb, rail, turns, landing } = DOME, UP = Y + 0.08 + climb, STEP = TAU / ribs;
const p = (r: number, y: number, w: number, aside = 0): P3 => [r * Math.cos(w) - aside * Math.sin(w), y, r * Math.sin(w) + aside * Math.cos(w)];
/** Outwards from the glass at a height, as radius and height. */
function away(y: number): [number, number] { const e = 0.05, dr = domeAt(Math.min(top, y + e)) - domeAt(y - e), dy = Math.min(top, y + e) - y + e, l = Math.hypot(dr, dy); return [dy / l, -dr / l]; }

/** Everything solid of the dome: steel, ramps, the cone of mirrors with its sun shield, the platform and the floor. */
export function domeFrame(fine: boolean): BufferGeometry {
  const s = new Shape(), look = (k: keyof typeof DOME_LOOK, a = 0, b = 1, c = 0) => s.as(DOME_LOOK[k], a, b, c);
  /** a bar between two places of one rib, or two ribs at one height: `deep` inwards from the glass, `half` to each side */
  const inner = (y: number, by: number): [number, number] => { const [a, b] = away(y); return [domeAt(y) - a * by, y - b * by]; };
  // ---------------------------------------------------------------- 24 ribs that get slimmer towards the top, 17 rings, and the arms that hold the scales of glass
  const nodes = [Y, ...DOME_ROWS.filter((_, i) => fine || i % 2 === 0 || i === DOME.rows)];
  look('steel', 0);
  for (let k = 0; k < ribs; k++) {
    const w = (k + 0.5) * STEP;
    for (let i = 0; i + 1 < nodes.length; i++) {
      const [a, b] = [nodes[i], nodes[i + 1]], deep = (y: number) => 0.62 - 0.3 * ((y - Y) / DOME.high), wide = (y: number) => 0.13 - 0.05 * ((y - Y) / DOME.high), [oa, ob, ia, ib] = [inner(a, 0.06), inner(b, 0.06), inner(a, deep(a)), inner(b, deep(b))];
      for (const e of [-1, 1]) s.quad(p(...oa, w, e * wide(a)), p(...ia, w, e * wide(a)), p(...ib, w, e * wide(b)), p(...ob, w, e * wide(b)));
      s.quad(p(...ia, w, -wide(a)), p(...ia, w, wide(a)), p(...ib, w, wide(b)), p(...ib, w, -wide(b))).quad(p(...oa, w, -wide(a)), p(...oa, w, wide(a)), p(...ob, w, wide(b)), p(...ob, w, -wide(b)));
    }
    if (fine) for (const y of DOME_ROWS.slice(1, -1)) { const [a, b] = away(y), r = domeAt(y), at = (o: number, up: number): [number, number] => [r + a * o - b * up, y + b * o + a * up]; for (const e of [-0.05, 0.05]) s.quad(p(...at(-0.1, -0.14), w, e), p(...at(0.3, -0.2), w, e), p(...at(0.3, -0.08), w, e), p(...at(-0.1, 0.12), w, e)); s.quad(p(...at(0.3, -0.2), w, -0.05), p(...at(0.3, -0.2), w, 0.05), p(...at(0.3, -0.08), w, 0.05), p(...at(0.3, -0.08), w, -0.05)); }
    for (const y of DOME_ROWS) {
      const v = w + STEP, [a, b] = away(y), r = domeAt(y), at = (o: number, up: number): [number, number] => [r + a * o - b * up, y + b * o + a * up], [oa, ob, ia, ib] = [at(0.02, -0.07), at(0.02, 0.07), at(-0.24, -0.05), at(-0.24, 0.05)];
      s.quad(p(...oa, w), p(...oa, v), p(...ob, v), p(...ob, w)).quad(p(...ia, w), p(...ia, v), p(...ib, v), p(...ib, w)).quad(p(...oa, w), p(...oa, v), p(...ia, v), p(...ia, w)); if (fine) s.quad(p(...ob, w), p(...ob, v), p(...ib, v), p(...ib, w));
    }
    // posts of the glass wall below, and the two doors in it
    if (k % 12 !== 5) { const r = R - 0.15, v = w + STEP / 2; for (const e of [-0.04, 0.04]) s.quad(p(r, Y, v, e), p(r - 0.2, Y, v, e), p(r - 0.2, sill, v, e), p(r, sill, v, e)); }
    else for (const e of [-1, 1]) { const v = w + STEP / 2, x = e * DOME.door; s.quad(p(R, Y, v, x), p(R - 0.5, Y, v, x), p(R - 0.5, sill, v, x), p(R, sill, v, x)).quad(p(R, Y, v, x), p(R, Y, v, x + e * 0.14), p(R, sill, v, x + e * 0.14), p(R, sill, v, x)); if (e > 0) s.quad(p(R, Y + 2.2, v, -x), p(R, Y + 2.2, v, x), p(R, Y + 2.32, v, x), p(R, Y + 2.32, v, -x)); }
  }
  // the ring around the open top, with a grating inside of it
  const seg = fine ? 48 : 24, open = domeAt(top); look('steel', 0).lathe([[open + 0.3, top - 0.25], [open + 0.36, top + 0.2], [open + 0.36, top + 0.2], [open - 0.5, top + 0.32], [open - 0.5, top + 0.32], [open - 0.56, top - 0.2], [open - 0.56, top - 0.2], [open + 0.3, top - 0.25]], seg);
  look('lamp', 1, 1, 0.8).lathe([[open - 0.58, top - 0.12], [open - 0.58, top - 0.02]], seg);

  // ---------------------------------------------------------------- the two ramps: a deck, a smooth white underside, posts and a handrail
  const parts = fine ? 144 : 64, edges = [[0, 0], [1, 0], [1, 0], [1, -0.17], [1, -0.17], [0.76, -0.34], [0.24, -0.34], [0, -0.17], [0, -0.17], [0, 0]] as const;
  for (const which of [0, 1] as const) {
    const strip = (from: number, to: number) => s.sheet(parts, to - from, false, (i, j, o) => { const q = rampAt(i / parts, which), [a, b] = edges[from + j], r = q.in + a * DOME.wide; o.x = r * Math.cos(q.w); o.y = q.y + b; o.z = r * Math.sin(q.w); o.s = i; o.t = a; });
    look('floor', 1); strip(0, 1); look('white', 0); strip(2, 9);
    for (const side of [0, 1]) {
      const along = (up: number, half: number, flat: boolean) => s.sheet(parts, 1, false, (i, j, o) => { const q = rampAt(i / parts, which), r = (side ? q.out - 0.05 : q.in + 0.05) + (flat ? (j ? half : -half) : 0); o.x = r * Math.cos(q.w); o.y = q.y + up + (flat ? 0 : j ? half : -half); o.z = r * Math.sin(q.w); o.s = i; o.t = j; });
      look('steel', 1); along(rail, 0.035, true); along(rail - 0.015, 0.025, false);
      // small lamps below the handrail light up the way
      look('lamp', 2, 1, 0.5); along(rail - 0.05, 0.012, true);
      if (fine) { look('steel', 1); for (let i = 0, n = 92; i <= n; i++) { const q = rampAt(i / n, which), r = side ? q.out - 0.05 : q.in + 0.05; s.quad(p(r, q.y, q.w, -0.02), p(r, q.y, q.w, 0.02), p(r, q.y + rail, q.w, 0.02), p(r, q.y + rail, q.w, -0.02)).quad(p(r - 0.03, q.y, q.w), p(r + 0.03, q.y, q.w), p(r + 0.03, q.y + rail, q.w), p(r - 0.03, q.y + rail, q.w)); } }
    }
    // arms from every rib carry the ramp
    look('steel', 0); for (let k = 0; k < ribs * turns; k++) { const t = ((k + 0.5) * STEP - (DOME.start % STEP) + STEP) / (turns * TAU); if (t > 1) continue; const q = rampAt(t, which), r = domeAt(q.y) - 0.5; for (const e of [-0.05, 0.05]) s.quad(p(q.out - 0.4, q.y - 0.3, q.w, e), p(r, q.y - 0.22, q.w, e), p(r, q.y - 0.05, q.w, e), p(q.out - 0.4, q.y - 0.12, q.w, e)); }
    // the landing between the ramp and the platform
    const q = rampAt(1, which), pie = (r0: number, r1: number, y: number) => s.sheet(8, 1, false, (i, j, o) => { const w = q.w + (landing * i) / 8, r = j ? r1 : r0; o.x = r * Math.cos(w); o.y = y; o.z = r * Math.sin(w); o.s = o.x; o.t = o.z; });
    look('floor', 1); pie(deck - 0.6, q.out, UP); look('white', 0); pie(deck - 0.6, q.out, UP - 0.32); for (const [r0, r1] of [[q.out, q.out]]) s.sheet(8, 1, false, (i, j, o) => { const w = q.w + (landing * i) / 8; o.x = r0 * Math.cos(w); o.y = UP - (j ? 0 : 0.32); o.z = r1 * Math.sin(w); });
    s.quad(p(deck - 0.6, UP - 0.32, q.w + landing), p(q.out, UP - 0.32, q.w + landing), p(q.out, UP, q.w + landing), p(deck - 0.6, UP, q.w + landing));
    look('steel', 1); s.quad(p(deck, UP + rail - 0.04, q.w + landing), p(q.out, UP + rail - 0.04, q.w + landing), p(q.out, UP + rail + 0.03, q.w + landing), p(deck, UP + rail + 0.03, q.w + landing)); s.sheet(8, 1, false, (i, j, o) => { const w = q.w + (landing * i) / 8, r = q.out - (j ? 0.08 : 0); o.x = r * Math.cos(w); o.y = UP + rail; o.z = r * Math.sin(w); });
  }

  // ---------------------------------------------------------------- the platform with its round bench and the head of the cone in the middle
  look('floor', 1).lathe([[deck, UP], [DOME.bench, UP]], seg); look('white', 0).lathe([[DOME.cone[1], UP - 0.7], [deck, UP - 0.34], [deck, UP - 0.34], [deck, UP]], seg);
  look('white', 1).lathe([[DOME.bench - 0.15, UP], [DOME.bench - 0.1, UP + 0.4], [DOME.bench - 0.1, UP + 0.4], [DOME.bench, UP + 0.4], [DOME.bench, UP + 0.4], [DOME.bench, UP + 0.47], [DOME.bench, UP + 0.47], [DOME.cap + 0.15, UP + 0.47], [DOME.cap + 0.15, UP + 0.47], [DOME.cap, UP + 1.2], [DOME.cap - 0.2, UP + 1.25], [0.9, UP + 1], [0.9, UP + 1], [0.02, UP + 0.6]], seg);
  look('lamp', 1, 1, 0.9).lathe([[DOME.bench - 0.12, UP + 0.05], [DOME.bench - 0.115, UP + 0.12]], seg);
  { const free = Math.PI - landing, first = rampAt(1, 0).w + landing, n = seg / 2; for (const a of [0, Math.PI]) { look('steel', 1); s.sheet(n, 1, false, (i, j, o) => { const w = first + a + (free * i) / n, r = deck - (j ? 0.1 : 0.02); o.x = r * Math.cos(w); o.y = UP + rail; o.z = r * Math.sin(w); }); s.sheet(n, 1, false, (i, j, o) => { const w = first + a + (free * i) / n; o.x = (deck - 0.06) * Math.cos(w); o.y = UP + rail - (j ? 0 : 0.05); o.z = (deck - 0.06) * Math.sin(w); }); if (fine) for (let i = 0; i <= 14; i++) { const w = first + a + (free * i) / 14; s.quad(p(deck - 0.06, UP, w, -0.02), p(deck - 0.06, UP, w, 0.02), p(deck - 0.06, UP + rail, w, 0.02), p(deck - 0.06, UP + rail, w, -0.02)); } } }

  // ---------------------------------------------------------------- the cone: 360 flat mirrors that hang in twelve columns before a dark core, and the sun shield that goes round it
  const [around, high] = DOME.panes, rows = (i: number) => Y + 0.5 + ((DOME.head - Y - 0.5) * i) / high;
  look('dark').lathe(Array.from({ length: 9 }, (_, i) => { const y = Y + ((DOME.head - Y) * i) / 8; return [Math.max(0.4, coneAt(y) - 0.4), y] as const; }), around);
  for (let i = 0; i < high; i++) for (let k = 0; k < around; k++) { const y0 = rows(i), y1 = y0 + (rows(i + 1) - y0) * 0.86, a = ((k + 0.03) / around) * TAU, b = ((k + 0.97) / around) * TAU, r0 = coneAt(y0) + 0.02, r1 = coneAt(y1) + 0.1; look('mirror', i, k, 1).quad(p(r0, y0, b), p(r0, y0, a), p(r1, y1, a), p(r1, y1, b)); }
  look('steel', 1); for (let k = 0; k < around; k++) for (let i = 0; i < 8; i++) { const y = (j: number) => Y + ((DOME.head - Y) * j) / 8, w = (k / around) * TAU; s.quad(p(coneAt(y(i)) - 0.04, y(i), w, -0.045), p(coneAt(y(i)) - 0.04, y(i), w, 0.045), p(coneAt(y(i + 1)) - 0.04, y(i + 1), w, 0.045), p(coneAt(y(i + 1)) - 0.04, y(i + 1), w, -0.045)); }
  s.lathe([[DOME.cone[1] + 0.1, DOME.head - 0.12], [DOME.cone[1] + 0.35, DOME.head], [DOME.cone[1], UP - 0.7]], seg);
  { const from = Y + 4.5, to = DOME.head - 0.8, n = fine ? 26 : 16, r = (y: number) => coneAt(y) + 1.15, half = 0.52, y = (i: number) => from + ((to - from) * i) / n;
    look('shade'); for (let i = 0; i < n; i++) s.sheet(6, 1, false, (k, j, o) => { const w = -half + (half * k) / 3, q = r(y(i)) + (j ? 0.42 : 0); o.x = q * Math.cos(w); o.y = y(i) + (j ? 0.1 : 0); o.z = q * Math.sin(w); });
    look('steel', 3); for (const w of [-half, 0, half]) for (let i = 0; i < n; i += 2) for (const e of [-0.05, 0.05]) s.quad(p(r(y(i)), y(i), w, e), p(r(y(i)) + 0.3, y(i), w, e), p(r(y(i + 2)) + 0.3, y(i + 2), w, e), p(r(y(i + 2)), y(i + 2), w, e)); }

  // ---------------------------------------------------------------- the floor with the glass over the chamber, its rail with the boards that tell the story of the house, and the trench outside with its balustrade
  look('floor', 0).lathe([[DOME.out + 0.2, Y + 0.04], [DOME.ring, Y + 0.04]], seg); look('chamber').sheet(seg, 1, true, (i, j, o) => { const w = -(i / seg) * TAU, r = j ? DOME.ring - 0.4 : 1.2; o.x = r * Math.cos(w); o.y = Y + 0.1; o.z = r * Math.sin(w); o.s = i / seg; o.t = r; });
  look('white', 1).lathe([[DOME.ring, Y], [DOME.ring, Y + 0.72]], seg); look('board').sheet(seg, 1, true, (i, j, o) => { const w = -(i / seg) * TAU, r = DOME.ring - (j ? 0.34 : 0); o.x = r * Math.cos(w); o.y = Y + (j ? 1.1 : 0.72); o.z = r * Math.sin(w); o.s = (i / seg) * TAU * DOME.ring; o.t = j; });
  look('steel', 1).lathe([[DOME.ring - 0.42, Y + 1.1], [DOME.ring - 0.32, Y + 1.12]], seg).lathe([[DOME.ring - 0.4, Y], [DOME.ring - 0.4, Y + 1.1]], seg);
  look('dark').lathe([[R - 0.2, Y + 0.06], [R + 0.9, Y + 0.06]], seg); look('white', 2).lathe([[DOME.out + 0.2, Y - 0.1], [DOME.out + 0.2, Y + 0.24], [DOME.out + 0.2, Y + 0.24], [DOME.out - 0.2, Y + 0.24], [DOME.out - 0.2, Y + 0.24], [DOME.out - 0.2, Y]], seg);
  // the balustrade is open at the doors
  const gap = DOME.door / DOME.out; look('steel', 1); for (const a of [Math.PI / 2, -Math.PI / 2]) { const n = seg / 2, at = (i: number) => a + gap + ((Math.PI - gap * 2) * i) / n; s.sheet(n, 1, false, (i, j, o) => { const r = DOME.out + (j ? 0.05 : -0.05); o.x = r * Math.cos(at(i)); o.y = Y + 1.2; o.z = r * Math.sin(at(i)); }); s.sheet(n, 1, false, (i, j, o) => { o.x = DOME.out * Math.cos(at(i)); o.y = Y + (j ? 1.2 : 1.13); o.z = DOME.out * Math.sin(at(i)); }); for (let i = 0; i <= n; i++) s.quad(p(DOME.out, Y, at(i), -0.025), p(DOME.out, Y, at(i), 0.025), p(DOME.out, Y + 1.2, at(i), 0.025), p(DOME.out, Y + 1.2, at(i), -0.025)); }
  return s.done();
}

/** The glass alone: 408 panes that lie over each other like scales, the wall below them, and the glass of the rails. Each pane knows its width at both ends and its height; `uv` are metres from the middle of its foot. */
export function domeGlass(fine: boolean): BufferGeometry {
  const s = new Shape();
  const pane = (y0: number, y1: number, r0: number, r1: number, w: number, from: number, to: number, kind: Look) => {
    const h = Math.hypot(y1 - y0, r1 - r0), wide = [r0, r1].map((r) => (to - from) * r) as [number, number];
    s.as(kind, wide[0] / 2, wide[1] / 2, h).sheet(1, 1, false, (i, j, o) => { const r = j ? r1 : r0, a = w + from, b = w + to, q = i ? a : b, [x, y, z] = p(r, j ? y1 : y0, q); o.x = x; o.y = y; o.z = z; o.s = (i ? -0.5 : 0.5) * wide[j]; o.t = j * h; });
  };
  const half = STEP / 2 - 0.0012;
  for (let k = 0; k < ribs; k++) {
    const w = k * STEP;
    for (let i = 0; i < DOME.rows; i++) { const [a, b] = [DOME_ROWS[i], DOME_ROWS[i + 1]], n = away(a), m = away(b), low = 0.3, over = 0.16; pane(a + n[1] * low - n[0] * over, b + m[1] * 0.1, domeAt(a) + n[0] * low + n[1] * over, domeAt(b) + m[0] * 0.1, w, -half, half, 'stone'); }
    if (k % 12 !== 6) for (const e of [0, 1]) pane(Y, sill, R - 0.06, R - 0.06, w, e ? 0.003 : -half, e ? half : -0.003, 'shaft');
    else { const q = DOME.door / R; pane(Y, sill, R - 0.06, R - 0.06, w, -half, -q, 'shaft'); pane(Y, sill, R - 0.06, R - 0.06, w, q, half, 'shaft'); pane(Y + 2.32, sill, R - 0.06, R - 0.06, w, -q, q, 'shaft'); }
  }
  if (!fine) return s.done();
  // rails: along both sides of the ramps, around the platform and outside
  s.as('relief', 1, 1, rail); const band = (n: number, at: (i: number) => readonly [r: number, y: number, w: number]) => s.sheet(n, 1, false, (i, j, o) => { const [r, y, w] = at(i); o.x = r * Math.cos(w); o.y = y + (j ? rail - 0.08 : 0.06); o.z = r * Math.sin(w); o.s = r * w; o.t = j; });
  for (const which of [0, 1] as const) for (const side of [0, 1]) band(96, (i) => { const q = rampAt(i / 96, which); return [side ? q.out - 0.05 : q.in + 0.05, q.y, q.w]; });
  const free = Math.PI - landing, first = rampAt(1, 0).w + landing, gap = DOME.door / DOME.out; for (const a of [0, Math.PI]) { band(18, (i) => [deck - 0.06, UP, first + a + (free * i) / 18]); band(24, (i) => [DOME.out, Y + 0.12, a + Math.PI / 2 + gap + ((Math.PI - gap * 2) * i) / 24]); }
  return s.done();
}

/** One visitor of the dome, on the feet and looking to +z, many times: `aWay` is where on the ramps they begin, how fast they walk and in which direction, how far to the side, and a number of their own; `aAt` is a place and a turn for whoever stands still. */
export function domeGuests(fine: boolean): InstancedBufferGeometry {
  const s = new Shape(), n = fine ? 6 : 4; s.as('stone');
  for (const e of [-1, 1]) { s.body([[e * 0.1, 0.03, 0.05, 0.05, 0.11], [e * 0.1, 0.1, 0, 0.055, 0.06], [e * 0.1, 0.48, 0.01, 0.065, 0.07], [e * 0.1, 0.88, 0, 0.09, 0.1]], n); s.body([[e * 0.25, 0.82, 0.05, 0.035, 0.04], [e * 0.26, 1.12, 0, 0.045, 0.05], [e * 0.2, 1.42, 0, 0.06, 0.06]], n); }
  s.body([[0, 0.82, 0, 0.17, 0.12], [0, 1.08, 0, 0.16, 0.11], [0, 1.36, 0, 0.21, 0.12], [0, 1.47, 0, 0.09, 0.07], [0, 1.53, 0, 0.05, 0.05]], n + 2); s.body([[0, 1.5, 0.01, 0.06, 0.06], [0, 1.58, 0.01, 0.085, 0.1], [0, 1.68, 0, 0.09, 0.105], [0, 1.76, -0.01, 0.055, 0.07]], n + 2);
  const one = s.done(), g = new InstancedBufferGeometry(), rng = new Rng(1999), way: number[] = [], at: number[] = [], walk = fine ? 58 : 22, stand = fine ? 34 : 12;
  for (const k of ['position', 'normal']) g.setAttribute(k, one.getAttribute(k)); g.setIndex(one.index);
  // up one ramp and down the other, some of them in pairs
  for (let i = 0; i < walk; i++) { const which = i % 2, two = i % 6 === 2 || i % 6 === 3 ? way[way.length - 8] : 0; way.push(two && i > 3 ? two + 0.0006 : which + rng.range(0.01, 0.98), (which ? -1 : 1) * 0.72, two ? 0.72 : rng.range(0.24, 0.6), rng.next()); at.push(0, 0, 0, 0); }
  for (let i = 0; i < stand; i++) { const up = i % 2 === 0, w = rng.range(0, TAU), r = up ? (i % 3 ? deck - 0.45 : DOME.bench + 0.5) : i % 3 ? DOME.ring + 0.5 : rng.range(9, 14), out = up && i % 3; way.push(0, 0, 0, rng.next()); at.push(r * Math.cos(w), up ? UP : Y + 0.05, r * Math.sin(w), Math.atan2(Math.cos(w), Math.sin(w)) + (out ? 0 : Math.PI) + rng.range(-0.5, 0.5)); }
  // and some on the roof around it
  for (const [i, [x, y, z, w]] of roofPeople().entries()) if (fine || i % 3 === 0) { way.push(0, 0, 0, rng.next()); at.push(x, y, z, w); }
  g.setAttribute('aWay', new InstancedBufferAttribute(new Float32Array(way), 4)); g.setAttribute('aAt', new InstancedBufferAttribute(new Float32Array(at), 4)); g.instanceCount = at.length / 4; g.boundingSphere = new Sphere(new Vector3(0, Y + 9, 0), 75);
  return g;
}
