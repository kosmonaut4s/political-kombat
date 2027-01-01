import { BufferAttribute, DynamicDrawUsage, InstancedBufferAttribute, InstancedBufferGeometry } from 'three';
import { assetUrl } from '@/services/assetUrl';
import type { Trade } from '../../guide/workers';

/** Nine numbers for each corner, as tools/workers/build.mjs writes them: where it is, its part, which picture it has (0 its own, 1 none: a joint, 2 the second one), where it looks, and its place in the picture. */
const EACH = 9;
/** Steps of a metre of the model, and of a picture. */
export const SIZE = 3e4, PIC = 16383;
type Box = readonly [low: readonly number[], high: readonly number[]];
export interface WorkerPack { info: { parts: string[]; boxes: Box[]; levels: { corners: number; index: number }[] }; levels: { rows: Int16Array; index: Uint32Array }[] }

/** In the file every number only says how much more it is than the one before. */
export function unpackWorker(data: ArrayBuffer): WorkerPack {
  const long = new DataView(data).getUint32(0, true), info = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, long))) as WorkerPack['info']; let o = 4 + long;
  return { info, levels: info.levels.map(({ corners, index: many }) => {
    const rows = new Int16Array(corners * EACH), index = new Uint32Array(many);
    for (let c = 0; c < EACH; c++) { const a = new Int16Array(data, o, corners); o += corners * 2; for (let i = 0, v = 0; i < corners; i++) rows[i * EACH + c] = v += a[i]; }
    const back = new Uint16Array(data, o, many); o += many * 2; for (let i = 0, top = 0; i < many; i++) { index[i] = top - back[i]; if (!back[i]) top++; } return { rows, index };
  }) };
}
export async function readWorker(trade: Trade): Promise<WorkerPack> {
  const r = await fetch(assetUrl(`assets/workers/${trade}.bin`)); if (!r.ok || !r.body) throw new Error(`${trade}: ${r.status}`);
  return unpackWorker(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
}
/** One level for the graphics chip. Every copy only knows the row in which all else about it stands. */
export function shapeWorker({ rows, index }: WorkerPack['levels'][number], copies: number): { geometry: InstancedBufferGeometry; row: InstancedBufferAttribute } {
  const n = rows.length / EACH, at = new Int16Array(n * 4), what = new Uint8Array(n * 4), lie = new Int16Array(n * 4);
  for (let i = 0; i < n; i++) { const r = i * EACH; at.set(rows.subarray(r, r + 3), i * 4); what.set(rows.subarray(r + 3, r + 5), i * 4); lie.set(rows.subarray(r + 5, r + 9), i * 4); }
  const geometry = new InstancedBufferGeometry(), row = new InstancedBufferAttribute(new Float32Array(copies), 1); row.setUsage(DynamicDrawUsage);
  geometry.setIndex(new BufferAttribute(index, 1)); geometry.setAttribute('position', new BufferAttribute(at, 4)); geometry.setAttribute('aWhat', new BufferAttribute(what, 4)); geometry.setAttribute('aLie', new BufferAttribute(lie, 4)); geometry.setAttribute('aRow', row); geometry.instanceCount = 0;
  return { geometry, row };
}
