import { BufferAttribute, BufferGeometry, Sphere, SphereGeometry, Vector3 } from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

type P3 = readonly [number, number, number];
/** A part of the body: a round bar from one place to another, how thick it is at both ends, how softly it grows into the rest, and how it is squeezed. A negative thickness is cut out. */
interface Limb { a: P3; b: P3; r: number; R: number; soft: number; by: P3 }
const limb = (a: P3, b: P3, r: number, R: number, soft: number, by: P3 = [1, 1, 1]): Limb => ({ a, b, r, R, soft, by });
const flip = ([x, y, z]: P3): P3 => [-x, y, z];
const both = (l: Limb[]): Limb[] => l.flatMap((v) => [v, { ...v, a: flip(v.a), b: flip(v.b) }]);
const FIVE = [-2, -1, 0, 1, 2] as const;
/** A bear with a head of the right size looks like a mouse from below: it is a little larger, seen from the neck. The same number is in the shader of ShowBear. */
export const HEAD = 1.13, NECK = 1.6;
const big = ([x, y, z]: P3): P3 => [x * HEAD, NECK + (y - NECK) * HEAD, z * HEAD];

/** Where a toe begins and where its claw comes out: of the raised paw, of the one before the chest, and of a foot. */
const WAVE = FIVE.map((k): [P3, P3] => [[0.655 + k * 0.034, 2.0 - Math.abs(k) * 0.012, 0.2], [0.66 + k * 0.047, 2.062 - Math.abs(k) * 0.02, 0.222]]);
const REACH = FIVE.map((k): [P3, P3] => [[-0.345 + k * 0.034, 1.105, 0.56 - Math.abs(k) * 0.01], [-0.335 + k * 0.043, 1.085, 0.622 - Math.abs(k) * 0.016]]);
const FOOT = FIVE.map((k): [P3, P3] => [[0.28 + k * 0.038, 0.06, 0.25 - Math.abs(k) * 0.012], [0.285 + k * 0.045, 0.045, 0.318 - Math.abs(k) * 0.018]]);

/**
 * The bear of Berlin on its hind legs, looking along +z, its soles at 0 and the top of its head at 2. One paw is raised, the other one is held out
 * as in the coat of arms. ShowBear knows from these places where its joints are.
 */
const BODY: Limb[] = [
  // trunk: pelvis, belly, chest, the muscles behind the neck, neck, breast, tail
  limb([0, 0.68, -0.03], [0, 0.88, 0.02], 0.285, 0.33, 0.1), limb([0, 0.9, 0.07], [0, 1.02, 0.06], 0.315, 0.3, 0.12), limb([0, 1.14, 0], [0, 1.33, -0.03], 0.295, 0.25, 0.12, [1.1, 1, 0.98]),
  limb([-0.15, 1.42, -0.06], [0.15, 1.42, -0.06], 0.165, 0.165, 0.12), limb([0, 1.42, -0.02], [0, 1.66, 0.03], 0.2, 0.155, 0.1), limb([0, 1.4, 0.13], [0, 1.24, 0.2], 0.09, 0.12, 0.12), limb([0, 0.74, -0.31], [0, 0.79, -0.38], 0.07, 0.05, 0.05),
  ...both([
    // legs
    limb([0.165, 0.7, 0], [0.235, 0.38, 0.075], 0.2, 0.145, 0.1), limb([0.235, 0.38, 0.065], [0.235, 0.13, -0.01], 0.138, 0.098, 0.06), limb([0.235, 0.085, -0.05], [0.275, 0.075, 0.2], 0.085, 0.088, 0.05, [1.05, 0.85, 1]),
    ...FOOT.map(([a, b]) => limb(a, b, 0.036, 0.033, 0.018)),
    // shoulders
    limb([0.24, 1.36, -0.02], [0.32, 1.35, 0], 0.15, 0.14, 0.1),
  ]),
  // the raised arm
  limb([0.31, 1.36, 0], [0.565, 1.49, 0.06], 0.13, 0.108, 0.06), limb([0.36, 1.33, -0.02], [0.52, 1.4, 0.02], 0.09, 0.08, 0.06), limb([0.565, 1.49, 0.06], [0.64, 1.84, 0.165], 0.112, 0.078, 0.05), limb([0.655, 1.89, 0.182], [0.66, 1.975, 0.2], 0.092, 0.092, 0.04, [1, 1, 0.62]),
  ...WAVE.map(([a, b]) => limb(a, b, 0.032, 0.028, 0.016)),
  // the one before the chest
  limb([-0.31, 1.36, 0], [-0.5, 1.09, 0.1], 0.13, 0.11, 0.06), limb([-0.34, 1.29, -0.03], [-0.47, 1.12, 0.03], 0.09, 0.08, 0.06), limb([-0.5, 1.09, 0.1], [-0.37, 1.115, 0.42], 0.108, 0.08, 0.05), limb([-0.36, 1.115, 0.46], [-0.35, 1.11, 0.535], 0.09, 0.09, 0.04, [1, 0.64, 1]),
  ...REACH.map(([a, b]) => limb(a, b, 0.032, 0.028, 0.016)),
];
const SKULL: Limb[] = [
  // skull, muzzle
  limb([0, 1.755, 0.02], [0, 1.765, 0.085], 0.158, 0.142, 0.07, [1.1, 1, 1]), limb([0, 1.725, 0.15], [0, 1.712, 0.34], 0.085, 0.052, 0.05, [1.05, 0.95, 1]),
  // lower jaw, a little open
  limb([0, 1.632, 0.09], [0, 1.592, 0.275], 0.056, 0.034, 0.018, [1.12, 0.85, 1]),
  ...both([
    limb([0.092, 1.69, 0.03], [0.07, 1.68, 0.12], 0.1, 0.075, 0.07), limb([0.12, 1.62, 0], [0.13, 1.56, -0.02], 0.08, 0.06, 0.08), limb([0.035, 1.842, 0.155], [0.088, 1.832, 0.125], 0.03, 0.032, 0.045),
    // the lips hang over the jaw
    limb([0.034, 1.69, 0.24], [0.028, 1.685, 0.345], 0.042, 0.034, 0.03),
    limb([0.13, 1.88, 0.005], [0.152, 1.925, 0.005], 0.07, 0.064, 0.03, [1, 1, 0.55]),
  ]),
  // eyes and ears are hollows
  ...both([limb([0.062, 1.79, 0.225], [0.08, 1.79, 0.205], -0.026, -0.022, 0.018), limb([0.14, 1.9, 0.06], [0.15, 1.925, 0.06], -0.042, -0.036, 0.02)]),
].map((l) => ({ ...l, a: big(l.a), b: big(l.b), r: l.r * HEAD, R: l.R * HEAD, soft: l.soft * HEAD }));

