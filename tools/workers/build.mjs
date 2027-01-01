/**
 * The robots that work in the streets, out of free models that are one single piece each (see README.md for where they are from and their licence).
 *
 *   node tools/workers/build.mjs <dir with mint-…/….glb> [trade …]
 *
 * Every model is cut into the parts that move, gets joints where a cut would show that it is hollow, and is thinned out twice: for whoever stands beside it and for everybody else. The pictures come from pictures.py.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { MeshoptSimplifier as tool } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await tool.ready;
const [, , DIR, ...ONLY] = process.argv, OUT = new URL('../../public/assets/workers/', import.meta.url), { hypot, abs } = Math;
/** Metres in the model: x to its left, y up, z ahead. `part` says for the middle of a triangle what it belongs to, null for what is left out. `balls`: joints, each with its part, its middle and its radius. Where the parts turn stands in src/world/view/city/WorkerMoves.ts. */
const round = (x, z, a, b) => hypot(x - a, z - b), line = (y, z, [a, b], [c, d]) => { const k = Math.max(0, Math.min(1, ((y - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2))); return hypot(y - a - (c - a) * k, z - b - (d - b) * k); };
const TRADES = {
  sweep: { file: 'street-sweeper-truck', near: 9000, far: 1900, parts: ['body', 'wheelFL', 'wheelFR', 'wheelBL', 'wheelBR', 'brushL', 'brushR'], part(x, y, z) {
    // its wiper: nobody looks out of it, there is a face, and `screen` closes what is behind it
    if (z > 0.6 && z < 0.78 && x > 0.03 && x < 0.29 && y > 0.004 && y < 0.24) return null; if (z > 0.694 && x > 0.03 && x < 0.29 && y > -0.05 && y < 0.01) return null;
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) { if (y < -0.425 && round(x, z, s * 0.317, 0.797) < 0.17) return `brush${n}`; if (x * s > 0.2) { if (round(y, z, -0.447, 0.293) < 0.158) return `wheelF${n}`; if (round(y, z, -0.447, -0.493) < 0.158) return `wheelB${n}`; } }
    return 'body';
  } },
  lamp: { file: 'warehouse-picking-robot', near: 9000, far: 1900, parts: ['body', 'wheelFL', 'wheelFR', 'wheelBL', 'wheelBR', 'turret', 'lower', 'upper', 'hand'], part(x, y, z) {
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) if (x * s > 0.225) { if (round(y, z, -0.826, 0.338) < 0.122) return `wheelF${n}`; if (round(y, z, -0.826, -0.415) < 0.122) return `wheelB${n}`; }
    if (z < -0.245 || y < -0.58 || y > 0.4) return 'body';
    if (z > 0.35 && y < 0.1 && y > -0.2) return 'hand';
    if (y > 0.115 || (z > 0.2 && y > -0.05) || (z < -0.07 && y > 0.06)) return 'upper';
    return abs(x) < 0.056 && (line(y, z, [-0.38, 0.04], [0.19, -0.155]) < 0.085 || round(y, z, -0.38, 0.04) < 0.165) && z > y * -0.4 - 0.2 ? 'lower' : 'turret';
  } },
  vote: { file: 'security-patrol-robot', near: 6500, far: 1500, parts: ['body'], part: () => 'body' },
  office: { file: 'service-robot', near: 7500, far: 1700, parts: ['body'], part: () => 'body' },
  demo: { file: 'white-humanoid-robot', near: 11000, far: 2600, parts: ['body', 'head', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR', 'thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR', 'horn'], part(x, y, z) {
    const a = abs(x), n = x > 0 ? 'L' : 'R';
    if (y > 0.705 - (z < 0 ? 0.01 : 0.03) && a < 0.16) return 'head';
    // along the dark plates between chest and arm, and between belly and leg
    if (y > 0.13 ? a > (y > 0.5 ? 0.215 - (y - 0.5) * 0.28 : 0.215) : a > 0.3) return y > 0.335 ? `arm${n}` : y > 0.075 ? `fore${n}` : `hand${n}`;
    if (y > 0.115 - (0.2 - a) * 1.02) return 'body';
    return y > (z > 0.05 ? -0.315 : -0.365) ? `thigh${n}` : y > -0.8 - Math.max(0, z - 0.02) * 0.5 ? `shin${n}` : `foot${n}`;
  }, balls: [['head', 0, 0.675, -0.03, 0.082], ...[1, -1].flatMap((s) => { const n = s > 0 ? 'L' : 'R'; return [[`arm${n}`, s * 0.215, 0.585, -0.045, 0.088], [`fore${n}`, s * 0.311, 0.338, -0.065, 0.049], [`hand${n}`, s * 0.394, 0.078, 0.02, 0.031], [`thigh${n}`, s * 0.118, 0.03, 0.01, 0.098], [`shin${n}`, s * 0.165, -0.365, 0, 0.075], [`foot${n}`, s * 0.212, -0.81, -0.05, 0.05]]; })],
  // the loudspeaker stands on its right shoulder
  more: { file: 'megaphone', near: 2600, far: 420, part: 'horn', keep: (x, y) => !(y < -0.04 && x > -0.1), turn: ([x, y, z]) => [-0.215 - z, 0.79 + y, -0.02 - x * 1.0] } },
};

