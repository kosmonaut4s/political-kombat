import { CELLS, CHUNK, type Chunk, chunkOf, keyOf, type Solid } from '../core/chunk';
import { BANDS, LINES, station, type StationId } from './net';

/**
 * Metres: half the length and width of a hall and its height, the same for a tunnel, and the platform in the middle of a hall. RAILS: how far beside the middle of the way the
 * rails of each direction lie, everywhere the same: so they run straight on out of a hall, and a train has its doors at the edge of the platform.
 */
export const HALL = { long: 60, wide: 7.8, high: 8.4 }, TUBE = { wide: 7.6, high: 5.6 }, PLATFORM = { long: 52, wide: 4, high: 0.95 }, RAILS = 5.42;
/** Metres of the tunnel behind the last station of a line, in which its trains turn. */
export const TURN = 150;
/**
 * The stairs, the same in the street and on a platform: so many steps, their height and depth, half their width, and the length and height of the passage they lead to.
 * Halfway through that one passes from the city into what lies below it. In a hall they begin so far along it.
 */
export const STAIR = { steps: 27, rise: 0.18, run: 0.3, half: 1.7, wall: 0.2, /* the stairs below move: half of what stands between those that go up and those that go down, how wide it is beside them, and how far both reach beyond their ends */ mid: 0.13, skirt: 0.2, over: 0.62, flat: 5, room: 2.3, from: 37, /** metres into the passage at which one is on the other side, and comes out there */ pass: 2.6, out: 2.3 } as const;
export const FALL = STAIR.steps * STAIR.rise, RUN = STAIR.steps * STAIR.run;
/** Heights of the floors. The U6 crosses the two others and so lies above them; everybody in the city is far above both. */
export const DEEP = -26, UPPER = -15, levelOf = (line: string): number => (line === 'U6' ? UPPER : DEEP);
/** what the walls are, for the picture */
export const KIND = { wall: 0, tube: 1, roof: 2, platform: 3, column: 4, slab: 5, stair: 6, bench: 7, stand: 8 } as const;
/** The benches on a platform: where along it their middles are, half their length and width, and the height one sits at. */
/** The kiosk and the machines, which stand in the middle as well: narrow enough for those who pass between them and the columns. */
export const STANDS = { stall: { at: [0], long: 1.86, wide: 0.66, high: 2.35 }, vending: { at: [-18, 18], long: 0.97, wide: 0.42, high: 1.94 }, /** who plays the drums, only where BANDS says so */ band: { at: [14.2], long: 0.72, wide: 0.55, high: 1.3 } } as const;
/** Somebody plays on this platform. */
export const plays = (r: Room): boolean => BANDS.some((b) => b.id === r.id && b.line === r.line);
export const BENCH = { at: [-26, -10, 10, 26], long: 1.1, wide: 0.42, high: 0.47 } as const;
const THICK = 0.6, OVERLAP = 3, SLAB = 0.8;

/** A piece of the way with four right angles: its middle, where it leads to, and half of its length and width. */
export interface Room { line: string; /** null in a tunnel */ id: StationId | null; /** behind the last station: trains turn here */ turn?: true; x: number; z: number; /** the direction along it, of length 1 */ dx: number; dz: number; long: number; wide: number; high: number; floor: number; /** a tunnel is made of many pieces: how far along it the middle of this one lies from its own, and half of its whole length */ at: number; half?: number }

/** Two lines that end at the same place cannot have the same hall: that of the U2 lies beside the other one. */
const ASIDE: Readonly<Record<string, readonly [number, number]>> = { 'U2 alexanderplatz': [78, 62] };
/** Where the tunnel behind the last station would run into another line it leaves the hall in this direction. */
const BEND: Readonly<Record<string, readonly [number, number]>> = { 'U2 alexanderplatz': [0.6, -0.8] };
const middle = (line: string, id: StationId) => { const s = station(id), [a, b] = ASIDE[`${line} ${id}`] ?? [0, 0]; return { x: s.x + a, z: s.z + b }; };

