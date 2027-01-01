import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry, InterleavedBuffer, InterleavedBufferAttribute } from 'three';
import { assetUrl } from '@/services/assetUrl';
import { growOf } from './RoboTaxiMoves';

/** What a corner of the taxi is made of, as tools/taxi/build.mjs writes it down. */
export const KIND = { paint: 0, carbon: 1, glass: 2, black: 3, hide: 4, accent: 5, metal: 6, rim: 7, rimDark: 8, tyre: 9, tread: 10, works: 11, mat: 12, dash: 13, mirror: 14, lamp: 15, brake: 16, signal: 17, caliper: 18, disc: 19, line: 20, ribs: 21, pod: 22 } as const;
type Box = readonly [low: readonly number[], high: readonly number[]];
interface Info { plates: string[]; boxes: Box[]; axles: { x: number; y: number; front: number; back: number }; sign: { y: number; z: number }; levels: { name: string; corners: number; index: number; solid: number }[] }
/** Eleven numbers for each corner: where it is in tenths of a millimetre, its plate, its kind, where it looks, where its pattern or its line goes on, how much sky it sees or which side of a line it is, and how far along. */
export const EACH = 11;
export interface Pack { info: Info; levels: { rows: Int16Array; index: Uint32Array; solid: number }[] }

/** In the file every number only says how much more it is than the one before. */
export function unpackTaxi(data: ArrayBuffer): Pack {
  const long = new DataView(data).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, long))) as Info; let o = 4 + long;
  return { info, levels: info.levels.map(({ corners, index: many, solid }) => {
    const rows = new Int16Array(corners * EACH), index = new Uint32Array(many);
    for (let c = 0; c < EACH; c++) { const a = new Int16Array(data, o, corners); o += corners * 2; for (let i = 0, v = 0; i < corners; i++) rows[i * EACH + c] = v += a[i]; }
    const back = new Uint16Array(data, o, many); o += many * 2; for (let i = 0, top = 0; i < many; i++) { index[i] = top - back[i]; if (!back[i]) top++; }
    return { rows, index, solid };
  }) };
}
export async function readTaxi(name: string): Promise<Pack> {
  const r = await fetch(assetUrl(`assets/taxi/${name}.bin`)); if (!r.ok || !r.body) throw new Error(`${name}: ${r.status}`);
  return unpackTaxi(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}

/** The four wheels are one in the file; `car` is all of it, for what moves with the car but belongs to no plate. */
export const WHEELS = ['wheelFL', 'wheelFR', 'wheelBL', 'wheelBR'] as const;
export const partsOf = ({ plates }: Info): string[] => [...plates.filter((p) => p !== 'wheel'), ...WHEELS, 'car'];

/** The body, its glass and its outline as one set of corners. Every corner says which part it belongs to and how late it comes out of its neighbour. */
export function shapeTaxi({ info }: Pack, { rows, index, solid }: Pack['levels'][number], cabs: number) {
  const parts = partsOf(info), wheel = info.plates.indexOf('wheel'), n = rows.length / EACH, grows = info.plates.map((p) => growOf(p)); let rolls = 0; for (let i = 0; i < n; i++) if (rows[i * EACH + 3] === wheel) rolls++;
  const all = n + rolls * 3, at = new Int16Array(all * 4), what = new Uint8Array(all * 4), lie = new Int16Array(all * 4), moved = new Map<number, number>(); let o = 0;
  /** `side` −1 turns a wheel around: its outer side looks to the left in the file */
  const put = (i: number, part: number, side: number) => {
    const r = i * EACH, [x, y, z, plate, kind, nx, ny, u, v, sky, far] = rows.subarray(r, r + EACH), line = kind === KIND.line, [low, high] = info.boxes[plate], g = grows[plate];
    at.set([x * side, y, z * side, far], o * 4); let late = 0, whole = 0; for (const [c, p] of [x, y, z].entries()) { const size = high[c] - low[c]; if (!g[c] || size < 1e-4) continue; whole += Math.abs(g[c]); late += Math.abs(g[c]) * (g[c] > 0 ? p / 1e4 - low[c] : high[c] - p / 1e4) / size; }
    what.set([part, kind, sky, Math.round(Math.max(0, Math.min(1, whole ? late / whole : 0)) * 255)], o * 4);
    // a direction is kept as two numbers, its lower half folded over the upper one: half a turn around the height swaps the two halves
    const turn = (a: number, b: number): [number, number] => (side > 0 ? [a, b] : [(2047 - Math.abs(b)) * (a > 0 ? -1 : 1), (2047 - Math.abs(a)) * (b < 0 ? -1 : 1)]);
    lie.set([...turn(nx, ny), ...(line ? turn(u, v) : [u, v])], o * 4); return o++;
  };
  for (let i = 0; i < n; i++) { const plate = rows[i * EACH + 3]; if (plate === wheel) moved.set(i, put(i, parts.indexOf('wheelFL'), 1)); else put(i, parts.indexOf(info.plates[plate]), 1); }
  const more: number[] = []; for (const [k, name] of WHEELS.entries()) if (k) { const to = new Map<number, number>(); for (const i of moved.keys()) to.set(i, put(i, parts.indexOf(name), k % 2 ? -1 : 1)); for (let t = 0; t < solid; t++) { const j = to.get(index[t]); if (j !== undefined) more.push(j); } }
  const faces = new Uint32Array(index.length + more.length); faces.set(index.subarray(0, solid)); faces.set(more, solid); faces.set(index.subarray(solid), solid + more.length); const end = solid + more.length;
  // where a corner is and how far along a line: read from the same numbers
  const spots = new InterleavedBuffer(at, 4), attributes = { position: new InterleavedBufferAttribute(spots, 3, 0), aLong: new InterleavedBufferAttribute(spots, 1, 3), aWhat: new BufferAttribute(what, 4), aLie: new BufferAttribute(lie, 4) }, order = new BufferAttribute(faces, 1), cab = new InstancedBufferAttribute(new Float32Array(cabs), 1); cab.setUsage(DynamicDrawUsage);
  const part = (from: number, count: number) => { const g = new InstancedBufferGeometry(); g.setIndex(order); for (const [name, a] of Object.entries(attributes)) g.setAttribute(name, a); g.setAttribute('aCab', cab); g.setDrawRange(from, count); g.instanceCount = 0; return g; };
  return { solid: part(0, end), glass: part(end, faces.length - end), ghost: part(0, end), cab };
}
