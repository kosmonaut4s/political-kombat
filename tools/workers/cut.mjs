/** Cuts a free model that is one single piece into the parts that move, thins it out and packs it. Used by build.mjs here and by the one of the drones; read back by src/world/view/city/WorkerModel.ts. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier as tool } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await tool.ready;
const { abs } = Math;
export function read(dir, file) {
  const b = readFileSync(`${dir}/mint-${file}/${file}.glb`), head = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + head).toString()), bin = b.subarray(28 + head);
  const get = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], wide = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], [bytes, how] = { 5126: [4, 'readFloatLE'], 5125: [4, 'readUInt32LE'], 5123: [2, 'readUInt16LE'] }[a.componentType], step = v.byteStride ?? bytes * wide, from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new Float64Array(a.count * wide); for (let k = 0; k < a.count; k++) for (let c = 0; c < wide; c++) out[k * wide + c] = bin[how](from + k * step + c * bytes); return out; };
  // the nodes only turn or move: everything else would be seen at once
  const p = j.meshes[0].primitives[0], m = (j.nodes.find((n) => n.mesh !== undefined).matrix ?? null); if (m) throw new Error(`${file}: a matrix`);
  return { at: get(p.attributes.POSITION), look: get(p.attributes.NORMAL), uv: get(p.attributes.TEXCOORD_0), tris: get(p.indices) };
}
export const oct = (x, y, z) => { const s = abs(x) + abs(y) + abs(z) || 1; let u = x / s, v = y / s; if (z < 0) [u, v] = [(1 - abs(v)) * (u < 0 ? -1 : 1), (1 - abs(u)) * (v < 0 ? -1 : 1)]; return [Math.round(u * 2047), Math.round(v * 2047)]; };
/** What stands in the third picture place: 0 the picture of the model, 1 a joint, 2 the second picture. */
export const SIZE = 3e4, PIC = 16383;

/** One level of one model as rows of nine numbers and triangles. */
export function level(src, most, partOf, parts, which, far, turn = (p) => p) {
  const n = src.at.length / 3, faces = [], of = new Int16Array(n).fill(-1), lock = new Uint8Array(n);
  for (let i = 0; i < src.tris.length; i += 3) {
    const t = [src.tris[i], src.tris[i + 1], src.tris[i + 2]], mid = [0, 1, 2].map((c) => (src.at[t[0] * 3 + c] + src.at[t[1] * 3 + c] + src.at[t[2] * 3 + c]) / 3), name = partOf(...mid); if (name === null) continue; const p = parts.indexOf(name); if (p < 0) throw new Error(`no part ${name}`);
    faces.push(...t); for (const v of t) { if (of[v] >= 0 && of[v] !== p) lock[v] = 1; of[v] = p; }
  }
  // what lies at the same place is one corner for the tool: a cut must not open on one side only
  const spots = new Map(); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((c) => Math.round(src.at[i * 3 + c] * 1e5)).join(); if (!spots.has(k)) spots.set(k, []); spots.get(k).push(i); } for (const all of spots.values()) if (new Set(all.map((i) => of[i]).filter((p) => p >= 0)).size > 1) for (const i of all) lock[i] = 1;
  const look = new Float32Array(n * 5); for (let i = 0; i < n; i++) look.set([src.look[i * 3], src.look[i * 3 + 1], src.look[i * 3 + 2], src.uv[i * 2], src.uv[i * 2 + 1]], i * 5);
  const all = Uint32Array.from(faces), [thin, off] = tool.simplifyWithAttributes(all, Float32Array.from(src.at), 3, look, 5, [0.5, 0.5, 0.5, 0.6, 0.6], lock, Math.min(all.length, most * 3), 1, far ? ['Permissive'] : ['Prune']);
  const rows = []; for (let i = 0; i < thin.length; i += 3) {
    const t = [...thin.subarray(i, i + 3)], p = of[t.find((v) => !lock[v]) ?? -1] ?? parts.indexOf(partOf(...[0, 1, 2].map((c) => (src.at[t[0] * 3 + c] + src.at[t[1] * 3 + c] + src.at[t[2] * 3 + c]) / 3)));
    for (const v of t) { const q = turn([...src.at.subarray(v * 3, v * 3 + 3)]), zero = turn([0, 0, 0]), l = turn([...src.look.subarray(v * 3, v * 3 + 3)]).map((e, c) => e - zero[c]); rows.push([...q.map((e) => Math.round(e * SIZE)), p, which, ...oct(...l), Math.round(src.uv[v * 2] * PIC), Math.round(src.uv[v * 2 + 1] * PIC)]); }
  }
  return { rows, off };
}
export function ball(part, [x, y, z], r, fine) {
  const rows = [], w = fine ? 14 : 6, h = fine ? 8 : 4, at = (i, k) => { const a = (i / w) * Math.PI * 2, b = (k / h) * Math.PI, l = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; return [...[x, y, z].map((m, c) => Math.round((m + l[c] * r) * SIZE)), part, 1, ...oct(...l), 0, 0]; };
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) { const q = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)]; if (k) rows.push(q[0], q[1], q[2]); if (k < h - 1) rows.push(q[0], q[2], q[3]); } return rows;
}
export function pack(rows) {
  const seen = new Map(), put = [], index = []; for (let i = 0; i < rows.length; i += 3) { const t = [0, 1, 2].map((c) => rows[i + c].join()); if (new Set(t).size < 3) continue; t.forEach((k, c) => { let n = seen.get(k); if (n === undefined) { seen.set(k, (n = put.length)); put.push(rows[i + c]); } index.push(n); }); }
  return { rows: put, index };
}
/** Number by number, each as what it is more than the one before; a triangle says how far back its corners are. Both pack much better. */
export function write(out, name, info, levels) {
  const chunks = []; for (const { rows, index } of levels) { for (let c = 0; c < 9; c++) { const a = new Int16Array(rows.length); let last = 0; rows.forEach((r, i) => { a[i] = r[c] - last; last = r[c]; }); chunks.push(Buffer.from(a.buffer)); } const a = new Uint16Array(index.length); let top = 0; index.forEach((v, i) => { a[i] = top - v; if (v === top) top++; }); chunks.push(Buffer.from(a.buffer)); }
  const text = Buffer.from(JSON.stringify({ ...info, levels: levels.map((l) => ({ corners: l.rows.length, index: l.index.length })) })), size = Buffer.alloc(4); size.writeUInt32LE(text.length + (text.length % 2)); const zip = gzipSync(Buffer.concat([size, text, Buffer.alloc(text.length % 2, 32), ...chunks]), { level: 9 });
  mkdirSync(out, { recursive: true }); writeFileSync(new URL(`${name}.bin`, out), zip); return zip.length;
}