/** The middle of a line from the end of one of its turning tunnels to that of the other, and the numbers of the points at which its halls begin; they end at the next one. */
export interface Spine { line: string; at: readonly (readonly [number, number])[]; halls: readonly number[] }
export const SPINES: Spine[] = [];
/** Degrees that a tunnel bends from one of its pieces to the next. */
const BENDS = 4;
/** Places on the soft bend that leaves `a` in the direction `u` and comes to `b` in the direction `v`, close enough for straight pieces between them. */
function bend(a: Point, u: Point, b: Point, v: Point): Point[] {
  const h = Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.36, c = [0, 1].map((i) => [a[i], a[i] + u[i] * h, b[i] - v[i] * h, b[i]]), N = 400;
  const at = (t: number): Point => { const s = 1 - t; return c.map(([p, q, r, e]) => p * s ** 3 + 3 * q * s * s * t + 3 * r * s * t * t + e * t ** 3) as unknown as Point; }, out: Point[] = [a]; let turned = 0, last = Math.atan2(u[1], u[0]);
  for (let i = 1; i < N; i++) { const p = at(i / N), q = at((i + 1) / N), way = Math.atan2(q[1] - p[1], q[0] - p[0]); turned += Math.abs(Math.atan2(Math.sin(way - last), Math.cos(way - last))); last = way; if (turned > (BENDS * Math.PI) / 180) { out.push(p); turned = 0; } }
  return [...out, b];
}
type Point = readonly [number, number];

