import { MEMORIAL, SURF, SURF_STEP } from '../city/format';
import { CITY_START, toStill, WAR_MEMORIAL, WAR_PLAN } from '../city/places';
import { ARENAS } from '../city/arenas';
import { STALLS } from '../city/stalls';
import { CELLS, CHUNK, type Chunk, chunkOf, keyOf, type Solid } from '../core/chunk';
import { RIVALS } from '../fight/rivalList';

/** Side of a square that is worked out at once, how many of them a chunk has along a side, and samples along one of a square: every half metre, both edges included. */
const TILE = 25, PER = CHUNK / TILE, N = TILE * 2 + 1;
/** Squares along a side of all that can be known, 3.2 km to every side of the origin: more than the surveyed area. */
const WIDE = 256, HALF = WIDE / 2;
/** Metres from which on it does not matter how far away something is. */
const FAR = 1.5;
/** What is lower or higher than this above the ground is in nobody's way. A square of the ground that rises by more than this from one corner to the next is a bank or a pit. */
const LOW = 0.06, HIGH = 2.2, SIDE = CHUNK / CELLS, STEEP = 0.25 * SIDE;
/** How near the middle of somebody may come to anything. */
export const BODY = 0.45;
/** What a stall takes up, along its counter and out of it, with the metres that stay free around: the van, its board and its two tables. */
const STAND = [[-0.8, 0, 1.55], [0, 0, 1.55], [0.8, 0, 1.55], [-1.35, 2.5, 0.65], [-2.45, 2.5, 0.5], [2.45, 2.7, 0.5]] as const;
/** Where somebody else stands or something is sold: x, z and how far away the middle of everybody stays. */
const TAKEN = [...RIVALS.map((r) => [r.x, r.z, 1.6]), [CITY_START.x, CITY_START.z, 3], ...ARENAS.map((a) => [a.x, a.z, 4]), ...STALLS.flatMap(({ x, z, turn }) => STAND.map(([u, v, r]) => [x + Math.cos(turn) * u + Math.sin(turn) * v, z - Math.sin(turn) * u + Math.cos(turn) * v, r]))].map(([x, z, r]) => [x, z, r - BODY] as const);

/** Metres to the nearest `wall`, post or water, negative inside of it; with `hard` the road counts as well, with `room` also the grass; `kerb`: to the road, up to 16; `y`: height of the ground. */
interface Tile { wall: Float32Array; hard: Float32Array; room: Float32Array; kerb: Float32Array; y: Float32Array }
export type Field = keyof Tile;
const tile = (): Tile => ({ wall: new Float32Array(N * N), hard: new Float32Array(N * N), room: new Float32Array(N * N), kerb: new Float32Array(N * N), y: new Float32Array(N * N) });
/** Nothing is known here. */
const NONE = tile();
for (const f of Object.values(NONE) as Float32Array[]) f.fill(NaN);
/** While a square is worked out: metres to the nearest outline, and whether a place is inside of one. */
const edge = new Float32Array(N * N), inside = new Uint8Array(N * N);
const index = (tx: number, tz: number) => (tz + HALF) * WIDE + tx + HALF;

/** The memorials: nobody is loud or shines there, see `MEMORIAL`, `WAR_MEMORIAL` and `STILL`. */
export const quiet = (x: number, z: number, more = 0): boolean =>
  Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1)) < 40 + more || Math.hypot(x - WAR_MEMORIAL.x, z - WAR_MEMORIAL.z) < WAR_PLAN.quiet + more || toStill(x, z) < more;

/**
 * Where people can walk. What `Ground` finds out anew for every question is worked out here once for a square of 25 metres, when somebody first comes
 * there, and then only looked up: a crowd asks a thousand times in every picture.
 */
export class Routes {
  private readonly pieces = new Map<string, { chunk: Chunk; boxes: Float32Array }>();
  /** what only stands there for a while, by where it comes from */
  private loose: { solids: readonly Solid[]; boxes: Float32Array }[] = [];
  private readonly tiles: (Tile | null)[] = new Array<Tile | null>(WIDE * WIDE).fill(null);
  /** squares that may still be worked out before the next picture; until then nothing is known of the others */
  spare = 0;