/** What the surface of a corner is. The tongue and the lower teeth go with the jaw. */
export const SKIN = { fur: 0, claw: 1, flesh: 2, nose: 3, eye: 4, tooth: 5, tongue: 6, fang: 7 } as const;
const BLOCK = 4, LOW: P3 = [-0.68, -0.05, -0.52], HIGH: P3 = [0.86, 2.15, 0.7];

/** Goes on for some milliseconds with work that would be too long for one picture. */
export function spend<T>(work: Generator<void, T>, ms = 3): IteratorResult<void, T> {
  for (const end = performance.now() + ms; ;) { const r = work.next(); if (r.done || performance.now() > end) return r; }
}

/** The skin over all parts as a net: one corner in every cell of a grid that the surface goes through ("surface nets"). */
function* net(limbs: readonly Limb[], cell: number): Generator<void, BufferGeometry> {
  const W = 18, n = limbs.length, L = new Float64Array(n * W);
  limbs.forEach(({ a, b, r, R, soft, by }, i) => {
    const d = [0, 1, 2].map((k) => (b[k] - a[k]) / by[k]), long = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
    L.set([...a, ...d, 1 / Math.max(long, 1e-9), r, R - r, soft, 1 / by[0], 1 / by[1], 1 / by[2], Math.min(...by), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / 2 + Math.max(Math.abs(r), Math.abs(R)) * Math.max(...by) + soft], i * W);
  });
  /** Those parts that count in the block that is worked on. */
  const near = new Int32Array(n);
  let count = 0;
  const far = (x: number, y: number, z: number) => {
    let d = 9;
    for (let k = 0; k < count; k++) {
      const i = near[k], px = (x - L[i]) * L[i + 10], py = (y - L[i + 1]) * L[i + 11], pz = (z - L[i + 2]) * L[i + 12], t = Math.min(1, Math.max(0, (px * L[i + 3] + py * L[i + 4] + pz * L[i + 5]) * L[i + 6])), qx = px - L[i + 3] * t, qy = py - L[i + 4] * t, qz = pz - L[i + 5] * t;
      const r = L[i + 7] + L[i + 8] * t, soft = L[i + 9], e = (Math.sqrt(qx * qx + qy * qy + qz * qz) - Math.abs(r)) * L[i + 13];
      if (r < 0) { const h = Math.max(soft - Math.abs(d + e), 0) / soft; d = Math.max(d, -e) + h * h * soft * 0.25; } else { const h = Math.max(soft - Math.abs(d - e), 0) / soft; d = Math.min(d, e) - h * h * soft * 0.25; }
    }
    return d;
  };
  const [nx, ny, nz] = LOW.map((v, k) => Math.ceil((HIGH[k] - v) / cell) + 1), up = nx, on = nx * ny, field = new Float32Array(on * nz), id = new Int32Array(on * nz), pos: number[] = [], nor: number[] = [], idx: number[] = [];
  // in blocks: most of them are far from the surface, and in the others only a few parts count
  const middle = ((BLOCK - 1) / 2) * cell, wide = middle * Math.sqrt(3);
  for (let k = 0; k < nz; k += BLOCK) {
    for (let j = 0; j < ny; j += BLOCK) for (let i = 0; i < nx; i += BLOCK) {
      const x = LOW[0] + i * cell, y = LOW[1] + j * cell, z = LOW[2] + k * cell, mx = x + middle, my = y + middle, mz = z + middle, ez = Math.min(BLOCK, nz - k), ey = Math.min(BLOCK, ny - j), ex = Math.min(BLOCK, nx - i);
      let least = 9;
      count = 0;
      for (let l = 0; l < n * W; l += W) { const d = Math.sqrt((mx - L[l + 14]) ** 2 + (my - L[l + 15]) ** 2 + (mz - L[l + 16]) ** 2) - L[l + 17]; if (d < wide + 3 * cell) near[count++] = l; least = Math.min(least, d); }
      const d = count ? far(mx, my, mz) : least, plain = Math.abs(d) > wide + 3 * cell;
      for (let c = 0; c < ez; c++) for (let b = 0; b < ey; b++) for (let a = 0, at = (k + c) * on + (j + b) * up + i; a < ex; a++, at++) field[at] = plain ? d : far(x + a * cell, y + b * cell, z + c * cell);
    }
    yield;
  }
  const corner = [0, 1, up, up + 1, on, on + 1, on + up, on + up + 1], edge = [0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7];
  for (let k = 1; k < nz - 2; k++) {
    for (let j = 1; j < ny - 2; j++) for (let i = 1; i < nx - 2; i++) {
      const at = i + j * up + k * on, inside = field[at] < 0;
      let same = true;
      for (let c = 1; c < 8 && same; c++) same = field[at + corner[c]] < 0 === inside;
      if (same) continue;
      let x = 0, y = 0, z = 0, m = 0;
      for (let e = 0; e < 24; e += 2) { // the middle of all places where an edge of the cell goes through the surface
        const p = edge[e], q = edge[e + 1], a = field[at + corner[p]], b = field[at + corner[q]];
        if (a < 0 === b < 0) continue;
        const t = a / (a - b); x += (p & 1) + ((q & 1) - (p & 1)) * t; y += ((p >> 1) & 1) + (((q >> 1) & 1) - ((p >> 1) & 1)) * t; z += (p >> 2) + ((q >> 2) - (p >> 2)) * t; m++;
      }
      x /= m; y /= m; z /= m; id[at] = pos.length / 3; pos.push(LOW[0] + (i + x) * cell, LOW[1] + (j + y) * cell, LOW[2] + (k + z) * cell);
      // the slope of the field between the eight corners is the normal
      let gx = 0, gy = 0, gz = 0;
      for (let c = 0; c < 8; c++) { const o = at + corner[c], w = (c & 1 ? x : 1 - x) * (c & 2 ? y : 1 - y) * (c & 4 ? z : 1 - z); gx += w * (field[o + 1] - field[o - 1]); gy += w * (field[o + up] - field[o - up]); gz += w * (field[o + on] - field[o - on]); }
      const l = Math.hypot(gx, gy, gz) || 1; nor.push(gx / l, gy / l, gz / l);
      // the three faces around the edges that begin in the first corner
      for (let axis = 0; axis < 3; axis++) {
        const s = axis === 0 ? 1 : axis === 1 ? up : on, u = axis === 0 ? up : axis === 1 ? on : 1, v = axis === 0 ? on : axis === 1 ? 1 : up;
        if (field[at + s] < 0 === inside) continue;
        const a = id[at], b = id[at - u], c = id[at - u - v], d = id[at - v];
        if (inside) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);
      }
    }
    if (k % 8 === 0) yield;
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx);
  return g;
}