function rooms(): Room[] {
  return LINES.flatMap(({ id: line, stops }) => {
    const floor = levelOf(line), at = stops.map((s) => middle(line, s));
    const halls = stops.map((id, i): Room => { const a = at[Math.max(0, i - 1)], b = at[Math.min(at.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); return { line, id, ...at[i], dx: (b.x - a.x) / l, dz: (b.z - a.z) / l, long: HALL.long, wide: HALL.wide, high: HALL.high, floor, at: 0 }; });
    const tube = (points: readonly Point[], turn?: true): Room[] => {
      const long = points.slice(1).map((q, i) => Math.hypot(q[0] - points[i][0], q[1] - points[i][1])), half = long.reduce((s, l) => s + l, 0) / 2; let from = -half;
      return long.map((l, i): Room => { const [ax, az] = points[i], [bx, bz] = points[i + 1], mid = from + l / 2; from += l; return { line, id: null, ...(turn && { turn }), x: (ax + bx) / 2, z: (az + bz) / 2, dx: (bx - ax) / l, dz: (bz - az) / l, long: l / 2 + OVERLAP, wide: TUBE.wide, high: TUBE.high, floor, at: mid, half }; });
    };
    const end = (h: Room, s: number): Point => [h.x + h.dx * s * h.long, h.z + h.dz * s * h.long];
    const tubes = halls.slice(1).map((q, i) => bend(end(halls[i], 1), [halls[i].dx, halls[i].dz], end(q, -1), [q.dx, q.dz]));
    const [first, last] = ([[halls[0], -1], [halls[halls.length - 1], 1]] as const).map(([h, s]) => { const a = end(h, s), u = [h.dx * s, h.dz * s] as const, v = BEND[`${line} ${h.id}`] ?? u; return bend(a, u, [a[0] + v[0] * TURN, a[1] + v[1] * TURN], v); });
    const points: Point[] = [...first].reverse(), starts: number[] = []; halls.forEach((_, i) => { starts.push(points.length - 1); points.push(...(i < tubes.length ? tubes[i] : last)); }); SPINES.push({ line, at: points, halls: starts });
    return [...halls, ...tubes.flatMap((t) => tube(t)), ...tube(first, true), ...tube(last, true)];
  });
}
export const ROOMS: readonly Room[] = rooms();
export const hallOf = (line: string, id: StationId): Room => ROOMS.find((r) => r.line === line && r.id === id)!;
export const linesOf = (id: StationId): string[] => LINES.filter((l) => l.stops.includes(id)).map((l) => l.id);
/** The stairs of a hall: at its end `s`. They lead up to the street, or to the hall of another line. From the street one comes to the first line of a station. */
export interface Flight { hall: Room; s: 1 | -1; to: 'street' | Room }
export const FLIGHTS: readonly Flight[] = ROOMS.flatMap((hall): Flight[] => {
  if (!hall.id) return []; const all = linesOf(hall.id), other = all.find((l) => l !== hall.line);
  return [{ hall, s: 1, to: 'street' }, ...(other ? [{ hall, s: -1 as const, to: hallOf(other, hall.id) }] : [])];
});
/** The place in the world that lies so far along a room and so far across it. */
export const inRoom = (r: Room, along: number, across: number): [number, number] => [r.x + r.dx * along - r.dz * across, r.z + r.dz * along + r.dx * across];
/** Whether a place lies in a room, seen from above, with `spare` metres to its walls. */
const holds = (r: Room, x: number, z: number, spare = 0): boolean => Math.abs((x - r.x) * r.dx + (z - r.z) * r.dz) <= r.long - spare && Math.abs((z - r.z) * r.dx - (x - r.x) * r.dz) <= r.wide - spare;
/** The room somebody is in whose feet are at `y`; halls come before tunnels. */
export const roomAt = (x: number, y: number, z: number): Room | null => { let tube: Room | null = null; for (const r of ROOMS) if (y > r.floor - 1 && y < r.floor + r.high && holds(r, x, z)) { if (r.id) return r; tube = r; } return tube; };

type Wall = Solid & { kind: number };
export const block = (r: Room, a0: number, a1: number, c0: number, c1: number, base: number, top: number, kind: number, thin?: true): Wall => ({ ring: [inRoom(r, a0, c0), inRoom(r, a1, c0), inRoom(r, a1, c1), inRoom(r, a0, c1)].flat(), base, top, kind, ...(thin && { thin }) });

/** The parts of one side of a room that no other room of the same floor opens. `side`: from where to where along the edge, and how to get from there to a place. */
function closed(r: Room, from: number, to: number, at: (v: number) => [number, number]): [number, number][] {
  let left: [number, number][] = [[from, to]]; const [x0, z0] = at(from), [x1, z1] = at(to), long = to - from;
  for (const o of ROOMS) {
    if (o === r || o.floor !== r.floor) continue;
    let a = 0, b = 1; // the part of the edge that lies within the other room
    for (const [nx, nz, w] of [[o.dx, o.dz, o.long], [-o.dz, o.dx, o.wide]]) {
      const p = (x0 - o.x) * nx + (z0 - o.z) * nz, d = (x1 - x0) * nx + (z1 - z0) * nz;
      if (Math.abs(d) < 1e-9) { if (Math.abs(p) >= w) b = -1; continue; }
      const u = (-w - p) / d, v = (w - p) / d; a = Math.max(a, Math.min(u, v)); b = Math.min(b, Math.max(u, v));
    }
    if (b - a < 1e-6) continue;
    const s = from + a * long, e = from + b * long;
    left = left.flatMap(([p, q]): [number, number][] => (e <= p || s >= q ? [[p, q]] : [[p, Math.max(p, s)], [Math.min(q, e), q]])).filter(([p, q]) => q - p > 0.01);
  }
  return left;
}

/** Where the columns of a room stand, along it and across: in two rows, on the platform and between the rails. */
export function pillarsOf({ long, turn, at, half }: Room): [number, number][] {
  if (turn) return []; const out: [number, number][] = [], put = (a: number) => out.push([a, -2.4], [a, 2.4]);
  if (half === undefined) for (let i = -3.5; i <= 3.5; i++) put(i * 12); else for (let n = Math.ceil((at - long + OVERLAP) / 12); n * 12 < at + long - OVERLAP; n++) if (Math.abs(n * 12) <= half - 8) put(n * 12 - at);
  return out;
}

/** The walls of a room as somebody inside sees them: from where to where, and the direction they look in. */
export interface Side { a: [number, number]; b: [number, number]; from: number; to: number; nx: number; nz: number; end: boolean }
export function sidesOf(r: Room): Side[] {
  const { long, wide, dx, dz } = r;
  return [-1, 1].flatMap((s): Side[] => [
    ...closed(r, -long, long, (v) => inRoom(r, v, s * wide)).map(([from, to]): Side => ({ a: inRoom(r, from, s * wide), b: inRoom(r, to, s * wide), from, to, nx: dz * s, nz: -dx * s, end: false })),
    ...closed(r, -wide, wide, (v) => inRoom(r, s * long, v)).map(([from, to]): Side => ({ a: inRoom(r, s * long, from), b: inRoom(r, s * long, to), from, to, nx: -dx * s, nz: -dz * s, end: true })),
  ]);
}

function walls(): Wall[] {
  const out: Wall[] = [];
  for (const r of ROOMS) {
    const { long, wide, floor, high } = r, kind = r.id ? KIND.wall : KIND.tube, top = floor + HALL.high + 1;
    for (const { a, b, nx, nz } of sidesOf(r)) out.push({ ring: [...a, ...b, b[0] - nx * THICK, b[1] - nz * THICK, a[0] - nx * THICK, a[1] - nz * THICK], base: floor - SLAB, top, kind });
    out.push(block(r, -long, long, -wide, wide, floor + high, top, KIND.roof));
    // the upper line runs on a floor of its own, the others on the ground
    if (floor !== DEEP) out.push(block(r, -long - THICK, long + THICK, -wide - THICK, wide + THICK, floor - SLAB, floor, KIND.slab));
    if (!r.id) { for (const [a, c] of pillarsOf(r)) out.push(block(r, a - 0.3, a + 0.3, c - 0.3, c + 0.3, floor, floor + high, KIND.column, true)); continue; }
    const P = PLATFORM; out.push(block(r, -P.long, P.long, -P.wide, P.wide, floor, floor + P.high, KIND.platform));
    for (const s of [-1, 1]) for (let i = 1; i < 3; i++) out.push(block(r, s * P.long, s * (P.long + (3 - i) * 0.45), -P.wide, P.wide, floor, floor + (P.high * i) / 3, KIND.platform));
    for (const [a, c] of pillarsOf(r)) out.push(block(r, a - 0.3, a + 0.3, c - 0.3, c + 0.3, floor + P.high, floor + high, KIND.column, true));
    for (const a of BENCH.at) out.push(block(r, a - BENCH.long, a + BENCH.long, -BENCH.wide, BENCH.wide, floor + P.high, floor + P.high + BENCH.high, KIND.bench, true), block(r, a - BENCH.long, a + BENCH.long, -0.07, 0.07, floor + P.high + BENCH.high, floor + P.high + 0.95, KIND.bench, true));
    for (const [kind, { at, long, wide, high }] of Object.entries(STANDS)) if (kind !== 'band' || plays(r)) for (const a of at) out.push(block(r, a - long, a + long, -wide, wide, floor + P.high, floor + P.high + high, KIND.stand, true));
  }
  const { steps, rise, run, half, wall, flat, room, from, mid, skirt, over } = STAIR;
  for (const { hall: r, s } of FLIGHTS) {
    const y = r.floor + PLATFORM.high, along = (a: number, b: number, c0: number, c1: number, base: number, top: number, thin?: true) => out.push(block(r, Math.min(s * a, s * b), Math.max(s * a, s * b), c0, c1, base, top, KIND.stair, thin)), end = from + RUN + flat;
    // what lies below the steps: those move, see escalator.ts, and are never lower than this
    for (let i = 1; i < steps; i++) along(from + i * run, from + (i + 1) * run, -half, half, y, y + i * rise);
    const low = y - 0.05, high = y + FALL - 0.05;
    for (const [c0, c1] of [[-half, skirt - half], [-mid, mid], [half - skirt, half]]) for (let i = 0; i < steps; i += 3) along(from + i * run, from + (i + 3) * run, c0, c1, low, y + (i + 2) * rise + 0.95, true);
    for (const c of [-half, half - skirt]) { along(from - over, from, c, c + skirt, low, y + 0.95, true); along(from + RUN, from + RUN + over, c, c + skirt, high, y + FALL + 0.95, true); }
    // between the two it is pointed, so that whoever walks towards its middle comes to the side that goes their way
    for (const [a, to, c, base] of [[from, from - over, -s * 0.09, low], [from + RUN, from + RUN + over, s * 0.09, high]]) out.push({ ring: [[a, -mid], [a, mid], [to, c]].flatMap(([p, q]) => inRoom(r, s * p, q)), base, top: base + 1, kind: KIND.stair, thin: true });
    along(from + RUN, end, -half - wall, half + wall, y + FALL - 0.35, y + FALL); along(end, end + wall, -half - wall, half + wall, y + FALL - 0.35, y + FALL + room);
    for (const c of [-half - wall, half]) { for (let i = 0; i < steps; i += 3) along(from + i * run, from + (i + 3) * run, c, c + wall, y, y + (i + 2) * rise + 1, true); along(from + RUN, end, c, c + wall, y + FALL, y + FALL + room); }
  }
  return out;
}

let pieces: Map<string, Solid[]> | null = null;
/** Everything there is below Berlin, by the piece of the world it lies in. */
function sorted(all: readonly Wall[] = walls()): Map<string, Solid[]> {
  const map = new Map<string, Solid[]>();
  for (const w of all) {
    const xs = w.ring.filter((_, i) => i % 2 === 0), zs = w.ring.filter((_, i) => i % 2 === 1);
    for (let cx = chunkOf(Math.min(...xs) - 1); cx <= chunkOf(Math.max(...xs) + 1); cx++) for (let cz = chunkOf(Math.min(...zs) - 1); cz <= chunkOf(Math.max(...zs) + 1); cz++) {
      const key = keyOf(cx, cz), list = map.get(key) ?? []; map.set(key, list);
      list.push({ ...w, ring: w.ring.map((v, i) => v - (i % 2 ? cz : cx) * CHUNK) });
    }
  }
  return map;
}
/** A piece of the world below the city, as the engine wants it; null where nobody has dug. */
export function underChunk(cx: number, cz: number): Promise<Chunk | null> {
  const solids = (pieces ??= sorted()).get(keyOf(cx, cz)); if (!solids) return Promise.resolve(null);
  return Promise.resolve({ cx, cz, heights: new Float32Array((CELLS + 1) ** 2).fill(DEEP), solids, things: [] });
}
/** All of it, and `more` that belongs to no line. */
export const allChunks = (more: readonly Wall[] = []): Chunk[] => [...(more.length ? sorted([...walls(), ...more]) : (pieces ??= sorted()))].map(([key, solids]) => { const [cx, cz] = key.split('_').map(Number); return { cx, cz, heights: new Float32Array((CELLS + 1) ** 2).fill(DEEP), solids, things: [] }; });
/** What somebody who stands there can use: the half of a bench on their side, with the way one looks from it, a machine or the kiosk. */
export function offerAt(x: number, y: number, z: number, reach: number): { kind: 'bench' | 'vending' | 'stall'; x: number; y: number; z: number; turn: number } | null {
  const r = roomAt(x, y, z); if (!r?.id || Math.abs(y - r.floor - PLATFORM.high) > 0.4) return null; const dx = x - r.x, dz = z - r.z, a = dx * r.dx + dz * r.dz, c = dz * r.dx - dx * r.dz, s = c < 0 ? -1 : 1;
  for (const kind of ['stall', 'vending'] as const) { const { at, long, wide } = STANDS[kind]; if (at.some((m) => Math.abs(a - m) < long && Math.abs(c) < wide + reach * 0.6)) return { kind, x, y, z, turn: 0 }; }
  const m = BENCH.at.find((b) => Math.abs(a - b) < BENCH.long + 0.3 && Math.abs(c) < BENCH.wide + reach * 0.6); if (m === undefined) return null;
  const [px, pz] = inRoom(r, m, s * 0.2); return { kind: 'bench', x: px, y: r.floor + PLATFORM.high, z: pz, turn: Math.atan2(-r.dz * s, r.dx * s) };
}
/** Where somebody steps out of the lift of a station: on the platform, looking along it. */
export function platformOf(id: StationId, line = LINES.find((l) => l.stops.includes(id))!.id): { x: number; y: number; z: number; heading: number } {
  const r = hallOf(line, id), [x, z] = inRoom(r, -14, 0);
  return { x, y: r.floor + PLATFORM.high, z, heading: Math.atan2(r.dx, r.dz) };
}