  add(chunk: Chunk): void {
    this.pieces.set(keyOf(chunk.cx, chunk.cz), { chunk, boxes: boxesOf(chunk.solids) }); this.forget(chunk);
  }
  /** All that stands about just now and will be gone again, as building sites do. As long as the lists are the same ones nothing is worked out. */
  block(all: readonly (readonly Solid[])[]): void {
    const { loose } = this; if (all.length === loose.length && all.every((s, i) => s === loose[i].solids)) return;
    this.loose = all.map((solids) => loose.find((l) => l.solids === solids) ?? { solids, boxes: boxesOf(solids) });
    for (const l of [...loose, ...this.loose]) if (!loose.includes(l) || !this.loose.includes(l)) for (let i = 0; i < l.boxes.length; i += 4) {
      const [u0, v0, u1, v1] = [l.boxes[i] - FAR, l.boxes[i + 1] - FAR, l.boxes[i + 2] + FAR, l.boxes[i + 3] + FAR].map((v) => Math.floor(v / TILE));
      for (let tz = v0; tz <= v1; tz++) for (let tx = u0; tx <= u1; tx++) if (Math.max(Math.abs(tx), Math.abs(tz)) < HALF) this.tiles[index(tx, tz)] = null;
    }
  }
  remove(key: string): void { const p = this.pieces.get(key); if (p) { this.pieces.delete(key); this.forget(p.chunk); } }
  /** Walls of a piece are also near the squares beside it. */
  private forget({ cx, cz }: Chunk) { for (let tz = cz * PER - 1; tz <= (cz + 1) * PER; tz++) for (let tx = cx * PER - 1; tx <= (cx + 1) * PER; tx++) if (Math.max(Math.abs(tx), Math.abs(tz)) < HALF) this.tiles[index(tx, tz)] = null; }

  /** NaN where nothing is known. */
  read(f: Field, x: number, z: number): number {
    const tx = Math.floor(x / TILE), tz = Math.floor(z / TILE);
    if (!(Math.max(Math.abs(tx), Math.abs(tz)) < HALF)) return NaN;
    let t = this.tiles[index(tx, tz)];
    if (!t) { if (this.spare <= 0) return NaN; this.spare--; t = this.tiles[index(tx, tz)] = this.build(tx, tz); }
    const q = t[f], u = (x - tx * TILE) * 2, v = (z - tz * TILE) * 2, i = Math.min(N - 2, u | 0), j = Math.min(N - 2, v | 0), a = u - i, b = v - j, k = j * N + i;
    return (q[k] * (1 - a) + q[k + 1] * a) * (1 - b) + (q[k + N] * (1 - a) + q[k + N + 1] * a) * b;
  }

  /** Whether nothing higher than a post stands between two places. */
  sees(x: number, z: number, tx: number, tz: number): boolean {
    const d = Math.hypot(tx - x, tz - z), n = Math.ceil(d);
    for (let i = 1; i < n; i++) if (!(this.read('wall', x + ((tx - x) * i) / n, z + ((tz - z) * i) / n) > -0.7)) return false;
    return true;
  }
  /** Whether this is a street or a square. In a yard a house stands between it and the road, or all around. */
  street(x: number, z: number): boolean {
    const d = this.read('kerb', x, z);
    if (d < 15) {
      const gx = this.read('kerb', x + 1, z) - this.read('kerb', x - 1, z), gz = this.read('kerb', x, z + 1) - this.read('kerb', x, z - 1), l = Math.hypot(gx, gz) || 1;
      return this.sees(x, z, x - (gx / l) * d, z - (gz / l) * d);
    }
    let free = 0;
    for (let i = 0; i < 8; i++) if (this.sees(x, z, x + Math.sin((i * Math.PI) / 4) * 9, z + Math.cos((i * Math.PI) / 4) * 9)) free++;
    return free >= 6;
  }