function read(file) {
  const b = readFileSync(`${DIR}/mint-${file}/${file}.glb`), head = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + head).toString()), bin = b.subarray(28 + head);
  const get = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], wide = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type], [bytes, how] = { 5126: [4, 'readFloatLE'], 5125: [4, 'readUInt32LE'], 5123: [2, 'readUInt16LE'] }[a.componentType], step = v.byteStride ?? bytes * wide, from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new Float64Array(a.count * wide); for (let k = 0; k < a.count; k++) for (let c = 0; c < wide; c++) out[k * wide + c] = bin[how](from + k * step + c * bytes); return out; };
  // the nodes only turn or move: everything else would be seen at once
  const p = j.meshes[0].primitives[0], m = (j.nodes.find((n) => n.mesh !== undefined).matrix ?? null); if (m) throw new Error(`${file}: a matrix`);
  return { at: get(p.attributes.POSITION), look: get(p.attributes.NORMAL), uv: get(p.attributes.TEXCOORD_0), tris: get(p.indices) };
}
const oct = (x, y, z) => { const s = abs(x) + abs(y) + abs(z) || 1; let u = x / s, v = y / s; if (z < 0) [u, v] = [(1 - abs(v)) * (u < 0 ? -1 : 1), (1 - abs(u)) * (v < 0 ? -1 : 1)]; return [Math.round(u * 2047), Math.round(v * 2047)]; };
/** What stands in the third picture place: 0 the picture of the model, 1 a joint, 2 the second picture. */
const SIZE = 3e4, PIC = 16383;

