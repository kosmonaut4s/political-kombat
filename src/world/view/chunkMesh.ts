import { BufferAttribute, BufferGeometry, Color, ShapeUtils, Vector2 } from 'three';
import { CELLS, CHUNK, type Chunk } from '../core/chunk';

const HOUSE = ['#b9aa94', '#a8afb5', '#c4b7a6', '#9d8f84', '#b3a5a0'].map((c) => new Color(c)), KIND = [HOUSE[0], new Color('#d8cdb8'), new Color('#8f9aa6'), new Color('#d9a62e')];

/** The ground of a chunk. Every square is divided from its north-east to its south-west corner, as in Ground.height. */
export function groundMesh({ heights }: Chunk): BufferGeometry {
  const n = CELLS + 1, side = CHUNK / CELLS, at = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), index = new Uint16Array(CELLS * CELLS * 6);
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { at.set([i * side, heights[k], j * side], k * 3); uv.set([i * side, j * side], k * 2); }
  for (let j = 0, k = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++, k += 6) { const nw = j * n + i, sw = nw + n; index.set([nw, sw, nw + 1, nw + 1, sw, sw + 1], k); }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(at, 3)); g.setAttribute('uv', new BufferAttribute(uv, 2)); g.setIndex(new BufferAttribute(index, 1));
  g.computeVertexNormals();
  return g;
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