  private build(tx: number, tz: number): Tile {
    const x0 = tx * TILE, z0 = tz * TILE, cx = chunkOf(x0), cz = chunkOf(z0), home = this.pieces.get(keyOf(cx, cz))?.chunk, surf = home?.city?.a.surf;
    if (!home || !surf) return NONE;
    const t = tile(), { wall, hard, room, kerb, y } = t, h = home.heights, all = SURF * SURF, i0 = (x0 - cx * CHUNK) * 2, j0 = (z0 - cz * CHUNK) * 2, per = SIDE * 2, w = CELLS + 1;
    for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) {
      // the height as in `Ground`: two flat halves of every square of the ground
      const u = (i0 + i) / per, v = (j0 + j) / per, ci = Math.min(CELLS - 1, u | 0), cj = Math.min(CELLS - 1, v | 0), a = u - ci, b = v - cj, at = cj * w + ci, nw = h[at], ne = h[at + 1], sw = h[at + w], se = h[at + w + 1], s = (j0 + j) * SURF + i0 + i;
      y[k] = a + b <= 1 ? nw + (ne - nw) * a + (sw - nw) * b : se + (sw - se) * (1 - a) + (ne - se) * (1 - b);
      kerb[k] = (128 - surf[s]) / SURF_STEP; room[k] = (128 - surf[all + s]) / SURF_STEP;
      wall[k] = Math.min(FAR, (128 - surf[2 * all + s]) / SURF_STEP);
    }
    edge.fill(FAR); inside.fill(0);
    for (const { chunk: c, boxes } of this.pieces.values()) {
      const ox = c.cx * CHUNK - x0, oz = c.cz * CHUNK - z0;
      if (ox > TILE + FAR || oz > TILE + FAR || ox + CHUNK < -FAR || oz + CHUNK < -FAR) continue;
      const cell = (v: number) => clampCell(Math.floor(v / SIDE)), low = c.heights;
      for (let v = cell(-oz - FAR); v <= cell(TILE + FAR - oz); v++) for (let u = cell(-ox - FAR); u <= cell(TILE + FAR - ox); u++) {
        const at = v * w + u, nw = low[at], ne = low[at + 1], sw = low[at + w], se = low[at + w + 1];
        if (Math.max(Math.abs(ne - nw), Math.abs(sw - nw), Math.abs(se - sw), Math.abs(se - ne)) > STEEP) bank(u * SIDE + ox, v * SIDE + oz, wall);
      }
      stand(c.solids, boxes, ox, oz, y);
    }
    for (const { solids, boxes } of this.loose) stand(solids, boxes, -x0, -z0, y);
    for (let k = 0; k < N * N; k++) { wall[k] = Math.min(wall[k], inside[k] ? -Math.abs(edge[k]) : edge[k]); hard[k] = Math.min(wall[k], kerb[k]); }
    for (const [x, z, r] of TAKEN) if (x > x0 - 6 && z > z0 - 6 && x < x0 + TILE + 6 && z < z0 + TILE + 6) for (let j = 0, k = 0; j < N; j++) for (let i = 0; i < N; i++, k++) hard[k] = Math.min(hard[k], Math.hypot(x0 + i / 2 - x, z0 + j / 2 - z) - r);
    for (let k = 0; k < N * N; k++) room[k] = Math.min(hard[k], room[k]);
    return t;
  }
}

