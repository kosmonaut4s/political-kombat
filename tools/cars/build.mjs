/**
 * Step 2 of 2: the shapes, turned into metres and cut down, in one file.
 *
 *   node tools/cars/build.mjs <raw> <work>            cars.glb
 *   node tools/cars/build.mjs <raw> <work> rides      rides.glb: tram and boats
 *
 * Every body comes near and far. The far one has one colour for each triangle: its three corners point to the same place of the sheet.
 * What stands at the kerb has its colours at its corners.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptSimplifier as tool } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await tool.ready;
const [, , raw, work, what = 'cars'] = process.argv, SIZE = 1024, STRIP = 32, GLASS = 1, WINDOW = 7, SKIN = 13;
/** Metres: wide, high, long. `field` is its place on the sheet; `bend` moves corners before they are scaled. */
const wings = ([x, y, z]) => [Math.abs(x) > 0.29 ? Math.sign(x) * (0.29 + (Math.abs(x) - 0.29) * 0.2) : x, y, z];
/** a longer middle, the ends as they were */
const stretch = ([x, y, z]) => [x, y, z + Math.max(-0.3, Math.min(0.3, z)) * 1.13];
/** What lies below the wheels or beyond the ends of the tram is a piece of track. Its halves meet in the joint, at 0. */
const half = (side) => ({ file: 'tram', field: 0, from: [0, 0.27, 0], scale: [1.04, 0.86, 1.053], deck: Infinity, end: 10.2, near: 4600, far: 900, drop: /pantograph/, keep: ([, , z], high, end) => high > 0.29 && end < 9.95 && z * side > 0 });
const asIs = { from: [0, 0, 0], scale: [1, 1, 1] };
const LIST = what === 'rides' ? [
  { name: 'front', ...half(1) }, { name: 'rear', ...half(-1) },
  { name: 'taxi', file: 'water-taxi-boat', field: 1, size: [2.7, 2.85, 6.8], near: 3800, far: 1000 },
  // without the mast it fits below the bridges
  { name: 'police', file: 'police-patrol-boat', field: 2, size: [2.8, 2.85, 6.8], near: 3800, far: 1000, keep: ([, y]) => y < 0.352 },
] : [
  { name: 'taxi', file: 'autonomous-robotaxi-pod', field: 0, size: [2.2, 2.75, 3.7], far: 1600 },
  { name: 'sedan', file: 'retro-futuristic-hover-car', field: 1, size: [2.04, 1.46, 4.8] },
  { name: 'racer', file: 'futuristic-flying-car', field: 2, size: [2.3, 1.42, 4.5], bend: wings },
  { name: 'van', file: 'electric-delivery-van', field: 3, size: [2.35, 2.75, 5.2] },
  { name: 'limo', file: 'retro-futuristic-hover-car', field: 1, size: [2.1, 1.5, 6.6], bend: stretch },
  { name: 'patrol', file: 'futuristic-police-car', field: 4, size: [2.2, 1.5, 4.8] },
  { name: 'bus', file: 'double-decker-bus', field: 5, size: [2.75, 4.3, 10.4], near: 7000, far: 900 },
  // our own ones come in metres and at the right place
  { name: 'retro', file: 'pappe', field: 6, ...asIs, near: 4600, far: 800 },
  { name: 'sweeper', file: 'besen', field: 7, ...asIs, near: 5000, far: 900 },
  { name: 'stage', file: 'stimme', field: 8, ...asIs, near: 7300, far: 1200 },
  { name: 'scooter', file: 'electric-kick-scooter', size: [0.5, 1.2, 1.1], kerb: 2200 },
  { name: 'bike', file: 'electric-bike', size: [0.66, 1.1, 1.75], kerb: 3600 },
  { name: 'moto', file: 'cyberpunk-motorcycle', size: [0.8, 1.15, 2.4], kerb: 3600 },
  { name: 'hover', file: 'schwebe', ...asIs, kerb: 4200 },
];
const ROWS = what === 'rides' ? 1 : 3, NEAR = 5500, FAR = 800, PANES = 900, chunks = [], views = [], accessors = [], meshes = []; let at = 0;
function put(array, type, target, extra = {}) {
  const pad = (4 - (array.byteLength % 4)) % 4, kind = array instanceof Float32Array ? 5126 : array instanceof Uint16Array ? 5123 : array instanceof Uint8Array ? 5121 : array instanceof Int16Array ? 5122 : 5120, wide = { SCALAR: 1, VEC3: 3, VEC4: 4 }[type];
  chunks.push(Buffer.from(array.buffer, array.byteOffset, array.byteLength), Buffer.alloc(pad)); views.push({ buffer: 0, byteOffset: at, byteLength: array.byteLength, target }); at += array.byteLength + pad;
  return accessors.push({ bufferView: views.length - 1, componentType: kind, count: array.length / wide, type, ...extra }) - 1;
}
/** All corners of a file with place, light and picture, and its triangles. */
function load({ file, field, size, bend = (p) => p, from = null, scale: by3 = null, drop = null, keep = null }) {
  const b = readFileSync(`${raw}/${file}.glb`), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n).toString()), bin = b.subarray(28 + n);
  const get = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], wide = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], [bytes, read, by] = { 5126: [4, 'readFloatLE', 1], 5125: [4, 'readUInt32LE', 1], 5123: [2, 'readUInt16LE', 65535], 5121: [1, 'readUInt8', 255] }[a.componentType];
    const step = v.byteStride ?? bytes * wide, from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new Float64Array(a.count * wide);
    for (let k = 0; k < a.count; k++) for (let c = 0; c < wide; c++) out[k * wide + c] = bin[read](from + k * step + c * bytes) / (a.normalized ? by : 1);
    return out;
  };
  const plain = [...new Set(j.materials.filter((m) => !m.pbrMetallicRoughness?.baseColorTexture).map((m) => m.pbrMetallicRoughness.baseColorFactor.slice(0, 3).join()))].map((s) => s.split(',').map(Number)).sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]).map(String);
  const pos = [], nor = [], uv = [], tris = [], glass = [];
  for (const node of j.nodes) {
    if (node.mesh === undefined || drop?.test(node.name)) continue;
    if (node.rotation || node.scale || node.matrix) throw new Error(`${file}: ${node.name} is turned`);
    const t = node.translation ?? [0, 0, 0];
    for (const p of j.meshes[node.mesh].primitives) {
      const m = j.materials[p.material], P = get(p.attributes.POSITION), N = get(p.attributes.NORMAL), U = p.attributes.TEXCOORD_0 !== undefined && get(p.attributes.TEXCOORD_0), I = get(p.indices), base = pos.length / 3, own = m.pbrMetallicRoughness?.baseColorTexture;
      for (let k = 0; k < P.length / 3; k++) {
        pos.push(...bend([P[k * 3] + t[0], P[k * 3 + 1] + t[1], P[k * 3 + 2] + t[2]])); nor.push(N[k * 3], N[k * 3 + 1], N[k * 3 + 2]);
        const [u, v] = own ? [U[k * 2], (U[k * 2 + 1] * (SIZE - STRIP)) / SIZE] : [(plain.indexOf(m.pbrMetallicRoughness.baseColorFactor.slice(0, 3).join()) * 64 + 32) / SIZE, 1 - STRIP / 2 / SIZE];
        uv.push(...(field === undefined ? [u, v] : [((field % 3) + u) / 3, 1 - (Math.floor(field / 3) + v) / ROWS]));
      }
      const to = /window_glass/.test(m.name ?? '') ? glass : tris;
      for (let k = 0; k < I.length; k += 3) { const t3 = [0, 1, 2].map((c) => base + I[k + c]), mid = [0, 1, 2].map((c) => t3.reduce((a, i) => a + pos[i * 3 + c], 0) / 3); if (!keep || keep(mid, Math.max(...t3.map((i) => pos[i * 3 + 1])), Math.max(...t3.map((i) => Math.abs(pos[i * 3 + 2]))))) to.push(...t3); }
    }
  }
  const lo = [9e9, 9e9, 9e9], hi = [-9e9, -9e9, -9e9]; for (const i of [...tris, ...glass]) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pos[i * 3 + c]); hi[c] = Math.max(hi[c], pos[i * 3 + c]); }
  const scale = by3 ?? size.map((s, i) => s / (hi[i] - lo[i])), null3 = from ?? [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2], place = Float32Array.from(pos, (v, i) => (v - null3[i % 3]) * scale[i % 3]), light = new Float32Array(nor.length);
  for (let i = 0; i < nor.length; i += 3) { const v = [nor[i] / scale[0], nor[i + 1] / scale[1], nor[i + 2] / scale[2]], l = Math.hypot(...v) || 1; v.forEach((c, k) => { light[i + k] = c / l; }); }
  return { place, light, uv: Float32Array.from(uv), tris: Uint32Array.from(tris), glass: Uint32Array.from(glass) };
}
/** The same places only once, whatever is on them. */
function weld({ place, light }, tris) {
  const seen = new Map(), to = new Uint32Array(place.length / 3), P = [], N = [];
  for (let i = 0; i < to.length; i++) { const k = `${Math.round(place[i * 3] * 2e3)},${Math.round(place[i * 3 + 1] * 2e3)},${Math.round(place[i * 3 + 2] * 2e3)}`; let n = seen.get(k); if (n === undefined) { seen.set(k, (n = seen.size)); P.push(...place.subarray(i * 3, i * 3 + 3)); N.push(0, 0, 0); } to[i] = n; for (let c = 0; c < 3; c++) N[n * 3 + c] += light[i * 3 + c]; }
  const out = []; for (let i = 0; i < tris.length; i += 3) { const t = [to[tris[i]], to[tris[i + 1]], to[tris[i + 2]]]; if (t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2]) out.push(...t); }
  return { place: Float32Array.from(P), light: Float32Array.from(N), tris: Uint32Array.from(out) };
}
const thin = (m, tris, most, look, wide, weight, flags) => (tris.length <= most * 3 ? tris : tool.simplifyWithAttributes(tris, m.place, 3, look, wide, weight, null, most * 3, 1, flags)[0]);
const looks = (m) => { const l = new Float32Array((m.place.length / 3) * 5); for (let i = 0; i < l.length / 5; i++) { l.set(m.light.subarray(i * 3, i * 3 + 3), i * 5); l.set(m.uv.subarray(i * 2, i * 2 + 2), i * 5 + 3); } return l; };
/** Writes a list of corners `[place, light, four numbers]`, those that are alike only once. */
function write(name, corners, colours) {
  const seen = new Map(), index = [], P = [], N = [], F = [];
  for (const [p, n, f] of corners) { const l = Math.hypot(...n) || 1, row = [...p.map((v) => Math.round(v * 1e4) / 1e4), ...n.map((v) => Math.round((v / l) * 127)), ...f], k = row.join(); let i = seen.get(k); if (i === undefined) { seen.set(k, (i = seen.size)); P.push(...row.slice(0, 3)); N.push(...row.slice(3, 6), 0); F.push(...f); } index.push(i); }
  const lo = [0, 1, 2].map((c) => Math.min(...P.filter((_, i) => i % 3 === c))), hi = [0, 1, 2].map((c) => Math.max(...P.filter((_, i) => i % 3 === c)));
  // Places in millimetres. The fourth number only fills up the row, as glTF wants it.
  const row = (list, Kind) => { const a = new Kind((list.length / 3) * 4); for (let i = 0; i < list.length; i++) a[Math.floor(i / 3) * 4 + (i % 3)] = list[i]; return a; }, three = (array, type, extra) => { const i = put(array, type, 34962, extra); views.at(-1).byteStride = array.BYTES_PER_ELEMENT * 4; Object.assign(accessors[i], { type: 'VEC3' }); return i; };
  const attributes = { POSITION: three(row(P.map((v) => Math.round(v * 1000)), Int16Array), 'VEC4', { min: lo.map((v) => Math.round(v * 1000)), max: hi.map((v) => Math.round(v * 1000)) }), NORMAL: three(new Int8Array(N), 'VEC4', { normalized: true }) };
  // the part as it is, the place on the sheet from 0 to 65535
  if (colours) attributes.COLOR_0 = put(new Uint8Array(F), 'VEC4', 34962, { normalized: true }); else attributes._INFO = put(Uint16Array.from(F, (v, i) => (i % 4 < 2 ? v : Math.round(v * 65535))), 'VEC4', 34962);
  meshes.push({ name, primitives: [{ attributes, indices: put(new Uint16Array(index), 'SCALAR', 34963) }] });
  console.log(name, index.length / 3, 'triangles', P.length / 3, 'corners', lo.map((v, i) => `${v.toFixed(2)}..${hi[i].toFixed(2)}`).join(' '));
}
for (const o of LIST) {
  const m = load(o), at3 = (a, i) => [...a.subarray(i * 3, i * 3 + 3)];
  if (o.kerb) {
    const w = weld(m, m.tris), list = thin(w, w.tris, o.kerb, w.light, 3, [0.05, 0.05, 0.05], ['Prune']), px = readFileSync(`${work}/${o.file}.rgb`), first = new Map();
    // the colour of the first corner that was at this place
    for (let i = 0; i < m.place.length / 3; i++) { const k = `${Math.round(m.place[i * 3] * 2e3)},${Math.round(m.place[i * 3 + 1] * 2e3)},${Math.round(m.place[i * 3 + 2] * 2e3)}`; if (!first.has(k)) first.set(k, i); }
    const hue = [...first.values()].map((i) => { const x = Math.min(511, Math.floor(m.uv[i * 2] * 512)), y = Math.min(511, Math.floor(((m.uv[i * 2 + 1] * SIZE) / (SIZE - STRIP)) * 512)), k = (y * 512 + x) * 3; return [0, 1, 2].map((c) => Math.round(255 * (px[k + c] / 255) ** 2.2)); });
    write(o.name, [...list].map((i) => [at3(w.place, i), at3(w.light, i), [...hue[i], 255]]), true); continue;
  }
  // the windows of the bus are lit in the game: which deck it is and how high up in the pane
  const panes = weld(m, m.glass), span = [0, 1].map((deck) => { const l = [...panes.tris].map((i) => panes.place[i * 3 + 1]).filter((v) => v > (o.deck ?? 2.15) === !!deck); return [Math.min(...l), Math.max(...l)]; });
  const glass = [...thin(panes, panes.tris, PANES, panes.light, 3, [0.05, 0.05, 0.05], ['Prune'])].map((i) => { const p = at3(panes.place, i), [a, b] = span[p[1] > (o.deck ?? 2.15) ? 1 : 0]; // flat panes: the round rim of the model would only flicker
    const end = Math.abs(p[2]) > (o.end ?? 4.75), n = end ? [0, 0, Math.sign(p[2])] : [Math.sign(p[0]), 0, 0]; return [p, n, end ? [GLASS, 0, 0, 0] : [WINDOW, 0, 0, Math.max(0, Math.min(1, (p[1] - a) / (b - a)))]]; });
  if (glass.length) console.log('panes', m.glass.length / 3, 'to', glass.length / 3, span.map((s) => s.map((v) => v.toFixed(2)).join('..')).join(' and '));
  const near = thin(m, m.tris, o.near ?? NEAR, looks(m), 5, [0.1, 0.1, 0.1, 0.6, 0.6], ['Prune', 'Permissive']);
  write(`${o.name}.near`, [...[...near].map((i) => [at3(m.place, i), at3(m.light, i), [SKIN, 0, m.uv[i * 2], m.uv[i * 2 + 1]]]), ...glass]);
  const w = weld(m, m.tris), far = thin(w, w.tris, o.far ?? FAR, w.light, 3, [0.1, 0.1, 0.1], ['Prune']), mid = [], corners = [];
  for (let i = 0; i < m.tris.length; i += 3) mid.push([0, 1, 2].map((c) => (m.place[m.tris[i] * 3 + c] + m.place[m.tris[i + 1] * 3 + c] + m.place[m.tris[i + 2] * 3 + c]) / 3));
  for (let i = 0; i < far.length; i += 3) {
    const t = [far[i], far[i + 1], far[i + 2]], c = [0, 1, 2].map((k) => (w.place[t[0] * 3 + k] + w.place[t[1] * 3 + k] + w.place[t[2] * 3 + k]) / 3); let best = 0, least = Infinity;
    mid.forEach((q, k) => { const d = (q[0] - c[0]) ** 2 + (q[1] - c[1]) ** 2 + (q[2] - c[2]) ** 2; if (d < least) { least = d; best = k; } });
    const u = [0, 1].map((k) => (m.uv[m.tris[best * 3] * 2 + k] + m.uv[m.tris[best * 3 + 1] * 2 + k] + m.uv[m.tris[best * 3 + 2] * 2 + k]) / 3);
    for (const k of t) corners.push([at3(w.place, k), at3(w.light, k), [SKIN, 0, ...u]]);
  }
  write(`${o.name}.far`, [...corners, ...glass]);
}
const json = Buffer.from(JSON.stringify({ asset: { version: '2.0' }, extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'], scene: 0, scenes: [{ nodes: meshes.map((_, i) => i) }], nodes: meshes.map((m, i) => ({ name: m.name, mesh: i, scale: [0.001, 0.001, 0.001] })), meshes, accessors, bufferViews: views, buffers: [{ byteLength: at }] })), pad = Buffer.alloc((4 - (json.length % 4)) % 4, 32);
const head = (n, kind) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.write(kind, 4, 'latin1'); return b; }, top = Buffer.alloc(12), total = 28 + json.length + pad.length + at; top.write('glTF', 0); top.writeUInt32LE(2, 4); top.writeUInt32LE(total, 8);
const out = Buffer.concat([top, head(json.length + pad.length, 'JSON'), json, pad, head(at, 'BIN\0'), ...chunks]); writeFileSync(new URL(`../../public/assets/cars/${what}.glb`, import.meta.url), out); console.log(`${what}.glb`, out.length);
