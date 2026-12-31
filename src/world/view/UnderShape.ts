import { BufferAttribute, BufferGeometry } from 'three';
import { FALL, RUN, STAIR } from '../under/area';
import { HOUSE, PARAPET } from '../under/doors';

/** What a corner belongs to; the shader decides by it what is painted there. `uv` is in metres: along the room, and across it or above its floor. */
export const PART = { wall: 0, tube: 1, vault: 2, arch: 3, top: 4, side: 5, column: 6, bed: 7, rail: 8, lamp: 9, metal: 10, sign: 11, step: 12, stair: 13, ceiling: 14, end: 15, shell: 16, neon: 17, floor: 18, letter: 19, board: 20, /* what stands on the platform, numbered the same way in tools/under/platform.py */ slat: 21, coat: 22, goods: 23, poster: 24, dark: 25 } as const;
export type P3 = readonly [number, number, number];
/** Metres: the size of a sign, and how many names lie below each other in the picture of all of them, in two columns. */
export const SIGN = { w: 6.4, h: 0.72, rows: 9 };
/** Where something is, and in which direction (of length 1) it goes along. */
export interface Frame { x: number; y: number; z: number; dx: number; dz: number }

/** Collects flat pieces that are told in the metres of a frame: along it, across it and above its floor. */
export class Shape {
  private readonly pos: number[] = []; private readonly nor: number[] = []; private readonly uv: number[] = []; private readonly part: number[] = []; private readonly idx: number[] = [];
  /** metres that the frame lies along a longer way, so that what is painted goes on from one piece to the next */
  u = 0;
  constructor(public f: Frame) {}
  at(a: number, c: number, y: number): P3 { const { f } = this; return [f.x + f.dx * a - f.dz * c, f.y + y, f.z + f.dz * a + f.dx * c]; }
  /** A direction, told the same way. */
  to(a: number, c: number, y: number): P3 { const { f } = this; return [f.dx * a - f.dz * c, y, f.dz * a + f.dx * c]; }
  /** Four corners in turn, seen from the side to which `n` looks, whatever way round they are given. */
  quad(p: readonly [P3, P3, P3, P3], n: P3, uvs: readonly (readonly [number, number])[], id: number) {
    const { pos, idx } = this, o = pos.length / 3; for (let i = 0; i < 4; i++) { pos.push(...p[i]); this.nor.push(...n); this.uv.push(uvs[i][0] + this.u, uvs[i][1]); this.part.push(id); }
    const u = p[1].map((v, i) => v - p[0][i]), w = p[2].map((v, i) => v - p[0][i]), turn = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
    idx.push(...(turn > 0 ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
  }
  flat(a0: number, a1: number, c0: number, c1: number, y: number, id: number, up = 1) { this.quad([this.at(a0, c0, y), this.at(a1, c0, y), this.at(a1, c1, y), this.at(a0, c1, y)], [0, up, 0], [[a0, c0], [a1, c0], [a1, c1], [a0, c1]], id); }
  /** A wall along the frame that looks to the side `s`; with `y2`, `y3` its lower and upper edge end at other heights than they began. `v0` is what counts as its foot. */
  along(a0: number, a1: number, c: number, y0: number, y1: number, s: number, id: number, y2 = y0, y3 = y1, foot?: readonly [number, number]) {
    const [p, q] = foot ?? [0, 0]; this.quad([this.at(a0, c, y0), this.at(a1, c, y2), this.at(a1, c, y3), this.at(a0, c, y1)], this.to(0, s, 0), [[a0, y0 - p], [a1, y2 - q], [a1, y3 - q], [a0, y1 - p]], id);
  }
  across(a: number, c0: number, c1: number, y0: number, y1: number, s: number, id: number, foot = 0) { this.quad([this.at(a, c0, y0), this.at(a, c1, y0), this.at(a, c1, y1), this.at(a, c0, y1)], this.to(s, 0, 0), [[c0, y0 - foot], [c1, y0 - foot], [c1, y1 - foot], [c0, y1 - foot]], id); }
  box(a0: number, a1: number, c0: number, c1: number, y0: number, y1: number, id: number) { this.flat(a0, a1, c0, c1, y1, id); this.flat(a0, a1, c0, c1, y0, id, -1); this.along(a0, a1, c0, y0, y1, -1, id); this.along(a0, a1, c1, y0, y1, 1, id); this.across(a0, c0, c1, y0, y1, -1, id); this.across(a1, c0, c1, y0, y1, 1, id); }
  /** A bar that rises or falls evenly; `y0` and `y1` are its underside at both ends. */
  bar(a0: number, a1: number, c0: number, c1: number, y0: number, y1: number, high: number, id: number) {
    const l = Math.hypot(a1 - a0, y1 - y0), n = this.to((y0 - y1) / l, 0, (a1 - a0) / l), m: P3 = [-n[0], -n[1], -n[2]], uv = [[a0, c0], [a1, c0], [a1, c1], [a0, c1]] as const;
    this.quad([this.at(a0, c0, y0 + high), this.at(a1, c0, y1 + high), this.at(a1, c1, y1 + high), this.at(a0, c1, y0 + high)], n, uv, id); this.quad([this.at(a0, c0, y0), this.at(a1, c0, y1), this.at(a1, c1, y1), this.at(a0, c1, y0)], m, uv, id);
    this.along(a0, a1, c0, y0, y0 + high, -1, id, y1, y1 + high); this.along(a0, a1, c1, y0, y0 + high, 1, id, y1, y1 + high); this.across(a0, c0, c1, y0, y0 + high, a0 < a1 ? -1 : 1, id); this.across(a1, c0, c1, y1, y1 + high, a0 < a1 ? 1 : -1, id);
  }
  /** The part of the picture of all names that belongs to one of them. */
  private name(name: number, flip: boolean): [number, number][] { const u = name >= SIGN.rows ? 0.5 : 0, v = 1 - ((name % SIGN.rows) + 1) / SIGN.rows, [p, q] = flip ? [u, u + 0.5] : [u + 0.5, u]; return [[p, v], [q, v], [q, v + 1 / SIGN.rows], [p, v + 1 / SIGN.rows]]; }
  /** The name of a station on a wall along the frame that looks to the side `s`, or on one across it. */
  sign(name: number, a: number, c: number, y: number, s: number, w = SIGN.w) { const h = (w * SIGN.h) / SIGN.w; this.quad([this.at(a - w / 2, c, y), this.at(a + w / 2, c, y), this.at(a + w / 2, c, y + h), this.at(a - w / 2, c, y + h)], this.to(0, s, 0), this.name(name, s > 0), PART.sign); }
  /** A part of the picture of posters on a wall that looks to the side `s`. */
  poster([u0, u1, v0, v1]: readonly [number, number, number, number], a0: number, a1: number, c: number, y0: number, y1: number, s: number) { const [p, q] = s > 0 ? [u0, u1] : [u1, u0]; this.quad([this.at(a0, c, y0), this.at(a1, c, y0), this.at(a1, c, y1), this.at(a0, c, y1)], this.to(0, s, 0), [[p - this.u, v0], [q - this.u, v0], [q - this.u, v1], [p - this.u, v1]], PART.poster); }
  signAcross(name: number, a: number, y: number, s: number, w = SIGN.w) { const h = (w * SIGN.h) / SIGN.w; this.quad([this.at(a, -w / 2, y), this.at(a, w / 2, y), this.at(a, w / 2, y + h), this.at(a, -w / 2, y + h)], this.to(s, 0, 0), this.name(name, s < 0), PART.sign); }

  geometry(): BufferGeometry {
    const g = new BufferGeometry(); for (const [key, list, size] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['aPart', this.part, 1]] as const) g.setAttribute(key, new BufferAttribute(new Float32Array(list), size));
    g.setIndex(this.idx); g.computeBoundingSphere(); return g;
  }
}

const { half: W, wall: T, flat: L, room: R, steps: N, rise, run } = STAIR, OUT = W + T;
/** The passage between two stairs from `a0` on: its walls with a band of light, a ceiling that shines, and at its end a wall of light. */
function passage(s: Shape, a0: number, y: number) {
  const a1 = a0 + L; s.flat(a0, a1, -W, W, y, PART.floor); s.flat(a0, a1, -W, W, y + R, PART.ceiling, -1); for (const e of [-1, 1]) s.along(a0, a1, e * W, y, y + R, -e, PART.stair, y, y + R, [y, y]); s.across(a1, -W, W, y, y + R, -1, PART.end, y);
}
/** Both rails of a stair whose steps lead from y0 at a0 to y1 at a1, with a thread of light below them. */
function rails(s: Shape, a0: number, a1: number, y0: number, y1: number) { for (const e of [-1, 1]) { const c = e * (W - 0.09); s.bar(a0, a1, c - 0.03, c + 0.03, y0 + 0.9, y1 + 0.9, 0.05, PART.metal); s.bar(a0, a1, c - 0.012, c + 0.012, y0 + 0.88, y1 + 0.88, 0.02, PART.neon); } }

/** The stairs up from a platform; the frame lies at their foot. */
export function stairsUp(s: Shape, name: number) {
  for (let i = 0; i < N; i++) { s.across(i * run, -W, W, i * rise, (i + 1) * rise, -1, PART.step); s.flat(i * run, (i + 1) * run, -W, W, (i + 1) * rise, PART.step); }
  const lip = 1.02;
  for (const e of [-1, 1]) {
    s.along(0, RUN, e * W, 0, lip, -e, PART.stair, FALL, FALL + lip, [0, FALL]); s.along(0, RUN, e * OUT, 0, lip, e, PART.shell, 0, FALL + lip);
    const n = s.to(-FALL / Math.hypot(FALL, RUN), 0, RUN / Math.hypot(FALL, RUN)), c0 = Math.min(e * W, e * OUT), c1 = Math.max(e * W, e * OUT); s.quad([s.at(0, c0, lip), s.at(RUN, c0, FALL + lip), s.at(RUN, c1, FALL + lip), s.at(0, c1, lip)], n, [[0, c0], [RUN, c0], [RUN, c1], [0, c1]], PART.metal); s.across(0, c0, c1, 0, lip, -1, PART.neon);
    s.bar(0, RUN, e * OUT + (e > 0 ? 0 : -0.03), e * OUT + (e > 0 ? 0.03 : 0), lip - 0.08, FALL + lip - 0.08, 0.05, PART.neon);
    // the passage seen from outside: a box that hangs below the ceiling
    s.along(RUN, RUN + L + T, e * OUT, FALL - 0.35, FALL + R + 0.3, e, PART.shell); s.box(RUN, RUN + L + T, e * OUT - 0.02, e * OUT + 0.02, FALL - 0.36, FALL - 0.31, PART.neon); s.across(RUN, c0, c1, FALL, FALL + R, -1, PART.shell);
  }
  s.flat(RUN, RUN + L + T, -OUT, OUT, FALL - 0.35, PART.shell, -1); s.across(RUN + L + T, -OUT, OUT, FALL - 0.35, FALL + R + 0.3, 1, PART.shell); s.across(RUN, -OUT, OUT, FALL - 0.35, FALL, -1, PART.shell); s.across(RUN, -OUT, OUT, FALL + R, FALL + R + 0.3, -1, PART.shell);
  for (const e of [-1, 1]) s.sign(name, RUN + (L + T) / 2, e * (OUT + 0.02), FALL + 0.85, e, 4.2);
  rails(s, 0, RUN, 0.1, FALL + 0.1); passage(s, RUN, FALL);
}
/** The entrance in the street; the frame lies at its mouth and leads down. */
export function entrance(s: Shape, name: number) {
  const end = RUN + L + T, [front, back] = HOUSE, low = -FALL;
  for (let i = 0; i < N; i++) { s.across(i * run, -W, W, -(i + 1) * rise, -i * rise, 1, PART.step); s.flat(i * run, (i + 1) * run, -W, W, -(i + 1) * rise, PART.step); }
  for (const e of [-1, 1]) {
    const c0 = Math.min(e * W, e * OUT), c1 = Math.max(e * W, e * OUT);
    s.along(0, RUN, e * W, 0, PARAPET, -e, PART.stair, low, PARAPET, [0, low]); s.along(0, RUN, e * OUT, -0.4, PARAPET, e, PART.shell); s.flat(0, RUN, c0, c1, PARAPET, PART.metal); s.across(0, c0, c1, -0.4, PARAPET, -1, PART.shell);
    s.box(0.02, RUN, e * (W + T / 2) - 0.03, e * (W + T / 2) + 0.03, PARAPET, PARAPET + 0.05, PART.neon);
    // the house over the passage, and what shines along its edges
    s.along(RUN, end, e * OUT, -0.4, front, e, PART.shell, -0.4, back); s.bar(RUN, end, e * OUT - 0.03, e * OUT + 0.03, front - 0.03, back - 0.03, 0.06, PART.neon); for (const [a, h] of [[RUN, front], [end, back]]) s.box(a - 0.03, a + 0.03, e * OUT - 0.03, e * OUT + 0.03, 0, h, PART.neon);
    s.sign(name, RUN + (L + T) / 2, e * (OUT + 0.03), 1.45, e, 4.4);
    // gates of light over the stairs, each a little lower than the one before
    for (let i = 0; i < 3; i++) { const a = 0.2 + i * 2.7, h = front - i * 0.12; s.box(a - 0.05, a + 0.05, e * (W + T / 2) - 0.05, e * (W + T / 2) + 0.05, PARAPET, h, PART.metal); s.box(a - 0.052, a - 0.02, e * W - 0.012, e * W + 0.012, PARAPET, h, PART.neon); }
  }
  for (let i = 0; i < 3; i++) { const a = 0.2 + i * 2.7, h = front - i * 0.12; s.box(a - 0.05, a + 0.05, -OUT + 0.05, OUT - 0.05, h, h + 0.1, PART.metal); s.box(a - 0.03, a + 0.03, -W, W, h - 0.03, h, PART.neon); }
  s.across(RUN, -OUT, OUT, low + R, front, -1, PART.shell); s.box(RUN - 0.03, RUN + 0.03, -OUT, OUT, front - 0.03, front + 0.03, PART.neon); s.box(RUN - 0.04, RUN, -W, W, low + R, low + R + 0.06, PART.neon); s.across(end, -OUT, OUT, -0.4, back, 1, PART.shell); s.box(end - 0.03, end + 0.03, -OUT, OUT, back - 0.03, back + 0.03, PART.neon);
  const l = Math.hypot(end - RUN, front - back); s.quad([s.at(RUN, -OUT, front), s.at(end, -OUT, back), s.at(end, OUT, back), s.at(RUN, OUT, front)], s.to((front - back) / l, 0, (end - RUN) / l), [[RUN, -OUT], [end, -OUT], [end, OUT], [RUN, OUT]], PART.metal);
  s.signAcross(name, RUN - 0.05, front - 0.75, -1, 3.5); s.signAcross(name, end + 0.04, 1.3, 1, 3.5);
  // the blue cube with the letter, high enough to be seen over everybody
  const m = 0.62, y = front + 1.2, uv = [[-m, -m], [m, -m], [m, m], [-m, m]] as const; s.box(RUN - 0.05, RUN + 0.05, -0.05, 0.05, front, y - m, PART.metal);
  for (const e of [-1, 1]) {
    s.quad([s.at(RUN + e * m, -m, y - m), s.at(RUN + e * m, m, y - m), s.at(RUN + e * m, m, y + m), s.at(RUN + e * m, -m, y + m)], s.to(e, 0, 0), uv, PART.letter); s.quad([s.at(RUN - m, e * m, y - m), s.at(RUN + m, e * m, y - m), s.at(RUN + m, e * m, y + m), s.at(RUN - m, e * m, y + m)], s.to(0, e, 0), uv, PART.letter);
    s.flat(RUN - m, RUN + m, -m, m, y + e * m, PART.metal, e);
  }
  rails(s, 0, RUN, 0, low); passage(s, RUN, low);
}
