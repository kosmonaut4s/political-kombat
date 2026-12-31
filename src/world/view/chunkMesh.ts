import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three';
import { CELLS, CHUNK, type Chunk, type Hole } from '../core/chunk';

const HOUSE = ['#b9aa94', '#a8afb5', '#c4b7a6', '#9d8f84', '#b3a5a0'].map((c) => new Color(c)), KIND = [HOUSE[0], new Color('#d8cdb8'), new Color('#8f9aa6'), new Color('#d9a62e')];

/** The ground of a chunk. Every square is divided from its north-east to its south-west corner, as in Ground.height. */
export function groundMesh({ cx, cz, heights, holes = [] }: Chunk): BufferGeometry {
  const n = CELLS + 1, side = CHUNK / CELLS, at = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), index = new Uint16Array(CELLS * CELLS * 6);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { at.set([i * side, heights[k], j * side], k * 3); uv.set([i * side, j * side], k * 2); }
  for (let j = 0, k = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++, k += 6) { const nw = j * n + i, sw = nw + n; index.set([nw, sw, nw + 1, nw + 1, sw, sw + 1], k); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(new BufferAttribute(index, 1));
  g.computeVertexNormals(); for (const h of holes) cut(g, h, cx * CHUNK, cz * CHUNK);
  return g;
}
/** Takes a hole out of the ground: of every triangle it touches the part outside of each of its four edges is kept. */
function cut(g: BufferGeometry, { x, z, s, c, long, half }: Hole, x0: number, z0: number): void {
  const names = ['position', 'normal', 'uv'] as const, from = names.map((n) => Array.from(g.attributes[n].array)), index: number[] = [], old = g.index!.array;
  /** a corner: its place in the hole, along and across, and all of its numbers */
  type Corner = { l: number; a: number; v: number[][] };
  const corner = (i: number): Corner => { const dx = from[0][i * 3] + x0 - x, dz = from[0][i * 3 + 2] + z0 - z; return { l: dx * s + dz * c, a: dx * c - dz * s, v: names.map((n, k) => { const w = g.attributes[n].itemSize; return from[k].slice(i * w, i * w + w); }) }; };
  const edges: ((p: Corner) => number)[] = [(p) => p.l, (p) => long - p.l, (p) => p.a + half, (p) => half - p.a];
  /** the part of a flat piece where `side` is positive, or negative */
  const part = (poly: Corner[], side: (p: Corner) => number, sign: number): Corner[] => poly.flatMap((p, i) => {
    const q = poly[(i + 1) % poly.length], d = side(p) * sign, e = side(q) * sign, out = d >= 0 ? [p] : []; if (d >= 0 === e >= 0) return out;
    const k = d / (d - e), mix = (u: number, w: number) => u + (w - u) * k; return [...out, { l: mix(p.l, q.l), a: mix(p.a, q.a), v: p.v.map((u, n) => u.map((m, j) => mix(m, q.v[n][j]))) }];
  });
  for (let i = 0; i < old.length; i += 3) {
    let left = [old[i], old[i + 1], old[i + 2]].map(corner); if (edges.some((e) => left.every((p) => e(p) <= 0))) { index.push(old[i], old[i + 1], old[i + 2]); continue; }
    for (const e of edges) {
      const keep = part(left, e, -1), first = from[0].length / 3; left = part(left, e, 1); if (keep.length < 3) continue;
      for (const p of keep) p.v.forEach((v, n) => from[n].push(...v)); for (let k = 2; k < keep.length; k++) index.push(first, first + k - 1, first + k);
    }
  }
  names.forEach((n, k) => g.setAttribute(n, new BufferAttribute(new Float32Array(from[k]), g.attributes[n].itemSize))); g.setIndex(index);
}

/** Everything that stands in a chunk, in one piece. */
export function solidMesh({ solids }: Chunk): BufferGeometry | null {
  if (!solids.length) return null;
  const at: number[] = [], normal: number[] = [], uv: number[] = [], color: number[] = [];
  solids.forEach((s, id) => {
    const c = s.kind ? KIND[s.kind] : HOUSE[id % HOUSE.length], corners = Array.from({ length: s.ring.length / 2 }, (_, i) => new Vector2(s.ring[i * 2], s.ring[i * 2 + 1]));
    if (ShapeUtils.isClockWise(corners)) corners.reverse();
    const put = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number) => { at.push(x, y, z); normal.push(nx, ny, nz); uv.push(u, v); color.push(c.r, c.g, c.b); };
    let along = 0;
    corners.forEach((a, i) => {
      const b = corners[(i + 1) % corners.length], l = a.distanceTo(b), nx = (b.y - a.y) / l, nz = (a.x - b.x) / l;
      for (const [p, y] of [[a, s.base], [a, s.top], [b, s.base], [b, s.base], [a, s.top], [b, s.top]] as const) put(p.x, y, p.y, nx, 0, nz, along + (p === b ? l : 0), y);
      along += l;
    });
    for (const t of ShapeUtils.triangulateShape(corners, [])) {
      const [a, b, d] = t.map((i) => corners[i]), up = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x) < 0 ? [a, b, d] : [a, d, b];
      for (const p of up) put(p.x, s.top, p.y, 0, 1, 0, p.x, p.y);
      for (const p of [...up].reverse()) put(p.x, s.base, p.y, 0, -1, 0, p.x, p.y);
    }
  });
  const g = new BufferGeometry();
  for (const [name, list, size] of [['position', at, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]] as const) g.setAttribute(name, new BufferAttribute(new Float32Array(list), size));
  return g;
}
