import { CELLS, CHUNK, type Chunk, type Solid, type Thing } from '../core/chunk';
import { type Arrays, PROP, unpack, WIDE } from './format';

/** A piece of the real city as it was stored. `format.ts` and `tools/world/build.mjs` say what is in the arrays. */
export interface City { /** height of the river or pond in this piece */ water: number | null; a: Arrays }

const post = (x: number, z: number, r: number, base: number, top: number): Solid => ({ ring: [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r], base, top, thin: true });

/** Makes something to walk on out of a stored piece. Knows nothing of pictures, so that a server can do it as well. `things` is told how high the ground is, for what stands on it. */
export function readCity(data: ArrayBuffer, things: (cx: number, cz: number, high: (x: number, z: number) => number) => { solids: Solid[]; things: Thing[]; low?: number[] }): Chunk {
  const { info, arrays: a } = unpack(data), { cx, cz, water } = info as { cx: number; cz: number; water: number | null }, solids: Solid[] = [], point = (v: number) => Math.max(0, Math.min(CELLS, Math.round((v * CELLS) / CHUNK)));
  // shortcut: the nearest point of the grid, right for what stands on level stone; on a slope it needs the height between the points as `Ground` works it out
  const extra = things(cx, cz, (x, z) => a.heights[point(z - cz * CHUNK) * (CELLS + 1) + point(x - cx * CHUNK)] / 100), low = extra.low ?? [];
  let from = 0;
  a.ringEnd.forEach((end, i) => {
    solids.push({ ring: Array.from(a.ring.subarray(from, end), (v) => v / WIDE + CHUNK / 2), base: a.solidBase[i] / 100, top: a.solidTop[i] / 100, kind: a.solidKind[i], thin: a.solidKind[i] === 1 }); from = end;
  });
  for (let i = 0; i < a.trees.length; i += 6) { const y = a.trees[i + 1] / 100; solids.push(post(a.trees[i] / 100, a.trees[i + 2] / 100, 0.1 + a.trees[i + 3] / 1000, y - 1, y + 4)); }
  for (let i = 0; i < a.lamps.length; i += 6) { const y = a.lamps[i + 1] / 100; solids.push(post(a.lamps[i] / 100, a.lamps[i + 2] / 100, 0.1, y - 1, y + 5)); }
  for (let i = 0; i < a.props.length; i += 5) {
    const kind = a.props[i + 4], y = a.props[i + 1] / 100;
    if (kind === PROP.bollard || kind === PROP.bench) low.push(a.props[i] / 100, a.props[i + 2] / 100);
    else solids.push({ ...post(a.props[i] / 100, a.props[i + 2] / 100, kind === PROP.column ? 0.6 : 0.1, y - 1, y + 3.4), thin: kind !== PROP.column });
  }
  return { cx, cz, heights: Float32Array.from(a.heights, (v) => v / 100), solids: solids.concat(extra.solids), things: extra.things, low, city: { water, a } };
}
