import { type BufferGeometry, BufferGeometry as Geometry, Float32BufferAttribute } from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Reach } from './CarsModel';
import { KIND } from './CarsTraffic';

/** What a face is made of: the shader paints lamps, seams, windows and strips of light onto it. */
export const PART = { paint: 0, glass: 1, front: 2, tail: 3, sill: 4, under: 5, jet: 6, window: 7, flag: 8, beacon: 9, tube: 10, taxi: 11, dark: 12, /** the picture of a model */ skin: 13, lamp: 14, rear: 15 } as const;
/** Pictures on the sheet that is drawn in CarsLook, none is 0. */
export const CELL = { none: 0, parcel: 1, line: 2, office: 3, taxi: 4, flag: 5, detour: 6, horn: 7, seat: 8, plate: 9, /** on the tram and the boats */ tram: 10, boat: 11, duck: 12, sweep: 13, promise: 14, wait: 15, /** stickers */ duty: 16, taxed: 17, rule: 18 } as const;
/** Where a car has its lamps: metres from its middle, from its floor and to the sides, in front and behind. */
export const LAMPS: readonly (readonly [front: number, y: number, x: number, tail: number, y: number, x: number])[] = [
  [1.8, 0.62, 0.72, -1.8, 0.62, 0.78], [2.2, 0.5, 0.42, -2.25, 0.62, 0.55], [2.1, 0.42, 0.34, -2.1, 0.98, 0.5], [2.5, 0.82, 0.82, -2.6, 0.62, 0.92], [3.05, 0.5, 0.42, -3.1, 0.62, 0.55], [2.2, 0.5, 0.8, -2.35, 0.72, 0.8], [5.1, 0.9, 1, -5.2, 0.7, 1.12],
  [1.78, 0.62, 0.53, -1.84, 0.71, 0.7], [2.1, 0.68, 0.66, -2.36, 0.66, 0.78], [2.55, 0.79, 0.8, -2.68, 0.56, 0.84],
  // both halves of the tram and the two boats (RidesPlan): what they do not have lies deep in the ground
  [10.45, 1.13, 0.76, 0, -60, 0], [0, -60, 0, -10.45, 1.13, 0.5], [3.1, 1.75, 0.12, 0, -60, 0], [3.1, 1.75, 0.12, 0, -60, 0],
];

/** A cut across a body: metres to the front, then half its width and the height at each edge, from the floor up to the middle of the roof. */
type Cut = readonly [z: number, ...ring: number[]];
/** What is on a face: the part, and for a picture its number and the place it covers, from front to back and from bottom to top. */
type Look = readonly [part: number, cell?: number, z0?: number, z1?: number, y0?: number, y1?: number];

