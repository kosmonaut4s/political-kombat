import { CELLS, CHUNK, type Chunk, type Hole, type Solid, type Thing } from '../core/chunk';
import { type Arrays, PROP, SURF, unpack, WIDE } from './format';
import { WAYS } from './ways';
import { AXIS } from '../rocket/plan';
import { APRON } from '../rocket/port';

/** A piece of the real city as it was stored. `format.ts` and `tools/world/build.mjs` say what is in the arrays. */
export interface City { /** height of the river or pond in this piece */ water: number | null; a: Arrays }

const post = (x: number, z: number, r: number, base: number, top: number): Solid => ({ ring: [x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r], base, top, thin: true });

/** Metres of air that a boat needs below a bridge, see BOAT in view/city/RidesPlan.ts. */
const PASS = 2.36;
/**
 * The side of a bridge is stored with its lower edge, all other walls go down into the water. Right on the border between water and deck rounding has decided,
 * so pieces of a bridge stood in the river like walls. A short one between two that end above the water is lifted like these, and so is whatever crosses the middle of the water.
 */
function lift(k: Arrays[string], water: number, x: number, z: number): void {
  const over = (i: number) => k[i + 6] / 100 > water + 0.4, joined = (i: number) => i + 8 < k.length && k[i + 2] === k[i + 8] && k[i + 3] === k[i + 9], raise = (i: number) => { k[i + 6] = Math.min(k[i + 4], k[i + 5]) - 120; };
  for (let i = 0; i < k.length; i += 8) {
    if (!over(i) || !joined(i) || over(i + 8)) continue;
    let far = 0, e = i + 8; while (!over(e) && k[e + 7] && joined(e) && far < 1600) { far += Math.hypot(k[e + 2] - k[e], k[e + 3] - k[e + 1]); e += 8; }
    if (over(e) && far < 1600) for (let p = i + 8; p < e; p += 8) raise(p);
  }
  const { tram: _, ...rivers } = WAYS, middle: [number, number][] = []; for (const w of Object.values(rivers)) for (let i = 0; i < w.length; i += 2) if (w[i] > x - 9 && w[i] < x + CHUNK + 9 && w[i + 1] > z - 9 && w[i + 1] < z + CHUNK + 9) middle.push([w[i], w[i + 1]]);
  // the points of a way are twelve metres apart, a boat keeps to one side of it
  for (let i = 0; i < k.length; i += 8) if (k[i + 7] && !over(i) && middle.some(([a, b]) => Math.hypot((k[i] + k[i + 2]) / 200 + x - a, (k[i + 1] + k[i + 3]) / 200 + z - b) < 9.5)) raise(i);
  // and where the middle of the water goes through, every bridge leaves the boats enough air
  for (let i = 0; i < k.length; i += 8) if (k[i + 7] && over(i) && k[i + 6] < (water + PASS) * 100 && middle.some(([a, b]) => Math.hypot((k[i] + k[i + 2]) / 200 + x - a, (k[i + 1] + k[i + 3]) / 200 + z - b) < 12)) k[i + 6] = Math.max(k[i + 6], Math.min(Math.min(k[i + 4], k[i + 5]) - 40, Math.round((water + PASS) * 100)));
}

/** The survey also has the lamps of a foot-bridge over the Spree that this city does not have: whatever would stand in the water, a metre and more from the bank, is left out. */
function lamps({ lamps: l, surf }: Arrays): Arrays[string] {
  const wet = (i: number) => surf[(2 * SURF + Math.round(l[i + 2] / 50)) * SURF + Math.round(l[i] / 50)] >= 136;
  return l.filter((_, i) => !wet(i - (i % 6)));
}

/** No tree stands where the space port has its apron. */
const felled = (t: Arrays[string], x0: number, z0: number): Arrays[string] => t.filter((_, k) => { const i = k - (k % 6), x = x0 + t[i] / 100 - AXIS.x, z = z0 + t[i + 2] / 100 - AXIS.z, far = APRON.steps * APRON.tread + 1; return x < APRON.x0 - far || x > APRON.x1 + far || z < APRON.z0 - far || z > APRON.z1 + far; });

/** Makes something to walk on out of a stored piece. Knows nothing of pictures, so that a server can do it as well. `things` is told how high the ground is, for what stands on it. */
export function readCity(data: ArrayBuffer | ReturnType<typeof unpack>, things: (cx: number, cz: number, high: (x: number, z: number) => number) => { solids: Solid[]; things: Thing[]; low?: number[]; holes?: Hole[] }): Chunk {
  const { info, arrays: a } = 'info' in data ? data : unpack(data), { cx, cz, water } = info as { cx: number; cz: number; water: number | null }, solids: Solid[] = [], point = (v: number) => Math.max(0, Math.min(CELLS, Math.round((v * CELLS) / CHUNK)));
  // shortcut: the nearest point of the grid, right for what stands on level stone; on a slope it needs the height between the points as `Ground` works it out
  const extra = things(cx, cz, (x, z) => a.heights[point(z - cz * CHUNK) * (CELLS + 1) + point(x - cx * CHUNK)] / 100), low = extra.low ?? [];
  if (water !== null) { a.lamps = lamps(a); lift(a.skirts, water, cx * CHUNK, cz * CHUNK); }
  a.trees = felled(a.trees, cx * CHUNK, cz * CHUNK);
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
  return { cx, cz, heights: Float32Array.from(a.heights, (v) => v / 100), solids: solids.concat(extra.solids), things: extra.things, low, ...(extra.holes?.length && { holes: extra.holes }), city: { water, a } };
}