/** A claw or a tooth: a cone that starts along `to` and bends towards `bend`. */
function horn(at: P3, to: P3, bend: P3, long: number, thick: number): BufferGeometry {
  const RINGS = 5, SIDES = 7, pos: number[] = [], nor: number[] = [], idx: number[] = [], t0 = new Vector3(...to).normalize(), t1 = new Vector3(...bend).normalize(), side = new Vector3().crossVectors(t0, t1).normalize(), dir = new Vector3(), across = new Vector3(), p = new Vector3(...at);
  for (let i = 0; i <= RINGS; i++) {
    const t = i / RINGS, r = thick * (1 - t) ** 0.75;
    dir.copy(t0).lerp(t1, t).normalize(); across.crossVectors(dir, side);
    for (let s = 0; s < SIDES; s++) { const a = (s / SIDES) * 2 * Math.PI, c = Math.cos(a), q = Math.sin(a), n = [0, 1, 2].map((k) => side.getComponent(k) * c + across.getComponent(k) * q); nor.push(...n); pos.push(p.x + n[0] * r, p.y + n[1] * r, p.z + n[2] * r); }
    p.addScaledVector(dir, long / RINGS);
    if (i < RINGS) for (let s = 0; s < SIDES; s++) { const a = i * SIDES + s, b = i * SIDES + ((s + 1) % SIDES); idx.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(nor), 3)); g.setIndex(idx);
  return g;
}
const ball = (at: P3, r: P3, turn = 0) => { const g = new SphereGeometry(1, 12, 8).scale(...r).rotateX(turn).translate(...at); g.deleteAttribute('uv'); return g; };

