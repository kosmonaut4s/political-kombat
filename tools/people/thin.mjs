/**
 * Step 2 of 3: two coarser lists of triangles for everybody, for near and for far away. No corner is moved, so bones and picture stay right, and the far one only uses corners of the near one.
 *
 *   node tools/people/thin.mjs <work> [m1 f1 ...]
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as tool } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await tool.ready;
const [, , work, ...ids] = process.argv, NEAR = 6500, FAR = 1200, HEAD = 420, HAIR = 160;
const read = (name, Kind) => { const b = readFileSync(`${work}/${name}`); return new Kind(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
for (const id of ids.length ? ids : readdirSync(work).filter((f) => f.endsWith('.all.u32')).map((f) => f.split('.')[0])) {
  const all = read(`${id}.all.u32`, Uint32Array), corners = read(`${id}.corners.f32`, Float32Array), n = corners.length / 8, place = new Float32Array(n * 3), look = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) { place.set(corners.subarray(i * 8, i * 8 + 3), i * 3); look.set(corners.subarray(i * 8 + 3, i * 8 + 8), i * 5); }
  // how the light falls and where the picture lies count as well, not only the shape
  const thin = (list, most, weight, flags) => tool.simplifyWithAttributes(list, place, 3, look, 5, weight, null, most * 3, 1, flags);
  const [near, off] = all.length > NEAR * 3 ? thin(all, NEAR, [0.1, 0.1, 0.1, 0.5, 0.5], []) : [all, 0];
  // Far away the face has to stay a face and must not lose its triangles to fingers and strands: everything has its share. Where in the picture a corner lies says what it belongs to.
  const of = (t) => (corners[t * 8 + 6] < 2 / 3 ? 0 : corners[t * 8 + 7] < 0.5 ? 1 : 2), parts = [[], [], []]; for (let i = 0; i < near.length; i += 3) parts[of(near[i])].push(near[i], near[i + 1], near[i + 2]);
  const hair = Math.min(HAIR, parts[2].length / 3), far = parts.flatMap((l, i) => [...(l.length ? thin(new Uint32Array(l), [FAR - HEAD - hair, HEAD, hair][i], [0.1, 0.1, 0.1, 1, 1], ['Prune', 'Permissive'])[0] : [])]);
  writeFileSync(`${work}/${id}.near.u32`, near); writeFileSync(`${work}/${id}.far.u32`, new Uint32Array(far));
  const scale = tool.getScale(place, 3) * 1000;
  console.log(`${id}: ${all.length / 3} triangles, near ${near.length / 3} (${(off * scale).toFixed(1)} mm off), far ${far.length / 3}`);
}