export class Shell {
  private readonly pos: number[] = []; private readonly info: number[] = [];
  /** Four corners in a row; the side that looks away from `from` is the outer one. */
  quad(c: readonly (readonly [number, number, number])[], from: readonly [number, number, number], info: (x: number, y: number, z: number, i: number) => readonly [number, number, number, number]) {
    const [a, b, , d] = c, e = c[2], m = [0, 1, 2].map((k) => (a[k] + b[k] + e[k] + d[k]) / 4 - from[k]), u = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], v = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const out = (u[1] * v[2] - u[2] * v[1]) * m[0] + (u[2] * v[0] - u[0] * v[2]) * m[1] + (u[0] * v[1] - u[1] * v[0]) * m[2] > 0;
    for (const i of out ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
      this.pos.push(...c[i]); this.info.push(...info(c[i][0], c[i][1], c[i][2], i));
    }
  }
  /** Skin over a row of cuts, both sides alike, with a face in front and one behind. */
  hull(cuts: readonly Cut[], look: (edge: number, span: number) => Look, front: (edge: number) => Look, back: (edge: number) => Look) {
    const n = (cuts[0].length - 1) / 2, last = cuts.length - 1, at = (s: number, k: number, side: number) => [side * cuts[s][1 + k * 2], cuts[s][2 + k * 2], cuts[s][0]] as const;
    for (let s = 0; s < last; s++) for (let k = 0; k < n - 1; k++) for (const side of [1, -1]) {
      const [part, cell = 0, z0 = 1, z1 = 0, y0 = 0, y1 = 1] = look(k, s), mid = (cuts[s][2] + cuts[s][n * 2]) / 2;
      this.quad([at(s, k, side), at(s, k + 1, side), at(s + 1, k + 1, side), at(s + 1, k, side)], [0, mid, (cuts[s][0] + cuts[s + 1][0]) / 2],
        // letters run from left to right on both sides
        (_, y, z, i) => (cell ? [part, cell, side > 0 ? (z0 - z) / (z0 - z1) : (z - z1) / (z0 - z1), (y - y0) / (y1 - y0)] : [part, 0, z, i === 1 || i === 2 ? 1 : 0]));
    }
    for (const [s, dir, face] of [[0, 1, front], [last, -1, back]] as const) for (let k = 0; k < n - 1; k++) {
      const [part, cell = 0, x0 = -1, x1 = 1, y0 = cuts[s][2], y1 = cuts[s][n * 2]] = face(k), w = Math.max(...cuts[s].slice(1).filter((_, i) => i % 2 === 0));
      this.quad([at(s, k, -1), at(s, k, 1), at(s, k + 1, 1), at(s, k + 1, -1)], [0, 0, cuts[s][0] - dir * 4], (x, y) => [part, cell, cell ? (x * dir - x0) / (x1 - x0) : x / w, (y - y0) / (y1 - y0)]);
    }
  }
  /** A box; its upper side may be shorter and moved to the back. A picture goes onto the faces in front and behind, or onto those at the sides. */
  box(part: number, [x, y, z]: readonly [number, number, number], [w, h, l]: readonly [number, number, number], { top = 1, long = 1, shift = 0, cell = 0, side = false } = {}) {
    const p = (a: number, b: number, c: number) => [x + (a * w * (b > 0 ? top : 1)) / 2, y + (b * h) / 2, z + (c * l * (b > 0 ? long : 1)) / 2 - (b > 0 ? shift : 0)] as const, flat = [part, 0, 0, 0] as const;
    for (const d of [1, -1]) {
      const pic = (i: number, on: boolean) => (cell && on ? ([part, cell, i === 1 || i === 2 ? 1 : 0, i > 1 ? 1 : 0] as const) : flat);
      this.quad([p(-d, -1, d), p(d, -1, d), p(d, 1, d), p(-d, 1, d)], [x, y, z], (_a, _b, _c, i) => pic(i, !side));
      this.quad([p(d, -1, d), p(d, -1, -d), p(d, 1, -d), p(d, 1, d)], [x, y, z], (_a, _b, _c, i) => pic(i, side));
      this.quad([p(-1, d, -1), p(1, d, -1), p(1, d, 1), p(-1, d, 1)], [x, y, z], () => flat);
    }
  }
  /** One of the things that carry a car: a short pipe with a ring of light in it. */
  jet(x: number, y: number, z: number, r: number, h: number, sides = 8) {
    const p = (i: number, s: number, up: number) => [x + Math.cos((i / sides) * 6.2832) * r * s, y + up, z + Math.sin((i / sides) * 6.2832) * r * s] as const;
    for (const d of [1, -1]) for (let i = 0; i < sides; i++) this.quad([p(i, 0.86, 0), p(i + 1, 0.86, 0), p(i + 1, 1, h), p(i, 1, h)].map(([a, b, c]) => [a * (d < 0 ? -1 : 1), b, c] as const), [x * d, y + h / 2, z], () => [PART.dark, 0, 0, 0]);
    for (const d of [1, -1]) for (let i = 0; i < sides; i += 2) this.quad([[x * d, y, z], ...[p(i, 0.86, 0), p(i + 1, 0.86, 0), p(i + 2, 0.86, 0)].map(([a, b, c]) => [a * d, b, c] as const)], [x * d, y + 1, z], (a, _, c) => [PART.jet, 0, (a - x * d) / r / 0.86, (c - z) / r / 0.86]);
  }
  done(): BufferGeometry {
    const g = new Geometry(); g.setAttribute('position', new Float32BufferAttribute(this.pos, 3)); g.setAttribute('aInfo', new Float32BufferAttribute(this.info, 4));
    return toCreasedNormals(g, 0.5);
  }
}

