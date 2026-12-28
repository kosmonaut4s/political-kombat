import { assetUrl } from '@/services/assetUrl';
import type { Chunk } from '../core/chunk';
import { keyOf } from '../core/chunk';
import type { Source } from '../stream/Chunks';
import { readCity } from './City';
import { type Arrays, unpack } from './format';
import { placesIn } from './places';

interface Manifest { chunks: Record<string, string>; far: string }

async function read(file: string): Promise<ArrayBuffer> {
  const r = await fetch(assetUrl(`assets/world/${file}`));
  if (!r.ok || !r.body) throw new Error(`${file}: ${r.status}`);
  return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
}
export interface CityData { source: Source; /** the houses as plain blocks, for the horizon */ far(): Promise<{ parts: Record<string, [number, number]>; a: Arrays }> }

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
      return readCity(data, placesIn);
    },
    far: async () => { const { info, arrays } = unpack(await read(list.far)); return { parts: (info as { parts: Record<string, [number, number]> }).parts, a: arrays }; },
  };
}
