import type { BufferGeometry } from 'three';
import { FLIGHTS, HALL, inRoom, pillarsOf, PLATFORM, RAILS, type Room, ROOMS, sidesOf, STAIR, TUBE } from '../under/area';
import { posterAt, POSTERS } from './UnderPosters';
import { PART, Shape, SIGN, stairsUp } from './UnderShape';

/** Metres: the board that tells when the next train comes. */
const BOARD = { w: 3, h: 0.4 };
/** Height above the floor at which the ceiling is, so far across. It stays below the roof that nobody gets through. */
export const vault = (c: number) => 6.5 + 1.75 * (1 - (Math.abs(c) / HALL.wide) ** 4), arch = (c: number) => 3.9 + 1.6 * (1 - (Math.min(TUBE.wide, Math.abs(c)) / TUBE.wide) ** 3);

/** A ceiling of `n` flat strips from one wall to the other, as high as `high` says. */
export function ceiling(s: Shape, r: Room, high: (c: number) => number, end: number, n: number, id: number) {
  for (let i = 0; i < n; i++) {
    const c0 = ((i / n) * 2 - 1) * r.wide, c1 = (((i + 1) / n) * 2 - 1) * r.wide, y0 = high(c0), y1 = high(c1), l = Math.hypot(c1 - c0, y1 - y0), down = (y1 - y0) / l, k = -(c1 - c0) / l;
    s.quad([s.at(-end, c0, y0), s.at(end, c0, y0), s.at(end, c1, y1), s.at(-end, c1, y1)], [-r.dz * down, k, r.dx * down], [[-end, c0], [end, c0], [end, c1], [-end, c1]], id);
  }
}
/** The picture of one hall or tunnel, in the coordinates of the world. `name` is the number of its sign. */
export function hall(r: Room, name: number): BufferGeometry {
  const s0 = new Shape({ x: r.x, y: r.floor, z: r.z, dx: r.dx, dz: r.dz }), { floor: f } = r, at = s0.at.bind(s0), quad = s0.quad.bind(s0), flat = s0.flat.bind(s0), along = s0.along.bind(s0), across = s0.across.bind(s0), box = s0.box.bind(s0);

  s0.u = r.at;
  const high = r.id ? vault : arch, end = r.id ? r.long : r.long - 2.4, n = r.id ? 14 : 10, wall = r.id ? PART.wall : PART.tube;
  for (const { a, b, from, to, nx, nz, end: closes } of sidesOf(r)) {
    const top = closes ? HALL.high : high(r.wide) + 0.02;
    quad([[a[0], f, a[1]], [b[0], f, b[1]], [b[0], f + top, b[1]], [a[0], f + top, a[1]]], [nx, 0, nz], [[from, 0], [to, 0], [to, top], [from, top]], wall);
  }
  ceiling(s0, r, high, end, n, r.id ? PART.vault : PART.arch);
  // above the mouth of a tunnel the end of the hall is closed
  if (r.id) for (let i = 0; i < n; i++) {
    const c0 = ((i / n) * 2 - 1) * r.wide, c1 = (((i + 1) / n) * 2 - 1) * r.wide; for (const s of [-1, 1]) if (ROOMS.some((o) => !o.id && o.line === r.line && Math.hypot(...[0, 1].map((e) => inRoom(o, (Math.hypot(o.x - r.x, o.z - r.z) > 0 ? Math.sign((r.x - o.x) * o.dx + (r.z - o.z) * o.dz) : 1) * o.long, 0)[e] - inRoom(r, s * (r.long - 3), 0)[e])) < 4))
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
    // two long lamps, and the name of the station on both walls and over the platform, with posters between
    for (const c of [-2.4, 2.4]) box(-L + 2, L - 2, c - 0.09, c + 0.09, 4.62, 4.74, PART.lamp);
    for (let a = -40; a <= 40; a += 20) for (const s of [-1, 1]) s0.sign(name, a, s * (HALL.wide - 0.04), 2.5, -s);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const a = i * 20 - 30, c = s * (HALL.wide - 0.03); box(a - 1.78, a + 1.78, Math.min(c, c + s * 0.03), Math.max(c, c + s * 0.03), 1.14, 3.56, PART.metal); s0.poster(posterAt((name * 5 + i * 2 + (s > 0 ? 1 : 0)) % POSTERS), a - 1.7, a + 1.7, c - s * 0.012, 1.22, 3.48, -s); }
    // when the next train comes, over the side at which it stops: seen from both ends
    for (const a of [-15, 15]) for (const back of [0, 1]) {
      const c = back ? -2.05 : 2.05, w = BOARD.w / 2, y = 3.42; box(a - 0.07, a + 0.07, c - w - 0.05, c + w + 0.05, y - 0.05, y + BOARD.h + 0.05, PART.side); for (const e of [-0.9, 0.9]) box(a - 0.025, a + 0.025, c + e - 0.025, c + e + 0.025, y + BOARD.h, vault(c + e), PART.metal);
      for (const s of [-1, 1]) { const u = s0.u; s0.u = back * 2; quad([at(a + s * 0.075, c - w, y), at(a + s * 0.075, c + w, y), at(a + s * 0.075, c + w, y + BOARD.h), at(a + s * 0.075, c - w, y + BOARD.h)], s0.to(s, 0, 0), s < 0 ? [[0, 0], [1, 0], [1, 1], [0, 1]] : [[1, 0], [0, 0], [0, 1], [1, 1]], PART.board); s0.u = u; }
    }
    for (const a of [-30, 0, 30]) for (const s of [-1, 1]) {
      const w = SIGN.w / 2, h = 3.55; s0.signAcross(name, a + s * 0.08, h, s);
      if (s > 0) { flat(a - 0.08, a + 0.08, -w, w, h, PART.metal, -1); flat(a - 0.08, a + 0.08, -w, w, h + SIGN.h, PART.metal); for (const c of [-w + 0.3, w - 0.3]) box(a - 0.03, a + 0.03, c - 0.03, c + 0.03, h + SIGN.h, vault(c), PART.metal); }
    }
  } else for (const s of [-1, 1]) box(-end, end, s * (TUBE.wide - 0.45) - 0.05, s * (TUBE.wide - 0.45) + 0.05, 2.9, 2.98, PART.lamp);

  for (const { hall: h, s } of FLIGHTS) if (h === r) { const [x, z] = inRoom(r, s * STAIR.from, 0); s0.f = { x, y: f + PLATFORM.high, z, dx: r.dx * s, dz: r.dz * s }; stairsUp(s0, name); }
  return s0.geometry();
}