const { paint, glass, front, tail, sill, under, window: pane, dark } = PART;
/** The usual car: floor, sill, door, shoulder, window, roof. `cabin` says between which cuts there is glass, `roof` between which of these the roof is closed. */
const usual = (cabin: readonly [number, number], roof: readonly [number, number]) => (edge: number, span: number): Look => {
  if (edge < 2) return [edge ? sill : under];
  const in1 = span >= cabin[0] && span < cabin[1], closed = span >= roof[0] && span < roof[1];
  return [(edge === 4 && in1) || (edge === 5 && in1 && !closed) ? glass : paint];
};
const lamp = (part: number) => (): Look => [part];

function sedan(): BufferGeometry {
  const s = new Shell();
  s.hull([
    [2.4, 0, 0.27, 0.5, 0.27, 0.78, 0.33, 0.82, 0.45, 0.74, 0.52, 0.5, 0.54, 0, 0.55],
    [2.02, 0, 0.14, 0.62, 0.14, 0.93, 0.23, 0.97, 0.52, 0.86, 0.62, 0.55, 0.66, 0, 0.67],
    [1.2, 0, 0.09, 0.66, 0.09, 0.96, 0.19, 1, 0.6, 0.88, 0.72, 0.62, 0.77, 0, 0.79],
    [0.2, 0, 0.09, 0.66, 0.09, 0.94, 0.19, 0.98, 0.65, 0.87, 0.78, 0.6, 1.27, 0, 1.31],
    [-0.8, 0, 0.09, 0.66, 0.09, 0.94, 0.19, 0.98, 0.69, 0.87, 0.82, 0.59, 1.31, 0, 1.35],
    [-1.85, 0, 0.12, 0.64, 0.12, 0.95, 0.23, 0.99, 0.74, 0.88, 0.87, 0.64, 0.96, 0, 0.98],
    [-2.28, 0, 0.24, 0.58, 0.24, 0.9, 0.33, 0.94, 0.76, 0.87, 0.9, 0.66, 0.95, 0, 0.96],
    [-2.4, 0, 0.34, 0.5, 0.34, 0.84, 0.42, 0.88, 0.68, 0.8, 0.8, 0.6, 0.83, 0, 0.84],
  ], usual([2, 5], [3, 4]), lamp(front), lamp(tail));
  s.jet(0.7, 0, 1.45, 0.36, 0.2); s.jet(0.7, 0, -1.45, 0.38, 0.2);
  for (const x of [-1, 1]) { s.box(dark, [x * 0.99, 0.86, 0.72], [0.2, 0.1, 0.12], { long: 0.6 }); s.box(PART.tube, [x * 0.36, 0.075, -0.05], [0.05, 0.03, 3.2]); s.box(PART.tube, [x * 0.965, 0.235, -0.3], [0.03, 0.035, 3]); s.box(PART.taxi, [x * 0.985, 0.47, -0.33], [0.012, 0.17, 1.5], { cell: CELL.detour, side: true }); }
  s.box(PART.taxi, [0, 1.47, -0.3], [0.86, 0.24, 0.2], { top: 0.94, long: 0.6, cell: CELL.taxi });
  return s.done();
}
function racer(): BufferGeometry {
  const s = new Shell();
  s.hull([
    [2.25, 0, 0.21, 0.42, 0.21, 0.7, 0.24, 0.76, 0.3, 0.66, 0.35, 0.4, 0.37, 0, 0.38],
    [1.5, 0, 0.08, 0.6, 0.08, 0.94, 0.16, 1, 0.42, 0.84, 0.48, 0.5, 0.49, 0, 0.5],
    [0.72, 0, 0.06, 0.64, 0.06, 0.88, 0.14, 0.96, 0.5, 0.78, 0.6, 0.56, 0.64, 0, 0.66],
    [-0.4, 0, 0.06, 0.64, 0.06, 0.84, 0.14, 0.94, 0.56, 0.78, 0.67, 0.5, 0.98, 0, 1.01],
    [-1.35, 0, 0.08, 0.64, 0.08, 0.92, 0.2, 1, 0.62, 0.88, 0.75, 0.48, 0.84, 0, 0.87],
    [-2.02, 0, 0.2, 0.6, 0.2, 0.92, 0.31, 0.98, 0.65, 0.88, 0.77, 0.6, 0.78, 0, 0.79],
    [-2.25, 0, 0.32, 0.5, 0.32, 0.84, 0.39, 0.9, 0.58, 0.8, 0.68, 0.55, 0.69, 0, 0.7],
  ], usual([2, 4], [9, 9]), lamp(front), lamp(tail));
  s.jet(0.68, 0, 1.3, 0.34, 0.2); s.jet(0.68, 0, -1.4, 0.44, 0.24);
  s.box(dark, [0, 1.04, -2.02], [1.86, 0.05, 0.36], { long: 0.7, shift: 0.05 }); s.box(PART.tube, [0, 1.04, -2.21], [1.7, 0.03, 0.02]);
  for (const x of [-1, 1]) { s.box(dark, [x * 0.62, 0.9, -1.98], [0.05, 0.28, 0.24], { shift: 0.08 }); s.box(dark, [x * 0.93, 1.05, -2.02], [0.04, 0.2, 0.42], { long: 0.7 }); s.box(dark, [x * 1, 0.24, -0.35], [0.05, 0.2, 1.7], { long: 0.7, shift: 0.2 }); s.box(PART.tube, [x * 0.4, 0.05, 0], [0.05, 0.03, 2.6]); s.box(PART.tube, [x * 1.03, 0.36, -0.42], [0.02, 0.03, 1.5]); s.box(PART.tube, [x * 0.952, 1.05, -2.02], [0.012, 0.16, 0.03]); }
  s.box(dark, [0, 0.98, -0.95], [0.32, 0.16, 0.7], { top: 0.5, long: 0.5, shift: 0.12 });
  return s.done();
}
function limo(): BufferGeometry {
  const s = new Shell();
  s.hull([
    [3.3, 0, 0.26, 0.55, 0.26, 0.84, 0.31, 0.88, 0.5, 0.82, 0.64, 0.6, 0.68, 0, 0.7],
    [3, 0, 0.14, 0.64, 0.14, 0.95, 0.22, 1, 0.56, 0.9, 0.7, 0.6, 0.75, 0, 0.77],
    [1.75, 0, 0.09, 0.66, 0.09, 0.97, 0.19, 1, 0.62, 0.9, 0.76, 0.66, 0.82, 0, 0.84],
    [1.05, 0, 0.09, 0.66, 0.09, 0.96, 0.19, 0.99, 0.65, 0.9, 0.79, 0.66, 1.34, 0, 1.37],
    [-1.55, 0, 0.09, 0.66, 0.09, 0.96, 0.19, 0.99, 0.67, 0.9, 0.81, 0.66, 1.37, 0, 1.4],
    [-2.3, 0, 0.12, 0.66, 0.12, 0.96, 0.21, 0.99, 0.68, 0.89, 0.82, 0.68, 0.9, 0, 0.92],
    [-3.16, 0, 0.2, 0.62, 0.2, 0.93, 0.29, 0.97, 0.7, 0.88, 0.83, 0.68, 0.87, 0, 0.88],
    [-3.3, 0, 0.3, 0.54, 0.3, 0.88, 0.38, 0.92, 0.64, 0.84, 0.76, 0.62, 0.79, 0, 0.8],
  ], usual([2, 5], [3, 4]), lamp(front), lamp(tail));
  s.jet(0.7, 0, 2.2, 0.38, 0.2); s.jet(0.7, 0, 0, 0.34, 0.2); s.jet(0.7, 0, -2.2, 0.38, 0.2);
  for (const x of [-1, 1]) {
    s.box(PART.tube, [x * 0.36, 0.075, 0], [0.05, 0.03, 4.8]); s.box(PART.tube, [x * 0.97, 0.225, -0.3], [0.03, 0.035, 4.2]); s.box(dark, [x * 0.84, 0.94, 2.7], [0.022, 0.56, 0.022]);
    // cloth is seen from both sides
    for (const from of [0, x * 2]) for (let i = 0; i < 4; i++) s.quad([[x * 0.84, 0.86, 2.68 - i * 0.14], [x * 0.84, 1.2, 2.68 - i * 0.14], [x * 0.84, 1.2, 2.54 - i * 0.14], [x * 0.84, 0.86, 2.54 - i * 0.14]], [from, 1, 2.6], (_, y, z) => [PART.flag, CELL.flag, (2.68 - z) / 0.56, (y - 0.86) / 0.34]);
  }
  return s.done();
}
function van(): BufferGeometry {
  const s = new Shell(), body = usual([1, 3], [2, 9]);
  s.hull([
    [2.7, 0, 0.24, 0.55, 0.24, 0.86, 0.3, 0.92, 0.52, 0.86, 0.72, 0.68, 0.8, 0, 0.82],
    [2.3, 0, 0.12, 0.66, 0.12, 0.96, 0.21, 1.01, 0.62, 0.95, 0.92, 0.74, 1, 0, 1.03],
    [1.42, 0, 0.08, 0.68, 0.08, 0.98, 0.17, 1.03, 0.7, 0.98, 1.04, 0.82, 1.78, 0, 1.83],
    [0.62, 0, 0.08, 0.68, 0.08, 0.98, 0.17, 1.03, 0.7, 0.99, 1.04, 0.86, 1.84, 0, 1.89],
    [-2.52, 0, 0.08, 0.68, 0.08, 0.98, 0.17, 1.03, 0.7, 1, 1.04, 0.88, 1.88, 0, 1.93],
    [-2.7, 0, 0.2, 0.6, 0.2, 0.93, 0.27, 0.98, 0.7, 0.95, 1.04, 0.83, 1.8, 0, 1.84],
  ], (edge, span) => (edge === 4 && span === 3 ? [paint, CELL.parcel, 0.42, -2.36, 1.2, 1.7] : edge === 5 && span === 1 ? [glass] : body(edge, span)), lamp(front), (edge) => (edge === 4 ? [paint, CELL.horn, -0.62, 0.62, 1.24, 1.5] : edge > 3 ? [paint] : [tail, 0, -1, 1, 0.16, 1.04]));
  s.jet(0.72, 0, 1.6, 0.4, 0.2); s.jet(0.72, 0, -1.6, 0.42, 0.2);
  s.box(dark, [0, 1.93, -0.4], [1.1, 0.1, 1.5], { top: 0.8, long: 0.8 });
  for (const x of [-1, 1]) { s.box(dark, [x * 1.07, 1.12, 1.52], [0.16, 0.22, 0.12]); s.box(PART.tube, [x * 0.36, 0.065, 0], [0.05, 0.03, 3.4]); s.box(PART.tube, [x * 0.995, 0.21, -0.2], [0.03, 0.035, 3.6]); s.box(PART.tube, [x * 0.86, 1.86, -0.95], [0.03, 0.03, 2.9]); }
  return s.done();
}
function patrol(): BufferGeometry {
  const s = new Shell(), body = usual([2, 5], [3, 5]);
  s.hull([
    [2.4, 0, 0.26, 0.55, 0.26, 0.86, 0.32, 0.91, 0.56, 0.84, 0.74, 0.62, 0.79, 0, 0.8],
    [2.1, 0, 0.13, 0.66, 0.13, 0.97, 0.22, 1.01, 0.62, 0.93, 0.84, 0.64, 0.89, 0, 0.91],
    [1.25, 0, 0.09, 0.68, 0.09, 0.98, 0.18, 1.03, 0.7, 0.94, 0.92, 0.68, 0.97, 0, 0.99],
    [0.55, 0, 0.09, 0.68, 0.09, 0.98, 0.18, 1.03, 0.72, 0.94, 0.95, 0.72, 1.5, 0, 1.54],
    [-1.75, 0, 0.09, 0.68, 0.09, 0.98, 0.18, 1.03, 0.76, 0.95, 0.99, 0.74, 1.52, 0, 1.56],
    [-2.28, 0, 0.16, 0.64, 0.16, 0.95, 0.25, 1, 0.76, 0.93, 0.98, 0.74, 1.18, 0, 1.22],
    [-2.4, 0, 0.28, 0.58, 0.28, 0.9, 0.36, 0.94, 0.72, 0.88, 0.92, 0.7, 1.02, 0, 1.05],
  ], (edge, span) => (edge === 2 && span === 3 ? [paint, CELL.office, 0.42, -1.62, 0.34, 0.66] : edge === 5 && span === 5 ? [glass] : body(edge, span)), lamp(front), lamp(tail));
  s.jet(0.72, 0, 1.45, 0.4, 0.2); s.jet(0.72, 0, -1.45, 0.4, 0.2);
  s.box(dark, [0, 1.6, 0.1], [1.2, 0.05, 0.3]); for (const x of [-1, 1]) { s.box(PART.beacon, [x * 0.38, 1.68, 0.1], [0.42, 0.13, 0.24], { top: 0.9, long: 0.7 }); s.box(dark, [x * 1.03, 1, 0.9], [0.18, 0.13, 0.12]); s.box(PART.tube, [x * 0.36, 0.075, 0], [0.05, 0.03, 3]); s.box(PART.tube, [x * 0.995, 0.22, -0.2], [0.03, 0.035, 3]); }
  return s.done();
}
/** Two decks of windows. The front is one large pane on top and one below, with the name of the line in between. */
function bus(): BufferGeometry {
  const s = new Shell();
  s.hull([
    [5.8, 0, 0.34, 0.8, 0.34, 1.02, 0.42, 1.08, 0.94, 1.08, 1.72, 1.08, 2.02, 1.02, 3.02, 0.84, 3.24, 0, 3.3],
    [5.5, 0, 0.16, 0.95, 0.16, 1.16, 0.26, 1.24, 0.92, 1.24, 1.72, 1.24, 2.02, 1.17, 3.1, 0.92, 3.42, 0, 3.48],
    [-5.55, 0, 0.16, 0.95, 0.16, 1.16, 0.26, 1.24, 0.92, 1.24, 1.72, 1.24, 2.02, 1.17, 3.1, 0.92, 3.42, 0, 3.48],
    [-5.8, 0, 0.34, 0.8, 0.34, 1.04, 0.42, 1.1, 0.94, 1.1, 1.72, 1.1, 2.02, 1.04, 3.02, 0.84, 3.24, 0, 3.3],
  ], (edge, span) => (edge < 2 ? [edge ? sill : under] : edge === 3 || edge === 5 ? [pane] : edge === 4 && span === 1 ? [paint, CELL.line, 4.9, 1.6, 1.74, 2] : edge === 2 && span === 1 ? [paint, CELL.seat, 1.6, -3.4, 0.44, 0.76] : [paint]),
  (edge) => (edge === 3 || edge === 5 ? [glass] : edge === 4 ? [paint, CELL.line, -1, 1, 1.75, 1.99] : edge < 3 ? [front, 0, -1, 1, 0.3, 0.98] : [paint]), (edge) => (edge === 5 || edge === 3 ? [pane] : edge === 4 ? [paint, CELL.line, -0.9, 0.9, 1.75, 1.99] : edge < 3 ? [tail, 0, -1, 1, 0.3, 1] : [paint]));
  for (const z of [3.9, 0.1, -3.9]) s.jet(0.84, 0, z, 0.5, 0.26, 10);
  for (const x of [-1, 1]) { s.box(PART.tube, [x * 0.4, 0.14, 0], [0.06, 0.04, 9.4]); s.box(PART.tube, [x * 1.0, 3.38, 0], [0.04, 0.04, 10.4]); s.box(dark, [x * 1.24, 2.5, 5.75], [0.12, 0.42, 0.16]); }
  s.box(dark, [0, 3.52, -2.2], [1.5, 0.12, 3.4], { top: 0.85, long: 0.94 });
  return s.done();
}

