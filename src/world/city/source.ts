import { assetUrl } from '@/services/assetUrl';
import type { Chunk } from '../core/chunk';
import { keyOf } from '../core/chunk';
import type { Source } from '../stream/Chunks';
import { readCity } from './City';
import { type Arrays, unpack } from './format';
import { placesIn } from './places';

interface Manifest { chunks: Record<string, string>; far: string; map: string }
/** The city from above, for both maps. A shape is an outline and the holes in it, a part of the plan is a run of shapes: `shapes[i]` says where the rings of a shape end, `rings[k]` where the points of a ring end, `pts` are x and z in tenths of a metre. */
export interface Plan {
  area: { x0: number; z0: number; x1: number; z1: number };
  parts: Record<'green' | 'water' | 'walk' | 'road' | 'house', [from: number, to: number]>;
  /** by name, each as several lines of x and z in turn, in metres */
  streets: Record<string, number[][]>;
  /** one letter for each of these lines, one after the other: B is driven both ways, R only along the line, G only against it, F belongs to those who walk */
  rules: string;
  /** `high` (metres) and `kinds` (KIND) are those of the houses, counted from the first of them */
  a: Arrays;
}

async function read(file: string): Promise<ArrayBuffer> {
  const r = await fetch(assetUrl(`assets/world/${file}`));
  if (!r.ok || !r.body) throw new Error(`${file}: ${r.status}`);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
type Unpacked = ReturnType<typeof unpack>;
/** undefined: not asked for yet; null: this browser has none, or it does not start */
let helper: Worker | null | undefined, asked = 0;
const waits = new Map<number, (u: Unpacked | null) => void>();
/** Reads a piece beside the picture: it takes some 20 ms, and whoever drove through the city saw a halt at each of them. Without a helper it is done here. */
function open(data: ArrayBuffer): Promise<Unpacked> {
  if (helper === undefined) {
    const none = () => { helper = null; for (const does of waits.values()) does(null); waits.clear(); };
    try { helper = new Worker(new URL('./unpack.worker.ts', import.meta.url), { type: 'module' }); helper.onerror = none; helper.onmessage = ({ data: [id, u] }: MessageEvent<[number, Unpacked | null]>) => { waits.get(id)?.(u); waits.delete(id); }; } catch { none(); }
  }
  if (!helper) return Promise.resolve().then(() => unpack(data));
  const id = asked++, to = helper; return new Promise<Unpacked | null>((yes) => { waits.set(id, yes); to.postMessage([id, data]); }).then((u) => u ?? unpack(data));
}
export interface CityData { source: Source; /** the houses as plain blocks, for the horizon */ far(): Promise<{ parts: Record<string, [number, number]>; a: Arrays }>; plan(): Promise<Plan>; /** what the lanes of the cars keep away from, see view/city/CarsPosts.ts */ posts(): Promise<Int16Array> }

/** Where the pieces of Berlin come from. The list of them is asked for anew each time: their names change with what is in them. */
export async function openCity(): Promise<CityData> {
  const ask = async () => { const r = await fetch(assetUrl('assets/world/manifest.json'), { cache: 'no-cache' }); if (!r.ok) throw new Error('Die Karte von Berlin fehlt.'); return r.json() as Promise<Manifest>; };
  let list = await ask();
  return {
    source: async (cx, cz): Promise<Chunk | null> => {
      const file = () => list.chunks[keyOf(cx, cz)];
      if (!file()) return null;
      // after an update of the site a piece may have got another name
      const data = await read(file()).catch(async () => { list = await ask(); return read(file()); });
      return readCity(await open(data), placesIn);
    },
    far: async () => { const { info, arrays } = await open(await read(list.far)); return { parts: (info as { parts: Record<string, [number, number]> }).parts, a: arrays }; },
    posts: async () => { const r = await fetch(assetUrl('assets/cars/posts.bin')); if (!r.ok) throw new Error(`${r.status}`); return new Int16Array(await r.arrayBuffer()); },
    plan: async () => { const { info, arrays } = await open(await read(list.map)); return { ...(info as Omit<Plan, 'a'>), a: arrays }; },
  };
}
