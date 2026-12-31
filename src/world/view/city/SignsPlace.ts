import { type PerspectiveCamera, Vector3 } from 'three';
import { SIGN, WIDE } from '../../city/format';
import { CHUNK, type Chunk } from '../../core/chunk';

/** Metres between the wall and the middle of a sign, by kind, and how far a part of the same house may stand in front of the wall the sign was put on. */
const BACK = [0.12, 0.85, 0.7, 0.35], BULGE = 3.6;
/**
 * Many houses are measured as several bodies that overlap, and a sign can end up behind the wall of another one. This finds the outermost wall in
 * front of each sign, from the outlines of the bodies: metres to go outwards, in the order of the signs.
 */
export function outward({ solids, city }: Chunk): Float32Array {
  const s = city!.a.signs, out = new Float32Array(s.length / 9);
  for (const { ring, base, top, thin } of solids) {
    if (thin) continue;
    const n = ring.length; let area = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0, j = n - 2; i < n; j = i, i += 2) { area += ring[j] * ring[i + 1] - ring[i] * ring[j + 1]; x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
    for (let k = 0; k < s.length; k += 9) {
      const y = s[k + 1] / 100, near = BULGE + 1 + s[k + 4] / 200; if (y < base || y > top || s[k] / 100 < x0 - near || s[k] / 100 > x1 + near || s[k + 2] / 100 < z0 - near || s[k + 2] / 100 > z1 + near) continue;
      const t = s[k + 3] / 1e4, nx = Math.sin(t), nz = Math.cos(t), back = BACK[s[k + 6]] - 0.03;
      // a wall of lamps is wide enough to be pierced at its ends as well
      for (const side of s[k + 6] === SIGN.wall ? [-0.42, 0, 0.42] : [0]) {
        const off = (side * s[k + 4]) / 100, x = s[k] / 100 - nx * back + nz * off, z = s[k + 2] / 100 - nz * back - nx * off;
        for (let i = 0, j = n - 2; i < n; j = i, i += 2) {
          // both ends seen from the sign: sideways and ahead
          const ax = ring[j] - x, az = ring[j + 1] - z, bx = ring[i] - x, bz = ring[i + 1] - z, sa = ax * nz - az * nx, sb = bx * nz - bz * nx;
          if (sa < 0 === sb < 0 || (sb - sa) * area > 0) continue; // passes by, or goes into the body and not out of it
          const pa = ax * nx + az * nz, pb = bx * nx + bz * nz, d = pa + ((pb - pa) * sa) / (sa - sb);
          if (d > 0.05 && d < BULGE) out[k / 9] = Math.max(out[k / 9], d);
        }
      }
    }
  }
  return out;
}

/** For each house of a piece: its first corner, then west, north, east and south in the units of `pos`. */
const boxes = new WeakMap<Chunk, Int32Array>();
function boxesOf(c: Chunk): Int32Array {
  const known = boxes.get(c); if (known) return known;
  const { pos, b, kind } = c.city!.a, box = new Int32Array(kind.length * 5);
  for (let o = 0; o < box.length; o += 5) { box[o + 1] = box[o + 2] = 1e6; box[o + 3] = box[o + 4] = -1e6; }
  for (let v = b.length - 1; v >= 0; v--) {
    const o = b[v] * 5, x = pos[v * 3], z = pos[v * 3 + 2];
    box[o] = v; box[o + 1] = Math.min(box[o + 1], x); box[o + 2] = Math.min(box[o + 2], z); box[o + 3] = Math.max(box[o + 3], x); box[o + 4] = Math.max(box[o + 4], z);
  }
  boxes.set(c, box); return box;
}
/** Whether a piece holds the wall that runs through a place and looks the way n does. A house belongs to one piece alone, even where it reaches into the next. */
function holds(c: Chunk, x: number, z: number, nx: number, nz: number): boolean {
  const { pos, n, b } = c.city!.a, box = boxesOf(c), px = (x - (c.cx + 0.5) * CHUNK) * WIDE, pz = (z - (c.cz + 0.5) * CHUNK) * WIDE;
  for (let o = 0; o < box.length; o += 5) {
    if (px < box[o + 1] - 20 || pz < box[o + 2] - 20 || px > box[o + 3] + 20 || pz > box[o + 4] + 20) continue;
    let left = false, right = false;
    for (let v = box[o]; v < b.length && b[v] * 5 === o; v++) {
      if (n[v * 3] * nx + n[v * 3 + 2] * nz < 125) continue;
      const dx = pos[v * 3] - px, dz = pos[v * 3 + 2] - pz, side = dx * nz - dz * nx; if (Math.abs(dx * nx + dz * nz) > 12) continue;
      if (side <= 0) left = true; else right = true;
      if (left && right) return true;
    }
  }
  return false;
}

