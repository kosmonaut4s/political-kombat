import { SURF, SURF_LAYERS, SURF_STEP } from '../city/format';
import { CELLS, CHUNK, type Chunk, chunkOf, inHole, keyOf, type Solid, type Thing } from './chunk';

const SIDE = CHUNK / CELLS;
/** Distance to the outline of a solid, negative inside, and the way out of it. */
interface Edge { d: number; nx: number; nz: number }
const edge: Edge = { d: 0, nx: 0, nz: 0 };

function toRing(ring: readonly number[], x: number, z: number): Edge {
  let best = Infinity, bx = 0, bz = 0, inside = false, ex = 0, ez = 0;
  for (let i = 0, n = ring.length, j = n - 2; i < n; j = i, i += 2) {
    const ax = ring[j], az = ring[j + 1], dx = ring[i] - ax, dz = ring[i + 1] - az;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))), px = ax + dx * u, pz = az + dz * u, d = (x - px) ** 2 + (z - pz) ** 2;
    if (d < best) { best = d; bx = px; bz = pz; ex = dz; ez = -dx; }
    if (az > z !== az + dz > z && x < ax + (dx * (z - az)) / dz) inside = !inside;
  }
  edge.d = Math.sqrt(best);
  if (edge.d > 1e-6) { const s = (inside ? -1 : 1) / edge.d; edge.nx = (x - bx) * s; edge.nz = (z - bz) * s; } else {
    // exactly on the outline: at a right angle to it, to the side that is outside
    const l = Math.hypot(ex, ez) || 1, turn = area(ring) > 0 ? 1 : -1;
    edge.nx = (ex / l) * turn; edge.nz = (ez / l) * turn;
  }
  if (inside) edge.d = -edge.d;
  return edge;
}
/** Twice the area; positive when the corners go round from x towards z. */
const area = (r: readonly number[]): number => { let a = 0; for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return a; };

/** Squares of a chunk, each with a list of the solids that touch it: a street of real houses has many hundreds. */
const NET = 25, MESH = CHUNK / NET, net = (v: number) => Math.max(0, Math.min(NET - 1, Math.floor(v / MESH)));
interface Piece { chunk: Chunk; boxes: Float32Array; net: (number[] | undefined)[]; /** the last search that has met each solid */ met: Uint32Array }

/** All of the world that is loaded, as something to stand on and to run into. Knows nothing of pictures, so that a server can use it as well. */
export class Ground {
  private readonly pieces = new Map<string, Piece>();
  private search = 0;
  /** What drives through the world, with its corners in the world and not in a piece; set anew for every picture. */
  moving: readonly Solid[] = [];
  /** What lies below all of this, while the player is down there: then everybody who asks about the ground means that one. `top` still knows the city. */
  deep: Ground | null = null;