/** One level of one model as rows of nine numbers and triangles. */
function level(src, most, partOf, parts, which, far, turn = (p) => p) {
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
/** A smooth sheet through what the windscreen is where nothing lies on it: z as a sum of 1, y, y² and x². */
function screen(src, part, fine) {
  const on = []; for (let i = 0; i < src.at.length; i += 3) { const [x, y, z] = src.at.subarray(i, i + 3); if (z > 0.45 && src.look[i + 2] > 0.75 && x > -0.33 && x < 0.01 && y > 0.02 && y < 0.41) on.push([1, y, y * y, x * x, z]); }
  const m = Array.from({ length: 4 }, (_, r) => Array.from({ length: 5 }, (_, c) => on.reduce((s, e) => s + e[r] * e[c], 0))); for (let i = 0; i < 4; i++) { const d = m[i][i]; for (let c = i; c < 5; c++) m[i][c] /= d; for (let r = 0; r < 4; r++) if (r !== i) { const k = m[r][i]; for (let c = i; c < 5; c++) m[r][c] -= k * m[i][c]; } }
  const k = m.map((r) => r[4]), z = (x, y) => k[0] + k[1] * y + k[2] * y * y + k[3] * x * x, w = fine ? 8 : 2, h = fine ? 6 : 2, rows = [], at = (i, j) => { const x = -0.36 + (0.72 * i) / w, y = 0.002 + (0.426 * j) / h, l = [-2 * k[3] * x, -k[1] - 2 * k[2] * y, 1]; return [Math.round(x * SIZE), Math.round(y * SIZE), Math.round((z(x, y) - 0.004) * SIZE), part, 1, ...oct(...l), 0, 0]; };
  console.log('  windscreen from', on.length, 'corners:', k.map((v) => v.toFixed(3)).join(' ')); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const q = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]; rows.push(q[0], q[1], q[2], q[0], q[2], q[3]); } return rows;
}
function ball(part, [x, y, z], r, fine) {
  const rows = [], w = fine ? 14 : 6, h = fine ? 8 : 4, at = (i, k) => { const a = (i / w) * Math.PI * 2, b = (k / h) * Math.PI, l = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; return [...[x, y, z].map((m, c) => Math.round((m + l[c] * r) * SIZE)), part, 1, ...oct(...l), 0, 0]; };
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) { const q = [at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)]; if (k) rows.push(q[0], q[1], q[2]); if (k < h - 1) rows.push(q[0], q[2], q[3]); } return rows;
}
function pack(rows) {
  const seen = new Map(), put = [], index = []; for (let i = 0; i < rows.length; i += 3) { const t = [0, 1, 2].map((c) => rows[i + c].join()); if (new Set(t).size < 3) continue; t.forEach((k, c) => { let n = seen.get(k); if (n === undefined) { seen.set(k, (n = put.length)); put.push(rows[i + c]); } index.push(n); }); }
  return { rows: put, index };
}
/** Number by number, each as what it is more than the one before; a triangle says how far back its corners are. Both pack much better. */
function write(name, info, levels) {
  const chunks = []; for (const { rows, index } of levels) { for (let c = 0; c < 9; c++) { const a = new Int16Array(rows.length); let last = 0; rows.forEach((r, i) => { a[i] = r[c] - last; last = r[c]; }); chunks.push(Buffer.from(a.buffer)); } const a = new Uint16Array(index.length); let top = 0; index.forEach((v, i) => { a[i] = top - v; if (v === top) top++; }); chunks.push(Buffer.from(a.buffer)); }
  const text = Buffer.from(JSON.stringify({ ...info, levels: levels.map((l) => ({ corners: l.rows.length, index: l.index.length })) })), size = Buffer.alloc(4); size.writeUInt32LE(text.length + (text.length % 2)); const zip = gzipSync(Buffer.concat([size, text, Buffer.alloc(text.length % 2, 32), ...chunks]), { level: 9 });
  mkdirSync(OUT, { recursive: true }); writeFileSync(new URL(`${name}.bin`, OUT), zip); return zip.length;
}
for (const [name, t] of Object.entries(TRADES)) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const src = read(t.file), more = t.more && read(t.more.file), boxes = t.parts.map(() => [[9, 9, 9], [-9, -9, -9]]), levels = ['near', 'far'].map((which) => {
    const { rows, off } = level(src, t[which], t.part, t.parts, 0, which === 'far'); for (const [p, x, y, z, r] of t.balls ?? []) rows.push(...ball(t.parts.indexOf(p), [x, y, z], r, which === 'near')); if (name === 'sweep') rows.push(...screen(src, 0, which === 'near'));
    if (more) rows.push(...level(more, t.more[which], (...m) => (t.more.keep(...m) ? t.more.part : null), t.parts, 2, which === 'far', t.more.turn).rows);
    for (const r of rows) for (let c = 0; c < 3; c++) { const b = boxes[r[3]]; b[0][c] = Math.min(b[0][c], r[c] / SIZE); b[1][c] = Math.max(b[1][c], r[c] / SIZE); }
    console.log(name, which, rows.length / 3, 'triangles, off by', (off * 100).toFixed(2), '%'); return pack(rows);
  });
  console.log(name, write(name, { parts: t.parts, boxes: boxes.map((b) => b.map((v) => v.map((e) => +e.toFixed(3)))) }, levels), 'bytes', levels.map((l) => l.rows.length).join(' / '), 'corners');
  boxes.forEach((b, i) => console.log('   ', t.parts[i].padEnd(8), b.map((v) => v.map((e) => e.toFixed(2)).join(' ')).join('  …  ')));
}