/** A sign as it is mounted, in metres and in the world. `far` is how far it stands off the wall it was measured for. */
export interface Hung { x: number; y: number; z: number; turn: number; nx: number; nz: number; w: number; h: number; type: number; slot: number; hue: number; far: number }
interface Piece { c: Chunk; hung: Hung[]; /** the piece its house belongs to, once that is known */ home: (string | null)[] }

/** All signs whose house is there as well: one of them may hang on a house of the next piece, and without it would float in the air. */
export class Hangings {
  private readonly pieces = new Map<string, Piece>();
  /** `slots` may give the signs of a piece other numbers, once and for all. */
  constructor(private readonly slots?: (l: Hung[]) => void) {}

  add(c: Chunk, key: string) {
    const s = c.city?.a.signs; if (!s) return;
    const out = outward(c), hung = Array.from(out, (far, i): Hung => {
      const o = i * 9, turn = s[o + 3] / 1e4, nx = Math.sin(turn), nz = Math.cos(turn);
      return { x: s[o] / 100 + c.cx * CHUNK + nx * far, y: s[o + 1] / 100, z: s[o + 2] / 100 + c.cz * CHUNK + nz * far, turn, nx, nz, w: s[o + 4] / 100, h: s[o + 5] / 100, type: s[o + 6], slot: s[o + 7], hue: s[o + 8], far };
    });
    this.slots?.(hung); this.pieces.set(key, { c, hung, home: hung.map(() => null) });
    const find = (p: Piece, c2: Chunk, k2: string) => p.hung.forEach((g, i) => { if (!p.home[i] && holds(c2, g.x - g.nx * (g.far + BACK[g.type]), g.z - g.nz * (g.far + BACK[g.type]), g.nx, g.nz)) p.home[i] = k2; });
    const own = this.pieces.get(key)!; find(own, c, key);
    for (const [k, p] of this.pieces) if (p !== own && Math.abs(p.c.cx - c.cx) < 2 && Math.abs(p.c.cz - c.cz) < 2) { find(own, p.c, k); find(p, c, key); }
  }
  remove(key: string): boolean { return this.pieces.delete(key); }
  *all(): Generator<Hung> { for (const p of this.pieces.values()) for (const [i, g] of p.hung.entries()) { const home = p.home[i]; if (home && this.pieces.has(home)) yield g; } }
  clear() { this.pieces.clear(); }
}

/** Left and right of the picture, seen from above: height does not count, because the wet street mirrors what hangs over the upper edge. */
export class Sideways {
  private readonly d = new Vector3();
  private wide = 0;
  private most = 0;
  private x = 0;
  private z = 0;
  /** `behind`: what is at the back of them is seen as well, in the mirror of a car */
  look(lens: PerspectiveCamera, behind = false) {
    const d = lens.getWorldDirection(this.d), flat = Math.hypot(d.x, d.z), up = Math.tan((lens.fov * Math.PI) / 360), room = flat - up * Math.abs(d.y);
    this.x = lens.position.x; this.z = lens.position.z; this.wide = !behind && room > 0.05 ? (up * lens.aspect) / room : Infinity; this.most = Math.hypot(1, this.wide) * flat;
  }
  /** `spare`: how far the thing reaches around its middle. */
  sees(x: number, z: number, spare: number): boolean {
    const px = x - this.x, pz = z - this.z, { d, wide } = this;
    return wide === Infinity || Math.abs(px * d.z - pz * d.x) - (px * d.x + pz * d.z) * wide < spare * this.most;
  }
}
