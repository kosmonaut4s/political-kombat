import { BufferGeometry, CircleGeometry, Float32BufferAttribute, PlaneGeometry } from 'three';

function build(pos: number[], uv: number[] | null, index: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new Float32BufferAttribute(uv ?? new Array((pos.length / 3) * 2).fill(0), 2)); g.setIndex(index); g.computeVertexNormals();
  return g;
}

/** Wide band that climbs in two and a half turns: radius .36 to .82, height -.88 to .92. */
export function helix(): BufferGeometry {
  const n = 96, p: number[] = [], u: number[] = [], ix: number[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, a = f * Math.PI * 4.9, r = 0.36 + f * 0.46;
    for (const side of [-1, 1]) { p.push(Math.cos(a) * (r + side * 0.2), f * 1.8 - 0.88 + side * 0.04, Math.sin(a) * (r + side * 0.2)); u.push(f, side * 0.5 + 0.5); }
    if (i < n) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); }
  }
  return build(p, u, ix);
}

/** Round pane that bulges towards the viewer. */
export function pane(): BufferGeometry {
  const g = new CircleGeometry(1, 48), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.25 * (1 - p.getX(i) ** 2 - p.getY(i) ** 2));
  g.computeVertexNormals(); return g;
}

/** Sheet of paper that is a little bent. */
export function leaflet(): BufferGeometry {
  const g = new PlaneGeometry(0.75, 1, 6, 8), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.083 * Math.sin(p.getY(i) * 5) + 0.12 * p.getX(i) ** 2);
  g.computeVertexNormals(); return g;
}

/** Feather, one metre long, with a raised quill. Every facet has corners of its own so that it keeps its edges. */
export function feather(): BufferGeometry {
  const v = [[0, 0, 0], [0.35, 0.85, 0.03], [1, 0.12, 0], [0.57, -0.54, 0], [0.37, 0.1, 0.13]], p: number[] = [], ix: number[] = [];
  for (const f of [[0, 1, 4], [1, 2, 4], [2, 3, 4], [3, 0, 4]]) for (const i of f) { ix.push(p.length / 3); p.push(...v[i]); }
  return build(p, null, ix);
}
