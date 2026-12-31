import { BufferAttribute, BufferGeometry } from 'three';
import { HALL, inRoom, pillarsOf, PLATFORM, RAILS, type Room, ROOMS, sidesOf, TUBE } from '../under/area';

/** What a corner belongs to; the shader decides by it what is painted there. `uv` is in metres: along the room, and across it or above its floor. */
export const PART = { wall: 0, tube: 1, vault: 2, arch: 3, top: 4, side: 5, column: 6, bed: 7, rail: 8, lamp: 9, metal: 10, sign: 11 } as const;
type P3 = readonly [number, number, number];
/** Height above the floor at which the ceiling is, so far across. It stays below the roof that nobody gets through. */
const vault = (c: number) => 5.9 + 1.5 * (1 - (Math.abs(c) / HALL.wide) ** 4), arch = (c: number) => 3.9 + 1.6 * (1 - (Math.min(TUBE.wide, Math.abs(c)) / TUBE.wide) ** 3);
/** Metres: the size of a sign, and how many names lie below each other in the picture of all of them, in two columns. */
export const SIGN = { w: 6.4, h: 0.72, rows: 9 };

/** The picture of one hall or tunnel, in the coordinates of the world. `name` is the number of its sign. */
export function hall(r: Room, name: number): BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], part: number[] = [], idx: number[] = [], { floor: f } = r;
  const at = (a: number, c: number, y: number): P3 => { const [x, z] = inRoom(r, a, c); return [x, f + y, z]; };
  /** Four corners in turn, seen from the side to which `n` looks, whatever way round they are given. */
  const quad = (p: readonly [P3, P3, P3, P3], n: P3, uvs: readonly (readonly [number, number])[], id: number) => {
    const o = pos.length / 3; for (let i = 0; i < 4; i++) { pos.push(...p[i]); nor.push(...n); uv.push(...uvs[i]); part.push(id); }
    const u = p[1].map((v, i) => v - p[0][i]), w = p[2].map((v, i) => v - p[0][i]), turn = (u[1] * w[2] - u[2] * w[1]) * n[0] + (u[2] * w[0] - u[0] * w[2]) * n[1] + (u[0] * w[1] - u[1] * w[0]) * n[2];
    idx.push(...(turn > 0 ? [o, o + 1, o + 2, o, o + 2, o + 3] : [o, o + 2, o + 1, o, o + 3, o + 2]));
  };
  const flat = (a0: number, a1: number, c0: number, c1: number, y: number, id: number, up = 1) => quad([at(a0, c0, y), at(a1, c0, y), at(a1, c1, y), at(a0, c1, y)], [0, up, 0], [[a0, c0], [a1, c0], [a1, c1], [a0, c1]], id);
  const along = (a0: number, a1: number, c: number, y0: number, y1: number, s: number, id: number) => quad([at(a0, c, y0), at(a1, c, y0), at(a1, c, y1), at(a0, c, y1)], [-r.dz * s, 0, r.dx * s], [[a0, y0], [a1, y0], [a1, y1], [a0, y1]], id);
  const across = (a: number, c0: number, c1: number, y0: number, y1: number, s: number, id: number) => quad([at(a, c0, y0), at(a, c1, y0), at(a, c1, y1), at(a, c0, y1)], [r.dx * s, 0, r.dz * s], [[c0, y0], [c1, y0], [c1, y1], [c0, y1]], id);
  const box = (a0: number, a1: number, c0: number, c1: number, y0: number, y1: number, id: number) => { flat(a0, a1, c0, c1, y1, id); flat(a0, a1, c0, c1, y0, id, -1); along(a0, a1, c0, y0, y1, -1, id); along(a0, a1, c1, y0, y1, 1, id); across(a0, c0, c1, y0, y1, -1, id); across(a1, c0, c1, y0, y1, 1, id); };

  const high = r.id ? vault : arch, end = r.id ? r.long : r.long - 2.4, n = r.id ? 14 : 10, wall = r.id ? PART.wall : PART.tube;
  for (const { a, b, from, to, nx, nz, end: closes } of sidesOf(r)) {
    const top = closes ? HALL.high : high(r.wide) + 0.02;
    quad([[a[0], f, a[1]], [b[0], f, b[1]], [b[0], f + top, b[1]], [a[0], f + top, a[1]]], [nx, 0, nz], [[from, 0], [to, 0], [to, top], [from, top]], wall);
  }
  for (let i = 0; i < n; i++) {
    const c0 = ((i / n) * 2 - 1) * r.wide, c1 = (((i + 1) / n) * 2 - 1) * r.wide, y0 = high(c0), y1 = high(c1), l = Math.hypot(c1 - c0, y1 - y0), down = (y1 - y0) / l, k = -(c1 - c0) / l;
    quad([at(-end, c0, y0), at(end, c0, y0), at(end, c1, y1), at(-end, c1, y1)], [-r.dz * down, k, r.dx * down], [[-end, c0], [end, c0], [end, c1], [-end, c1]], r.id ? PART.vault : PART.arch);
    // above the mouth of a tunnel the end of the hall is closed
    if (r.id) for (const s of [-1, 1]) if (ROOMS.some((o) => !o.id && o.line === r.line && Math.hypot(...[0, 1].map((e) => inRoom(o, (Math.hypot(o.x - r.x, o.z - r.z) > 0 ? Math.sign((r.x - o.x) * o.dx + (r.z - o.z) * o.dz) : 1) * o.long, 0)[e] - inRoom(r, s * (r.long - 3), 0)[e])) < 4))
      quad([at(s * r.long, c0, arch(c0)), at(s * r.long, c1, arch(c1)), at(s * r.long, c1, HALL.high), at(s * r.long, c0, HALL.high)], [-r.dx * s, 0, -r.dz * s], [[c0, arch(c0)], [c1, arch(c1)], [c1, HALL.high], [c0, HALL.high]], PART.wall);
  }
  flat(-r.long, r.long, -r.wide, r.wide, r.id ? 0 : -0.012, PART.bed);
  // the rails run through a tunnel from the end of one hall to that of the other, and there they are as far apart as everywhere
  for (const s of [-1, 1]) for (const g of [-0.72, 0.72]) { const c = s * RAILS + g, e = r.id ? r.long : r.long - 2.9; flat(-e, e, c - 0.045, c + 0.045, 0.14, PART.rail); along(-e, e, c - 0.045, 0, 0.14, -1, PART.rail); along(-e, e, c + 0.045, 0, 0.14, 1, PART.rail); }

  const foot = r.id ? PLATFORM.high : 0;
  for (const [a, c] of pillarsOf(r)) {
    const top = high(c) + 0.1, w = 0.3;
    for (const s of [-1, 1]) {
      quad([at(a - w, c + s * w, foot), at(a + w, c + s * w, foot), at(a + w, c + s * w, top), at(a - w, c + s * w, top)], [-r.dz * s, 0, r.dx * s], [[-w, 0], [w, 0], [w, top], [-w, top]], PART.column);
      quad([at(a + s * w, c - w, foot), at(a + s * w, c + w, foot), at(a + s * w, c + w, top), at(a + s * w, c - w, top)], [r.dx * s, 0, r.dz * s], [[-w, 0], [w, 0], [w, top], [-w, top]], PART.column);
    }
  }
  if (r.id) {
    const { long: L, wide: W, high: H } = PLATFORM;
    flat(-L, L, -W, W, H, PART.top); for (const s of [-1, 1]) along(-L, L, s * W, 0, H, s, PART.side);
    for (const s of [-1, 1]) for (let i = 1; i < 4; i++) { const a = s * (L + (3 - i) * 0.45), y = (H * i) / 3; across(a, -W, W, y - H / 3, y, s, PART.side); if (i < 3) { flat(Math.min(a, a - s * 0.45), Math.max(a, a - s * 0.45), -W, W, y, PART.top); for (const k of [-1, 1]) along(Math.min(a, a - s * 0.45), Math.max(a, a - s * 0.45), k * W, 0, y, k, PART.side); } }
    // two long lamps, benches between the columns, and the name of the station on both walls and over the platform
    for (const c of [-2.4, 2.4]) box(-L + 2, L - 2, c - 0.09, c + 0.09, 4.62, 4.74, PART.lamp);
    for (let a = -36; a <= 36; a += 24) { box(a - 1.1, a + 1.1, -0.42, 0.42, H + 0.4, H + 0.47, PART.metal); for (const e of [-0.9, 0.9]) box(a + e - 0.05, a + e + 0.05, -0.34, 0.34, H, H + 0.4, PART.metal); }
    const u = (name >= SIGN.rows ? 0.5 : 0), v = 1 - ((name % SIGN.rows) + 1) / SIGN.rows, map = (flip: boolean): [number, number][] => { const [p, q] = flip ? [u, u + 0.5] : [u + 0.5, u]; return [[p, v], [q, v], [q, v + 1 / SIGN.rows], [p, v + 1 / SIGN.rows]]; };
    const sign = (a: number, c: number, y: number, s: number) => quad([at(a - SIGN.w / 2, c, y), at(a + SIGN.w / 2, c, y), at(a + SIGN.w / 2, c, y + SIGN.h), at(a - SIGN.w / 2, c, y + SIGN.h)], [-r.dz * s, 0, r.dx * s], map(s > 0), PART.sign);
    for (let a = -40; a <= 40; a += 20) for (const s of [-1, 1]) sign(a, s * (HALL.wide - 0.04), 2.5, -s);
    for (const a of [-30, 0, 30]) for (const s of [-1, 1]) {
      const w = SIGN.w / 2, h = 3.55; quad([at(a + s * 0.08, -w, h), at(a + s * 0.08, w, h), at(a + s * 0.08, w, h + SIGN.h), at(a + s * 0.08, -w, h + SIGN.h)], [r.dx * s, 0, r.dz * s], map(s < 0), PART.sign);
      if (s > 0) { flat(a - 0.08, a + 0.08, -w, w, h, PART.metal, -1); flat(a - 0.08, a + 0.08, -w, w, h + SIGN.h, PART.metal); for (const c of [-w + 0.3, w - 0.3]) box(a - 0.03, a + 0.03, c - 0.03, c + 0.03, h + SIGN.h, vault(c), PART.metal); }
    }
  } else for (const s of [-1, 1]) box(-end, end, s * 7.75 - 0.05, s * 7.75 + 0.05, 2.9, 2.98, PART.lamp);

  const g = new BufferGeometry();
  for (const [key, list, size] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['aPart', part, 1]] as const) g.setAttribute(key, new BufferAttribute(new Float32Array(list), size));
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}
