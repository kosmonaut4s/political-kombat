/**
 * Step 2 of 2 for what is fixed to the houses: the shapes that parts.py has measured, thinned out for near and far, in one file.
 *
 *   node tools/houses/parts.mjs <work>
 *
 * parts.bin: the length of a list, the list (JSON: for each part its name, its size, and for near and far where its corners and triangles begin and how many there are), then
 * for all corners their place (x, y, z in quarters of a millimetre, one free), then for all their place on the sheet, then for all the normal and the side from which the picture was
 * taken (one of SIDES, or 5: the back with the picture of the front in a mirror), then all triangles.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as tool } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await tool.ready;
const work = process.argv[2], parts = JSON.parse(readFileSync(`${work}/parts.json`)), SIDES = 'zxXyZ', UNIT = 4000;
const AXES = { z: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], x: [[0, 0, -1], [0, 1, 0], [1, 0, 0]], X: [[0, 0, 1], [0, 1, 0], [-1, 0, 0]], y: [[1, 0, 0], [0, 0, -1], [0, 1, 0]], Z: [[-1, 0, 0], [0, 1, 0], [0, 0, -1]] };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const places = [], sheet = [], normals = [], triangles = [], list = []; let count = 0;

for (const { name, tris, wall, fields } of parts) {
  // where nobody has looked from the back or the left it is the front or the right in a mirror
  for (const [from, to] of wall ? [['x', 'X']] : [['x', 'X'], ['z', 'Z']]) { const f = fields.find((o) => o.view === from); if (f && !fields.some((o) => o.view === to)) fields.push({ view: to, mirror: true, lo: [-f.hi[0], f.lo[1]], hi: [-f.lo[0], f.hi[1]], at: [f.at[2], f.at[1], f.at[0], f.at[3]] }); }
  const raw = readFileSync(`${work}/teile/${name}.pos`), soup = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4), ids = new Map(), pos = [], idx = [];
  for (let i = 0; i < soup.length; i += 3) { const k = [0, 1, 2].map((c) => Math.round(soup[i + c] * 5000)).join(); let n = ids.get(k); if (n === undefined) { ids.set(k, (n = pos.length / 3)); pos.push(soup[i], soup[i + 1], soup[i + 2]); } idx.push(n); }
  const P = Float32Array.from(pos), at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], flat = (a, b, c) => { const [p, q, r] = [at(a), at(b), at(c)], u = q.map((v, k) => v - p[k]), w = r.map((v, k) => v - p[k]); return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; };
  // nobody sees what looks at the wall
  const all = []; for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = idx.slice(t, t + 3); if (a === b || b === c || a === c) continue; const n = flat(a, b, c), l = Math.hypot(...n); if (!l || (wall && n[2] < -0.3 * l)) continue; all.push(a, b, c); }
  const entry = { name, at: fields[0].at, size: [0, 1, 2].map((k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } return [+lo.toFixed(3), +hi.toFixed(3)]; }), lod: [] };
  for (const want of tris) {
    let [use] = all.length / 3 <= want ? [Uint32Array.from(all)] : tool.simplify(Uint32Array.from(all), P, 3, want * 3, 1, ['Prune']);
    if (use.length / 3 > want * 1.5 || use.length / 3 < want * 0.5) [use] = tool.simplifySloppy(Uint32Array.from(all), P, 3, null, want * 3, 1);
    // each triangle belongs to the side that sees it best; corners are shared as long as the surface does not break off there
    const faces = [], by = new Map(), start = count, first = triangles.length; 
    for (let t = 0; t < use.length; t += 3) { const v = [use[t], use[t + 1], use[t + 2]], n = flat(...v), l = Math.hypot(...n); if (!l) continue; const u = n.map((x) => x / l), f = fields.reduce((a, b) => (dot(u, AXES[b.view][2]) > dot(u, AXES[a.view][2]) + 0.05 ? b : a)); faces.push({ v, n, u, f }); for (const i of v) by.set(i, [...(by.get(i) ?? []), faces.length - 1]); }
    const done = new Map();
    for (const face of faces) for (const i of face.v) {
      const sum = [0, 0, 0]; for (const k of by.get(i)) if (dot(faces[k].u, face.u) > 0.62) for (let c = 0; c < 3; c++) sum[c] += faces[k].n[c];
      const l = Math.hypot(...sum) || 1, n = sum.map((v) => Math.round((v / l) * 127)), key = `${i},${n},${face.f.view}`; let k = done.get(key);
      if (k === undefined) {
        // what the side sees only edgewise takes its colour from beside the edge, not from what lies deeper behind it
        const [x, y, z] = AXES[face.f.view], p0 = at(i), steep = Math.abs(dot(n, z)) < 45, p = steep ? p0.map((c, k) => c - (n[k] / 127) * 0.045) : p0, { lo, hi, at: [u0, v0, u1, v1] } = face.f, u = (dot(p, x) - lo[0]) / (hi[0] - lo[0]), v = (hi[1] - dot(p, y)) / (hi[1] - lo[1]), in1 = (t) => Math.min(1, Math.max(0, t));
        places.push(...p0.map((c) => Math.round(c * UNIT)), 0); sheet.push(Math.round(in1(u0 + in1(u) * (u1 - u0)) * 65535), Math.round(in1(v0 + in1(v) * (v1 - v0)) * 65535)); normals.push(...n, face.f.mirror && face.f.view === 'Z' ? 5 : SIDES.indexOf(face.f.view));
        k = count++ - start; done.set(key, k);
      }
      triangles.push(k);
    }
    entry.lod.push([start, count - start, first, triangles.length - first]);
  }
  list.push(entry); console.log(name.padEnd(9), all.length / 3, '->', entry.lod.map((l) => `${l[3] / 3} (${l[1]} corners)`).join(', '), entry.size.map((s) => s.join('..')).join('  '));
}
let head = Buffer.from(JSON.stringify(list)); head = Buffer.concat([head, Buffer.alloc((4 - (head.length % 4)) % 4, 32)]); const size = Buffer.alloc(8); size.writeUInt32LE(head.length, 0); size.writeUInt32LE(count, 4);
writeFileSync('public/assets/houses/parts.bin', Buffer.concat([size, head, ...[Int16Array.from(places), Uint16Array.from(sheet), Int8Array.from(normals), Uint16Array.from(triangles)].map((a) => Buffer.from(a.buffer))]));
console.log(count, 'corners,', triangles.length / 3, 'triangles,', readFileSync('public/assets/houses/parts.bin').length, 'bytes');