/** The box around each of them: x0, z0, x1, z1. */
function boxesOf(solids: readonly Solid[]): Float32Array {
  const boxes = new Float32Array(solids.length * 4);
  solids.forEach(({ ring }, i) => {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < ring.length; k += 2) { const x = ring[k], z = ring[k + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    boxes[i * 4] = x0; boxes[i * 4 + 1] = z0; boxes[i * 4 + 2] = x1; boxes[i * 4 + 3] = z1;
  });
  return boxes;
}
/** Notes what of all that is near the square is in the way there. */
function stand(solids: readonly Solid[], boxes: Float32Array, ox: number, oz: number, y: Float32Array) {
  for (let i = 0; i < solids.length; i++) {
    const a = boxes[i * 4] + ox, b = boxes[i * 4 + 1] + oz, d = boxes[i * 4 + 2] + ox, e = boxes[i * 4 + 3] + oz;
    if (a > TILE + FAR || b > TILE + FAR || d < -FAR || e < -FAR) continue;
    const { ring, base, top, thin } = solids[i];
    // a post or a trunk is round
    if (thin) { const r = (d - a) / 2; line((a + d) / 2, (b + e) / 2, (a + d) / 2, (b + e) / 2, r, base, top, y); continue; }
    for (let k = 0, n = ring.length, l = n - 2; k < n; l = k, k += 2) line(ring[l] + ox, ring[l + 1] + oz, ring[k] + ox, ring[k + 1] + oz, 0, base, top, y);
    fill(ring, ox, oz, b, e, base, top, y);
  }
}
const clampCell = (i: number) => Math.max(0, Math.min(CELLS - 1, i));
/** Keeps people out of a square of the ground that is too steep. */
function bank(x: number, z: number, wall: Float32Array) {
  for (let j = Math.max(0, Math.ceil((z - FAR) * 2)); j <= Math.min(N - 1, (z + SIDE + FAR) * 2); j++) for (let i = Math.max(0, Math.ceil((x - FAR) * 2)); i <= Math.min(N - 1, (x + SIDE + FAR) * 2); i++) {
    const dx = Math.max(x - i / 2, i / 2 - x - SIDE), dz = Math.max(z - j / 2, j / 2 - z - SIDE), k = j * N + i;
    wall[k] = Math.min(wall[k], dx > 0 || dz > 0 ? Math.hypot(Math.max(0, dx), Math.max(0, dz)) : Math.max(dx, dz));
  }
}
/** Notes how far every sample near a line is from it, as long as what it belongs to is in the way there. */
function line(ax: number, az: number, bx: number, bz: number, r: number, base: number, top: number, y: Float32Array) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz || 1, reach = FAR + r;
  const i0 = Math.max(0, Math.ceil((Math.min(ax, bx) - reach) * 2)), i1 = Math.min(N - 1, Math.floor((Math.max(ax, bx) + reach) * 2)), j0 = Math.max(0, Math.ceil((Math.min(az, bz) - reach) * 2)), j1 = Math.min(N - 1, Math.floor((Math.max(az, bz) + reach) * 2));
  for (let j = j0; j <= j1; j++) for (let i = i0, k = j * N + i0; i <= i1; i++, k++) {
    const px = i / 2 - ax, pz = j / 2 - az, u = Math.max(0, Math.min(1, (px * dx + pz * dz) / l)), qx = px - dx * u, qz = pz - dz * u, d = Math.sqrt(qx * qx + qz * qz) - r;
    if (d < edge[k] && top > y[k] + LOW && base < y[k] + HIGH) edge[k] = d;
  }
}
/** Marks the samples inside of an outline, row by row. */
function fill(ring: readonly number[], ox: number, oz: number, z0: number, z1: number, base: number, top: number, y: Float32Array) {
  for (let j = Math.max(0, Math.ceil(z0 * 2)); j <= Math.min(N - 1, Math.floor(z1 * 2)); j++) {
    const z = j / 2 - oz; let n = 0;
    for (let k = 0, m = ring.length, l = m - 2; k < m; l = k, k += 2) { const az = ring[l + 1], bz = ring[k + 1]; if (az > z !== bz > z) cuts[n++] = ring[l] + ((ring[k] - ring[l]) * (z - az)) / (bz - az) + ox; }
    // few enough to be put in order by hand
    for (let a = 1; a < n; a++) for (let b = a; b > 0 && cuts[b - 1] > cuts[b]; b--) { const c = cuts[b]; cuts[b] = cuts[b - 1]; cuts[b - 1] = c; }
    for (let a = 0; a + 1 < n; a += 2) for (let i = Math.max(0, Math.ceil(cuts[a] * 2)); i <= Math.min(N - 1, Math.floor(cuts[a + 1] * 2)); i++) { const k = j * N + i; if (top > y[k] + LOW && base < y[k] + HIGH) inside[k] = 1; }
  }
}
const cuts: number[] = [];