  add(chunk: Chunk): void {
    const boxes = new Float32Array(chunk.solids.length * 4), squares: Piece['net'] = new Array<number[] | undefined>(NET * NET);
    chunk.solids.forEach(({ ring }, i) => {
      const xs = ring.filter((_, k) => k % 2 === 0), zs = ring.filter((_, k) => k % 2 === 1);
      const [x0, z0, x1, z1] = [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)];
      boxes.set([x0, z0, x1, z1], i * 4);
      for (let b = net(z0); b <= net(z1); b++) for (let a = net(x0); a <= net(x1); a++) (squares[b * NET + a] ??= []).push(i);
    });
    this.pieces.set(keyOf(chunk.cx, chunk.cz), { chunk, boxes, net: squares, met: new Uint32Array(chunk.solids.length) });
  }
  remove(key: string): void { this.pieces.delete(key); }
  has(key: string): boolean { return this.pieces.has(key); }

  /** Height of the ground; null where nothing is loaded or the world ends. The two halves of a square are flat, exactly as they are drawn. */
  height(x: number, z: number): number | null { return this.deep ? this.deep.height(x, z) : this.top(x, z); }
  /** The same in the city, wherever the player is. */
  top(x: number, z: number): number | null {
    const cx = chunkOf(x), cz = chunkOf(z), c = this.pieces.get(keyOf(cx, cz))?.chunk;
    if (!c) return null;
    if (c.holes) for (const o of c.holes) if (inHole(o, x, z)) return o.y;
    const u = (x - cx * CHUNK) / SIDE, v = (z - cz * CHUNK) / SIDE, i = Math.min(CELLS - 1, Math.floor(u)), j = Math.min(CELLS - 1, Math.floor(v)), a = u - i, b = v - j, n = CELLS + 1, at = j * n + i, h = c.heights;
    const nw = h[at], ne = h[at + 1], sw = h[at + n], se = h[at + n + 1];
    return a + b <= 1 ? nw + (ne - nw) * a + (sw - nw) * b : se + (sw - se) * (1 - a) + (ne - se) * (1 - b);
  }

  /** Metres from the kerb, positive on the road; null where the ground has no picture that says so, and below the city. */
  kerb(x: number, z: number): number | null { return this.metres(x, z, 'road'); }
  /** The same for the edge of the green and of the water, and metres from the middle of the road on both sides of it. */
  metres(x: number, z: number, layer: (typeof SURF_LAYERS)[number]): number | null {
    const cx = chunkOf(x), cz = chunkOf(z), s = this.deep ? null : this.pieces.get(keyOf(cx, cz))?.chunk.city?.a.surf; if (!s) return null;
    const u = (x - cx * CHUNK) * 2, v = (z - cz * CHUNK) * 2, i = Math.min(SURF - 2, Math.floor(u)), j = Math.min(SURF - 2, Math.floor(v)), a = u - i, b = v - j, k = (SURF_LAYERS.indexOf(layer) * SURF + j) * SURF + i;
    return ((s[k] * (1 - a) + s[k + 1] * a) * (1 - b) + (s[k + SURF] * (1 - a) + s[k + SURF + 1] * a) * b - (layer === 'lane' ? 0 : 128)) / SURF_STEP;
  }

  /** Calls `fn` for every solid whose outline is closer than `r`. The edge is only valid during the call. */
  near(x: number, z: number, r: number, fn: (s: Solid, e: Readonly<Edge>) => void): void {
    if (this.deep) { this.deep.near(x, z, r, fn); return; }
    const search = ++this.search;
    for (let cx = chunkOf(x - r); cx <= chunkOf(x + r); cx++) for (let cz = chunkOf(z - r); cz <= chunkOf(z + r); cz++) {
      const p = this.pieces.get(keyOf(cx, cz));
      if (!p) continue;
      const lx = x - cx * CHUNK, lz = z - cz * CHUNK, { boxes: b, met, chunk: { solids } } = p;
      for (let v = net(lz - r); v <= net(lz + r); v++) for (let u = net(lx - r); u <= net(lx + r); u++) for (const i of p.net[v * NET + u] ?? []) {
        const k = i * 4;
        if (met[i] === search) continue;
        met[i] = search;
        if (lx < b[k] - r || lz < b[k + 1] - r || lx > b[k + 2] + r || lz > b[k + 3] + r) continue;
        const e = toRing(solids[i].ring, lx, lz);
        if (e.d < r) fn(solids[i], e);
      }
    }
    for (const s of this.moving) { const e = toRing(s.ring, x, z); if (e.d < r) fn(s, e); }
  }

  /** The corner in the world of the piece a solid belongs to, among those within `r`. */
  home(s: Solid, x: number, z: number, r: number): { x: number; z: number } | null {
    if (this.deep) return this.deep.home(s, x, z, r);
    for (let cx = chunkOf(x - r); cx <= chunkOf(x + r); cx++) for (let cz = chunkOf(z - r); cz <= chunkOf(z + r); cz++) if (this.pieces.get(keyOf(cx, cz))?.chunk.solids.includes(s)) return { x: cx * CHUNK, z: cz * CHUNK };
    return null;
  }

  /** Benches and bollards closer than `r`, as x and z in the world. */
  low(x: number, z: number, r: number): [x: number, z: number][] {
    if (this.deep) return this.deep.low(x, z, r);
    const out: [number, number][] = [];
    for (let cx = chunkOf(x - r); cx <= chunkOf(x + r); cx++) for (let cz = chunkOf(z - r); cz <= chunkOf(z + r); cz++) {
      const low = this.pieces.get(keyOf(cx, cz))?.chunk.low ?? [];
      for (let i = 0; i < low.length; i += 2) { const u = low[i] + cx * CHUNK, v = low[i + 1] + cz * CHUNK; if (Math.hypot(u - x, v - z) < r) out.push([u, v]); }
    }
    return out;
  }

  /** Does a ball at this place touch the crown of a tree? Nobody runs into one, so `clear` does not know them. */
  leafy(x: number, y: number, z: number, r: number): boolean {
    const far = r + 9; for (let cx = chunkOf(x - far); cx <= chunkOf(x + far); cx++) for (let cz = chunkOf(z - far); cz <= chunkOf(z + far); cz++) {
      const t = this.pieces.get(keyOf(cx, cz))?.chunk.city?.a.trees; if (!t) continue; const lx = x - cx * CHUNK, lz = z - cz * CHUNK;
      // as wide as those that view/city/PropsNear.ts makes of trees of which nobody has measured it
      for (let i = 0; i < t.length; i += 6) { const high = t[i + 3] / 10, wide = Math.max(t[i + 4] / 10, high * 0.44) / 2; if (Math.hypot(t[i] / 100 - lx, t[i + 2] / 100 - lz) < wide + r && y - r < t[i + 1] / 100 + high) return true; }
    }
    return false;
  }

  /** Is there room for a ball at this place? */
  clear(x: number, y: number, z: number, r: number): boolean {
    const h = this.height(x, z);
    if (h === null || y < h + r) return false;
    let free = true;
    this.near(x, z, r, (s) => { if (!s.thin && y > s.base - r && y < s.top + r) free = false; });
    return free;
  }

  /** How far a ball gets from one place in a direction (of length 1) before it meets something, up to `most` metres. */
  sweep(x: number, y: number, z: number, dx: number, dy: number, dz: number, most: number, r: number): number {
    const free = (t: number) => this.clear(x + dx * t, y + dy * t, z + dz * t, r), pace = Math.min(0.1, r);
    let t = 0;
    while (t < most) {
      const next = Math.min(most, t + pace);
      if (!free(next)) { let a = t, b = next; for (let i = 0; i < 5; i++) { const m = (a + b) / 2; if (free(m)) a = m; else b = m; } return a; }
      t = next;
    }
    return most;
  }

  /** What is within reach of somebody who stands here and looks in the direction `heading`; the nearest one counts. */
  thing(x: number, y: number, z: number, heading: number, reach: number): Thing | null {
    if (this.deep) return this.deep.thing(x, y, z, heading, reach);
    let best: Thing | null = null, least = reach;
    for (let cx = chunkOf(x - reach); cx <= chunkOf(x + reach); cx++) for (let cz = chunkOf(z - reach); cz <= chunkOf(z + reach); cz++) {
      for (const t of this.pieces.get(keyOf(cx, cz))?.chunk.things ?? []) {
        const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz);
        if (d < least && Math.abs(t.y - y) < 2 && dx * Math.sin(heading) + dz * Math.cos(heading) > d * 0.3) { best = t; least = d; }
      }
    }
    return best;
  }
}