/** What is behind the glass: metres to the dashboard and to the back, height of floor and roof; half the width, and where the driver sits, those behind (0: nobody), and how far to the side. */
export const CABINS: readonly (readonly [front: number, back: number, floor: number, roof: number, half: number, driver: number, behind: number, side: number])[] = [
  [1.55, -1.5, 0.55, 2.3, 0.95, 0.6, -0.8, 0.42], [0.75, -1.35, 0.4, 1.36, 0.72, -0.1, -0.85, 0.34], [1.3, -0.5, 0.35, 1.3, 0.55, 0.3, 0, 0], [2.3, 0.5, 0.85, 2.35, 0.98, 1.3, 0, 0.45], [1.05, -1.9, 0.42, 1.4, 0.74, 0.2, -1.1, 0.34], [0.95, -0.95, 0.3, 1.2, 0.78, -0.05, 0, 0.38],
  [5.05, 3.2, 1, 2.25, 1.15, 4.3, 0, 0.6], [0.8, -1.35, 0.45, 1.45, 0.7, 0.05, -0.75, 0.34], [2.25, 0.55, 0.95, 2.35, 0.95, 1.4, 0, 0.42], [2.3, 0.7, 0.85, 1.95, 0.95, 1.4, 0, 0.42],
];
/** Metres to the wheels in front and behind, and their radius; 0 where there are none to be seen. tools/cars/shade.py knows them as well. */
export const WHEELS: readonly (readonly [number, number, number])[] = [[1.0, -1.0, 0.37], [0, 0, 0], [1.72, 0, 0.29], [1.76, -1.66, 0.39], [0, 0, 0], [1.44, -1.44, 0.42], [2.95, -1.9, 0.6], [1.06, -1.08, 0.3], [-1.42, 0, 0.4], [1.62, -1.78, 0.36]];
/** What a model does not have: plates, signs, lamps, neon and what carries it. `reach` says how far out its body goes there. */
export function extras(kind: number, reach: Reach): BufferGeometry {
  const s = new Shell(), [fz, fy, fx, bz, by, bx] = LAMPS[kind], big = kind === KIND.bus, slim = kind === KIND.sedan || kind === KIND.racer || kind === KIND.limo || kind === KIND.retro, wide = big ? 0.42 : 0.24, high = big ? 0.2 : 0.09, retro = kind === KIND.retro;
  const sign = (part: number, cell: number, way: 'front' | 'back', y: number, w: number, h: number) => { const d = way === 'front' ? 1 : -1; s.box(part, [0, y, Math.max(...[-0.4, 0, 0.4].map((u) => reach(way, u * w, y) * d)) * d + d * 0.02], [w, h, 0.04], { cell }); };
  const board = (part: number, cell: number, z: number, y: number, l: number, h: number) => { for (const x of [-1, 1]) s.box(part, [x * (Math.max(...[-0.4, 0, 0.4].map((u) => reach('side', z + u * l, y))) + 0.02), y, z], [0.03, h, l], { cell, side: true }); };
  for (const x of [-1, 1]) {
    const nose = reach('front', x * fx, fy) || fz, tail = reach('back', x * bx, by) || bz;
    // round eyes, and lamps that stand upright
    if (retro) { const p = (i: number): [number, number, number] => [x * fx + Math.cos((i / 12) * 6.2832) * 0.115, fy + Math.sin((i / 12) * 6.2832) * 0.115, nose + 0.012]; for (let i = 0; i < 12; i += 2) s.quad([[x * fx, fy, nose + 0.03], p(i), p(i + 1), p(i + 2)], [0, fy, 0], () => [PART.lamp, 0, 0, 0]); } else s.box(PART.lamp, [x * fx, fy, nose], [wide, high, 0.08]);
    s.box(PART.rear, [x * bx, by, tail], retro ? [0.065, 0.22, 0.04] : [wide, high, 0.08]);
    const l = Math.min(-bz, fz); s.box(PART.tube, [x * 0.38, 0.05, 0], [0.05, 0.03, l * 1.3]); if (kind !== KIND.racer) s.box(PART.tube, [x * (reach('side', 0, 0.42) + 0.01), 0.42, 0], [0.03, 0.035, l * 0.9]);
  }
  // turbines where the model has its wheels: how far along, and how large
  const [ahead, behind, r] = WHEELS[kind];
  if (r) for (const x of [-1, 1]) for (const z of behind ? [ahead, behind] : [ahead]) {
    const at = x * (Math.max(...[[0, 0], [0.7, 0], [-0.7, 0], [0, 0.7]].map(([a, b]) => reach('side', z + a * r, r + b * r))) + 0.03), p = (i: number, k: number): [number, number, number] => [at, r + Math.sin((i / 14) * 6.2832) * r * k, z + Math.cos((i / 14) * 6.2832) * r * k];
    for (let i = 0; i < 14; i += 2) s.quad([[at, r, z], p(i, 1), p(i + 1, 1), p(i + 2, 1)], [0, r, z], (_, b, c) => [PART.jet, 0, (c - z) / r, (b - r) / r]);
  }
  for (const z of big ? [3.6, 0, -3.6] : kind === KIND.limo ? [2, 0, -2] : [fz * 0.58, bz * 0.58]) s.jet(slim ? 0.3 : 0.62, slim ? 0.05 : -0.06, z, big ? 0.5 : slim ? 0.22 : 0.34, slim ? 0.14 : 0.24);
  sign(dark, CELL.plate, 'front', kind === KIND.van ? 0.5 : kind === KIND.sweeper ? 0.72 : 0.34, 0.5, 0.12); sign(dark, CELL.plate, 'back', kind === KIND.racer ? 0.5 : retro ? 0.56 : 0.4, 0.5, 0.12);
  if (kind === KIND.taxi) { sign(PART.taxi, CELL.taxi, 'front', 2, 0.86, 0.24); sign(PART.taxi, CELL.taxi, 'back', 2, 0.86, 0.24); board(PART.taxi, CELL.detour, 0, 0.86, 1.7, 0.2); }
  if (kind === KIND.van) { board(dark, CELL.parcel, -0.95, 1.75, 2.5, 0.46); sign(dark, CELL.horn, 'back', 1.7, 1.5, 0.28); }
  if (retro) board(dark, CELL.wait, 0.1, 0.5, 0.92, 0.12);
  if (kind === KIND.sweeper) { board(dark, CELL.sweep, -0.12, 0.82, 1.5, 0.26); sign(dark, CELL.sweep, 'back', 1.5, 1.14, 0.2); for (const x of [-1, 1]) s.box(PART.beacon, [x * 0.45, 2.25, 1.2], [0.24, 0.13, 0.22], { top: 0.8, long: 0.8 }); }
  if (kind === KIND.stage) { board(dark, CELL.promise, -0.42, 0.66, 1.7, 0.27); sign(dark, CELL.promise, 'back', 0.7, 1.8, 0.22); }
  if (kind === KIND.patrol) { board(dark, CELL.office, 0.1, 0.66, 1.3, 0.2); for (const x of [-1, 1]) s.box(PART.beacon, [x * 0.36, 1.5, 0], [0.4, 0.12, 0.24], { top: 0.9, long: 0.7 }); }
  if (big) { board(dark, CELL.line, 1.7, 2.42, 3.2, 0.3); board(dark, CELL.seat, -1.6, 0.72, 4.4, 0.28); sign(dark, CELL.line, 'front', 2.42, 1.9, 0.28); sign(dark, CELL.line, 'back', 2.42, 1.9, 0.28); for (const x of [-1, 1]) s.box(PART.tube, [x * 1.2, 4.12, 0], [0.04, 0.04, 9.2]); }
  // cloth is seen from both sides
  if (kind === KIND.limo) for (const x of [-1, 1]) { s.box(dark, [x * 0.6, 0.98, 2.1], [0.022, 0.6, 0.022]); for (const from of [0, x * 2]) for (let i = 0; i < 4; i++) s.quad([[x * 0.6, 0.94, 2.08 - i * 0.14], [x * 0.6, 1.28, 2.08 - i * 0.14], [x * 0.6, 1.28, 1.94 - i * 0.14], [x * 0.6, 0.94, 1.94 - i * 0.14]], [from, 1.1, 2], (_, y, z) => [PART.flag, CELL.flag, (2.08 - z) / 0.56, (y - 0.94) / 0.34]); }
  return s.done();
}

/** One body for each kind, for as long as the models are on their way; a taxi is a private car with a sign on top. */
export const bodies = (): { kinds: readonly number[]; shape: BufferGeometry }[] => [
  { kinds: [KIND.taxi, KIND.sedan, KIND.retro], shape: sedan() }, { kinds: [KIND.racer], shape: racer() }, { kinds: [KIND.van, KIND.sweeper, KIND.stage], shape: van() }, { kinds: [KIND.limo], shape: limo() }, { kinds: [KIND.patrol], shape: patrol() }, { kinds: [KIND.bus], shape: bus() },
];
