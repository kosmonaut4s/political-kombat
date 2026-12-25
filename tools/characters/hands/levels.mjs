/**
 * Helper of export.py: coarser lists of triangles for the hand. A finger that is thinned out while it is stretched collapses when it bends, so the error is measured in the
 * modelled hand, in a fist and in the spread hand at the same time: the places of the corners there count like further coordinates.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as tool } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await tool.ready;
const [, , dir, ...steps] = process.argv;
const f32 = (n) => { const b = readFileSync(`${dir}/${n}`); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const u32 = (n) => { const b = readFileSync(`${dir}/${n}`); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const place = f32('lod_p.f32'), attr = f32('lod_a.f32'), per = attr.length / (place.length / 3), out = [];
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < place.length; i++) { lo[i % 3] = Math.min(lo[i % 3], place[i]); hi[i % 3] = Math.max(hi[i % 3], place[i]); }
const size = Math.max(...hi.map((h, i) => h - lo[i])), weight = [0.012, 0.012, 0.012, ...Array(per - 3).fill(1 / size)];
let last = u32('lod_i.u32'); const full = last.length;
for (const s of steps.map(Number)) {
  const [less, err] = tool.simplifyWithAttributes(last, place, 3, attr, per, weight, null, 0, s, ['ErrorAbsolute', 'Prune']);
  console.log(`${(s * 1000).toFixed(2)} mm: ${less.length / 3} of ${full / 3} triangles, error ${(err * 1000).toFixed(2)} mm`);
  if (less.length > last.length * 0.85) continue;
  out.push({ off: s, start: 0, list: Array.from(less) }); last = less;
}
writeFileSync(`${dir}/lod_o.json`, JSON.stringify(out));
