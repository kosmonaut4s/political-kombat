/**
 * Helper of export.py: coarser lists of triangles for the hand. A finger that is thinned out while it is stretched collapses when it bends, so the error is measured in the
 * modelled hand, in a fist and in the spread hand at the same time: the places of the corners there count like further coordinates. All levels share the same corners. On a nail
 * plate, which is thin, a corner of the top would soon collapse onto one of the edge, whose normal looks sideways, and leave a dark spot: nails stay as the first step leaves them,
 * until they are too small to be seen.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as tool } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await tool.ready;
const [, , dir, skin, ...steps] = process.argv;  // `skin`: so many triangles at the beginning of the list are skin, the others are nails
const f32 = (n) => { const b = readFileSync(`${dir}/${n}`); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const u32 = (n) => { const b = readFileSync(`${dir}/${n}`); return new Uint32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const place = f32('lod_p.f32'), attr = f32('lod_a.f32'), per = attr.length / (place.length / 3), out = [];
const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < place.length; i++) { lo[i % 3] = Math.min(lo[i % 3], place[i]); hi[i % 3] = Math.max(hi[i % 3], place[i]); }
const size = Math.max(...hi.map((h, i) => h - lo[i])), weight = [0.012, 0.012, 0.012, ...Array(per - 3).fill(1 / size)];
const all = u32('lod_i.u32'), thin = (list, s) => tool.simplifyWithAttributes(list, place, 3, attr, per, weight, null, 0, s, ['ErrorAbsolute', 'Prune']);
let last = all.slice(0, skin * 3), nails = all.slice(skin * 3), count = all.length;
for (const [i, s] of steps.map(Number).entries()) {
  const [less, err] = thin(last, s); if (i === 0 || i === steps.length - 1) [nails] = thin(nails, s);
  const list = [...less, ...nails];
  console.log(`${(s * 1000).toFixed(2)} mm: ${list.length / 3} of ${all.length / 3} triangles, ${nails.length / 3} of them nails, error ${(err * 1000).toFixed(2)} mm`);
  if (list.length > count * 0.85) continue;
  out.push({ off: s, start: 0, list }); last = less; count = list.length;
}
writeFileSync(`${dir}/lod_o.json`, JSON.stringify(out));