/** Soft random numbers in space, 0 to 1. */
function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = x - i, v = y - j, w = z - k, at = (a: number, b: number, c: number) => { const h = Math.imul(Math.imul(i + a, 73856093) ^ Math.imul(j + b, 19349663) ^ Math.imul(k + c, 83492791), 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  const row = (b: number, c: number) => at(0, b, c) * (1 - u) + at(1, b, c) * u, level = (c: number) => row(0, c) * (1 - v) + row(1, c) * v;
  return level(0) * (1 - w) + level(1) * w;
}
/** Shaggy fur: tufts that hang down, short on the paws and in the face. */
function shaggy(g: BufferGeometry): BufferGeometry {
  const { position: p, normal: n } = g.attributes;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), long = 0.034 * (y > 1.62 && z > 0.1 && Math.abs(x) < 0.3 ? 0.12 : 1) * Math.min(1, Math.max(0.1, (y - 0.1) * 5)) * (x > 0.5 && y > 1.86 ? 0.15 : 1) * (x < -0.2 && z > 0.42 ? 0.15 : 1), t = noise(x * 19, y * 8, z * 19) * long, down = 1 - Math.abs(n.getY(i));
    p.setXYZ(i, x + n.getX(i) * t, y + n.getY(i) * t - t * down * 0.8, z + n.getZ(i) * t);
  }
  return g;
}

/** The whole bear, piece by piece; `cell` is how fine its net is. `aSkin` says what a corner belongs to. */
export function* sculpt(cell: number): Generator<void, BufferGeometry> {
  const parts: [number, BufferGeometry][] = [[SKIN.nose, ball([0, 1.728, 0.388], [0.03, 0.021, 0.02])], [SKIN.tongue, ball([0, 1.622, 0.25], [0.032, 0.012, 0.125], 0.2)]];
  for (const s of [-1, 1]) parts.push([SKIN.eye, ball([s * 0.0695, 1.79, 0.197], [0.0155, 0.0125, 0.012])], [SKIN.tooth, horn([s * 0.034, 1.668, 0.335], [0, -1, 0.1], [0, -1, -0.2], 0.055, 0.0105)], [SKIN.fang, horn([s * 0.024, 1.612, 0.285], [0, 1, 0.2], [0, 1, -0.1], 0.036, 0.0075)]);
  for (const [, g] of parts) g.translate(0, -NECK, 0).scale(HEAD, HEAD, HEAD).translate(0, NECK, 0);
  const skin = yield* net([...BODY, ...SKULL], cell);
  yield;
  parts.push([SKIN.fur, shaggy(skin)], [SKIN.flesh, ball([0.657, 1.925, 0.247], [0.052, 0.045, 0.014], -0.2)]);
  yield;
  for (const [, [x, y, z]] of WAVE) parts.push([SKIN.claw, horn([x, y + 0.012, z], [(x - 0.66) * 3, 1, 0.1], [(x - 0.66) * 2, 0.55, 0.9], 0.1, 0.0145)], [SKIN.flesh, ball([x, y - 0.01, z + 0.026], [0.018, 0.022, 0.009], -0.2)]);
  for (const [, [x, y, z]] of REACH) parts.push([SKIN.claw, horn([x, y, z + 0.012], [(x + 0.335) * 3, 0.05, 1], [(x + 0.335) * 2, -1, 0.5], 0.1, 0.0145)]);
  for (const s of [-1, 1]) for (const [, [x, y, z]] of FOOT) parts.push([SKIN.claw, horn([s * x, y + 0.008, z + 0.015], [s * (x - 0.285) * 2, 0.25, 1], [s * (x - 0.285), -0.75, 0.8], 0.082, 0.0135)]);
  for (const [k, g] of parts) g.setAttribute('aSkin', new BufferAttribute(new Float32Array(g.attributes.position.count).fill(k), 1));
  const all = mergeGeometries(parts.map(([, g]) => g));
  for (const [, g] of parts) g.dispose();
  // it moves its arms: what the camera asks for is the space it needs for that
  all.boundingSphere = new Sphere(new Vector3(0, 1.1, 0), 1.45);
  return all;
}
