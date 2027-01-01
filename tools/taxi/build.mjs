/**
 * The robot taxi, out of the free model "Car Concept" (see README.md for where it is from and its licence).
 *
 *   node tools/taxi/build.mjs <CarConcept.glb> [dir for a look at the plates]
 *
 * Only the shape of the model is used, none of its pictures: number plate, emblem and every logo stay behind. Its parts are cut down, cut into plates that the robot unfolds one by one, and get
 * light along the gaps of the body. Written are two files: what every device needs, and the fine one for whoever stands beside it.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, inflateSync } from 'node:zlib';
import { MeshoptSimplifier as tool } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';

await tool.ready;
const [, , FILE, LOOK] = process.argv, OUT = new URL('../../public/assets/taxi/', import.meta.url);
/** What a corner is made of; src/world/view/city/RoboTaxiModel.ts knows the same numbers. */
const KIND = { paint: 0, carbon: 1, glass: 2, black: 3, hide: 4, accent: 5, metal: 6, rim: 7, rimDark: 8, tyre: 9, tread: 10, works: 11, mat: 12, dash: 13, mirror: 14, lamp: 15, brake: 16, signal: 17, caliper: 18, disc: 19, line: 20, ribs: 21, pod: 22, sign: 23 };
/** Materials of the model: what they become, and how often the pattern on them repeats. */
const MATS = { 0: ['works', 4, 4], 1: ['glass'], 2: ['black'], 3: ['hide', 200, 400], 4: ['mat', 2, 3], 5: ['metal'], 6: ['accent', 200, 400], 7: ['ribs', 100, 100], 8: ['dash', 1, 1], 10: ['carbon', 30, 30], 11: ['paint', 30, 30], 12: ['signal'], 13: ['brake'], 14: ['lamp'], 15: ['mirror'], 16: ['caliper'], 17: ['disc', 20, 10], 18: ['tyre', 16, 16], 19: ['tread', 1, 4], 20: ['rim'], 21: ['rimDark'], 28: ['hide', 200, 400] };
/** Logos, what nobody ever sees, and wipers: nobody in it has to look out. */
const DROP = /License|Emblem|WheelFront|WheelRearR|Pedal|Engine|InteriorSteeringHandle|Wiper/;
/** How many millimetres a surface may move, near and for everybody else, and the share of its triangles that stays anyway: what mirrors needs more than its shape says. */
const KEEP = [[/Under|Axles|InteriorFloor$|HoodInterior02/, [4, 14]], [/Rim$|^Tire$|Disc/, [0.9, 5]], [/BrakePad/, [1.5, 9]], [/BodyPillars/, [1, 2.5], [0.75, 0.36]], [/BodyHood$|BodyRearPanelsColor1/, [0.8, 2.5], [0.62, 0.2]], [/BodyPanelsColor2|BodyDoor.Color/, [0.8, 2.5], [0.42, 0.12]], [/HoodInterior|Gasket/, [1.5, 7]], [/Interior/, [1.6, 11]], [/Window$|Windows|window$|Windshield$|RoofPanel|Topgrill|Mirror$/, [0.8, 3], [0.42, 0.13]], [/./, [0.9, 3]]];
/** The plates: which parts they are made of, and where these are cut, in metres (x to the left, y up, z ahead). */
const side = (x) => (x > 0 ? 'L' : 'R'), PLATES = [
  [/BodyDoorL|InteriorDoorL/, {}, () => 'doorL'], [/BodyDoorR|InteriorDoorR/, {}, () => 'doorR'],
  [/BodyHood|Headlights/, { x: [-0.5, 0.5], z: [1.75] }, (x, _, z) => `${z > 1.75 ? 'nose' : 'hood'}${Math.abs(x) < 0.5 ? 'M' : side(x)}`],
  [/BodyWindshield/, {}, () => 'screen'], [/BodyRoofPanel/, { z: [-0.08] }, (_x, _y, z) => (z > -0.08 ? 'roofF' : 'roofB')],
  [/BodyPillars/, { x: [0], z: [0.3] }, (x, _, z) => `${z > 0.3 ? 'postF' : 'postB'}${side(x)}`],
  [/BodyRearwindow|InteriorRearHatch/, {}, () => 'hatch'], [/Taillight|Turnsignals|InteriorRearPanels/, {}, () => 'tailM'],
  [/BodyRearPanelsColor1|BodyWindowsRearSides/, { x: [-0.62, 0.62], z: [-1.25] }, (x, _, z) => (Math.abs(x) < 0.62 ? 'tailM' : `${z < -1.25 ? 'tail' : 'hip'}${side(x)}`)],
  [/BodyPanelsColor2/, { x: [0], z: [1.02, -1.0] }, (x, _, z) => `${z > 1.02 ? 'chin' : z < -1 ? 'heel' : 'sill'}${side(x)}`],
  [/InteriorSeats/, { x: [0], z: [-0.12] }, (x, _, z) => `seat${z > -0.12 ? 'F' : 'B'}${side(x)}`], [/Dash|Steering/, {}, () => 'dash'], [/InteriorCage|InteriorPillar/, {}, () => 'cage'],
  [/Wheel|Tire/, {}, () => 'wheel'], [/./, { z: [0.95, -0.55] }, (_x, _y, z) => (z > 0.95 ? 'floorF' : z < -0.55 ? 'floorB' : 'floorM')],
];
/** Where the wheels stand, and where the sign is on the roof. */
const AXLES = { x: 0.983, y: 0.384, front: 1.485, back: -1.314 }, SIGN = { y: 1.155, z: -0.2 };

// --- reading
const b = readFileSync(FILE), head = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + head).toString()), bin = b.subarray(28 + head);
function get(i) {
  const a = j.accessors[i], v = j.bufferViews[a.bufferView], wide = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type], [bytes, read] = { 5126: [4, 'readFloatLE'], 5125: [4, 'readUInt32LE'], 5123: [2, 'readUInt16LE'] }[a.componentType], step = v.byteStride ?? bytes * wide, from = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), out = new Float64Array(a.count * wide);
  for (let k = 0; k < a.count; k++) for (let c = 0; c < wide; c++) out[k * wide + c] = bin[read](from + k * step + c * bytes);
  return out;
}
const times = (a, c) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + (i % 4)] * c[Math.floor(i / 4) * 4 + k], 0));
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function matrixOf({ matrix, translation: t = [0, 0, 0], rotation: [x, y, z, w] = [0, 0, 0, 1], scale: s = [1, 1, 1] }) {
  if (matrix) return matrix;
  return [(1 - 2 * (y * y + z * z)) * s[0], 2 * (x * y + z * w) * s[0], 2 * (x * z - y * w) * s[0], 0, 2 * (x * y - z * w) * s[1], (1 - 2 * (x * x + z * z)) * s[1], 2 * (y * z + x * w) * s[1], 0, 2 * (x * z + y * w) * s[2], 2 * (y * z - x * w) * s[2], (1 - 2 * (x * x + y * y)) * s[2], 0, ...t, 1];
}
/** A grey picture of the model: how much of the sky each place sees. */
function shadeOf(index) {
  const v = j.bufferViews[j.images[index].bufferView], d = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); let o = 8, w = 0, h = 0, depth = 8, type = 0, palette = null; const data = [];
  while (o < d.length) { const n = d.readUInt32BE(o), name = d.toString('latin1', o + 4, o + 8), body = d.subarray(o + 8, o + 8 + n); if (name === 'IHDR') { w = body.readUInt32BE(0); h = body.readUInt32BE(4); depth = body[8]; type = body[9]; } if (name === 'PLTE') palette = body; if (name === 'IDAT') data.push(body); o += 12 + n; }
  if (depth !== 8) throw new Error(`picture with ${depth} bits`);
  const wide = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type], raw = inflateSync(Buffer.concat(data)), row = w * wide, px = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) { const f = raw[y * (row + 1)]; for (let x = 0; x < row; x++) { const a = x >= wide ? px[y * row + x - wide] : 0, c = y ? px[(y - 1) * row + x] : 0, e = x >= wide && y ? px[(y - 1) * row + x - wide] : 0, p = a + c - e, near = Math.abs(p - a) <= Math.abs(p - c) && Math.abs(p - a) <= Math.abs(p - e) ? a : Math.abs(p - c) <= Math.abs(p - e) ? c : e; px[y * row + x] = raw[y * (row + 1) + 1 + x] + [0, a, c, (a + c) >> 1, near][f]; } }
  // the brightest of the places around it: in the picture black lies between the pieces
  return (u, t) => { let best = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = Math.min(w - 1, Math.max(0, Math.round(u * w) + dx)), y = Math.min(h - 1, Math.max(0, Math.round(t * h) + dy)), g = px[y * row + x * wide]; best = Math.max(best, palette ? palette[g * 3] : g); } return best; };
}
const shade = shadeOf(j.textures[j.materials[0].occlusionTexture.index].source), parts = [];
(function walk(i, above, over) {
  const e = j.nodes[i], own = e.name ?? 'Tire', name = over === 'WheelRearL' ? own : own, m = times(above, matrixOf(e)); let inside = over;
  if (/^Wheel(Front|Rear)[LR]$/.test(own)) { if (own !== 'WheelRearL') return; inside = own; }
  // the wheel stays in a space of its own, its axle along x, and is put where it stands by the game
  const at = own === 'WheelRearL' ? ONE : m;
  if (e.mesh !== undefined && !DROP.test(name)) for (const p of j.meshes[e.mesh].primitives) {
    const P = get(p.attributes.POSITION), N = get(p.attributes.NORMAL), U = p.attributes.TEXCOORD_0 === undefined ? null : get(p.attributes.TEXCOORD_0), S = p.attributes.TEXCOORD_1 === undefined ? null : get(p.attributes.TEXCOORD_1), [kind, ru = 1, rv = 1] = MATS[p.material], n = P.length / 3, place = new Float32Array(n * 3), light = new Float32Array(n * 3), uv = new Float32Array(n * 2), sky = new Uint8Array(n).fill(255);
    for (let k = 0; k < n; k++) {
      for (let c = 0; c < 3; c++) { place[k * 3 + c] = at[c] * P[k * 3] + at[4 + c] * P[k * 3 + 1] + at[8 + c] * P[k * 3 + 2] + at[12 + c]; light[k * 3 + c] = at[c] * N[k * 3] + at[4 + c] * N[k * 3 + 1] + at[8 + c] * N[k * 3 + 2]; }
      if (U) { uv[k * 2] = U[k * 2] * ru; uv[k * 2 + 1] = U[k * 2 + 1] * rv; } if (S && kind !== 'paint' && kind !== 'carbon' && kind !== 'glass') sky[k] = shade(S[k * 2], S[k * 2 + 1]);
    }
    parts.push({ name: inside === 'WheelRearL' && own === 'Tire' ? 'Tire' : own, kind: KIND[kind], place, light, uv, sky, tris: Uint32Array.from(get(p.indices)) });
  }
  for (const c of e.children ?? []) walk(c, at, inside);
})(j.scenes[j.scene ?? 0].nodes[0], ONE, '');

// --- cutting down and cutting up
/** How far the corners and the middles of a part are from its thinner surface, in millimetres: what 99 of 100 keep within, and the worst. */
function off(p, tris, enough = 0) {
  const P = p.place, cell = 0.04, grid = new Map(), key = (x, y, z) => x + y * 1000 + z * 1e6, at = (v) => Math.floor(v / cell) + 500, corner = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], sub = (a, c) => [a[0] - c[0], a[1] - c[1], a[2] - c[2]], dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2], faces = [];
  for (let i = 0; i < tris.length; i += 3) { const f = [corner(tris[i]), corner(tris[i + 1]), corner(tris[i + 2])], n = faces.push(f) - 1, [lo, hi] = [Math.min, Math.max].map((m) => [0, 1, 2].map((c) => at(m(f[0][c], f[1][c], f[2][c])))); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = key(x, y, z); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(n); } }
  const line = (q, a, c) => { const w = sub(c, a), k = Math.max(0, Math.min(1, dot(sub(q, a), w) / (dot(w, w) || 1))); return Math.hypot(...sub(q, a.map((v, i) => v + w[i] * k))); };
  const far = (q, [a, c, d]) => { const u = sub(c, a), v = sub(d, a), w = sub(q, a), uu = dot(u, u), uv = dot(u, v), vv = dot(v, v), wu = dot(w, u), wv = dot(w, v), e = uu * vv - uv * uv, s1 = (wu * vv - wv * uv) / e, t1 = (wv * uu - wu * uv) / e; if (e > 1e-18 && s1 >= 0 && t1 >= 0 && s1 + t1 <= 1) return Math.hypot(...w.map((x, i) => x - u[i] * s1 - v[i] * t1)); return Math.min(line(q, a, c), line(q, c, d), line(q, d, a)); };
  const all = [], ask = (q) => { let best = 1; const [x, y, z] = q.map(at), cells = (i, k, m) => { for (const n of grid.get(key(x + i, y + k, z + m)) ?? []) best = Math.min(best, far(q, faces[n])); }; cells(0, 0, 0); if (best * 1000 > enough) for (let i = -1; i < 2; i++) for (let k = -1; k < 2; k++) for (let m = -1; m < 2; m++) if (i || k || m) cells(i, k, m); all.push(best * 1000); };
  for (let i = 0; i < p.tris.length; i += 3) { const f = [corner(p.tris[i]), corner(p.tris[i + 1]), corner(p.tris[i + 2])]; f.forEach(ask); ask([0, 1, 2].map((c) => (f[0][c] + f[1][c] + f[2][c]) / 3)); }
  all.sort((a, c) => a - c); return [all[Math.floor(all.length * 0.99)], all.at(-1)];
}
const cut = (p, share) => {
  const most = Math.max(4, Math.round((p.tris.length / 3) * share)) * 3; if (p.tris.length <= most) return p.tris;
  const n = p.place.length / 3, look = new Float32Array(n * 5); for (let i = 0; i < n; i++) look.set([p.light[i * 3], p.light[i * 3 + 1], p.light[i * 3 + 2], p.uv[i * 2] / 64, p.uv[i * 2 + 1] / 64], i * 5);
  return tool.simplifyWithAttributes(p.tris, p.place, 3, look, 5, [0.35, 0.35, 0.35, 0.02, 0.02], null, most, 1, ['Prune', 'Permissive'])[0];
};
/** As few triangles as keep the surface within its limit. */
const thin = (p, which) => {
  const [, mm, share = 0] = KEEP.find(([is]) => is.test(p.name)).map((v) => (Array.isArray(v) ? v[which] : v)); let low = share, high = 1, best = p.tris;
  for (let i = 0; i < 9; i++) { const mid = i ? (low + high) / 2 : Math.max(share, 0.02), t = cut(p, mid), [most, worst] = off(p, t, mm); if (most <= mm && worst <= mm * 2.5) { best = t; if (!i) break; high = mid; } else low = mid; }
  if (LOOK) console.log(p.name.padEnd(26), ['near', 'mid '][which], String(p.tris.length / 3).padStart(6), '->', String(best.length / 3).padStart(6), off(p, best).map((v) => v.toFixed(1)).join(' / '), 'mm'); return best;
};
const between = (a, c, k) => a.map((v, i) => v + (c[i] - v) * k);
const half = (face, axis, at, way) => face.flatMap((c, i) => { const a = face[(i + face.length - 1) % face.length], da = (a[axis] - at) * way, dc = (c[axis] - at) * way; return [...(da * dc < 0 ? [between(a, c, da / (da - dc))] : []), ...(dc >= 0 ? [c] : [])]; });
const plateOf = (name) => PLATES.find(([is]) => is.test(name));
/** All triangles of one level: corners of [place, normal, picture, sky], each list with its plate and its kind. */
function level(which, except) {
  const out = [];
  for (const p of parts) {
    if (except?.test(p.name)) continue;
    const tris = thin(p, which), [, cuts, plate] = plateOf(p.name), corner = (i) => [...p.place.subarray(i * 3, i * 3 + 3), ...p.light.subarray(i * 3, i * 3 + 3), p.uv[i * 2], p.uv[i * 2 + 1], p.sky[i]], sets = new Map();
    for (let i = 0; i < tris.length; i += 3) {
      let faces = [[corner(tris[i]), corner(tris[i + 1]), corner(tris[i + 2])]];
      for (const [axis, list] of [[0, cuts.x ?? []], [2, cuts.z ?? []]]) for (const at of list) faces = faces.flatMap((f) => (f.some((c) => c[axis] < at - 1e-5) && f.some((c) => c[axis] > at + 1e-5) ? [half(f, axis, at, -1), half(f, axis, at, 1)] : [f]));
      for (const f of faces) { if (f.length < 3) continue; const mid = [0, 1, 2].map((c) => f.reduce((s, e) => s + e[c], 0) / f.length), key = plate(...mid); if (!sets.has(key)) sets.set(key, []); for (let k = 2; k < f.length; k++) sets.get(key).push(f[0], f[k - 1], f[k]); }
    }
    for (const [key, corners] of sets) out.push({ plate: key, kind: p.kind, corners });
  }
  return out;
}

// --- light in the gaps of the body: along the open edges of its panels
function loops(name) {
  const p = parts.find((e) => e.name === name), at = new Map(), id = [], P = [], N = []; for (let i = 0; i < p.place.length / 3; i++) { const q = [...p.place.subarray(i * 3, i * 3 + 3)], k = q.map((v) => Math.round(v * 2e3)).join(); if (!at.has(k)) { at.set(k, P.length); P.push(q); N.push([0, 0, 0]); } const n = at.get(k); id.push(n); for (let c = 0; c < 3; c++) N[n][c] += p.light[i * 3 + c]; }
  const edges = new Map(); for (let i = 0; i < p.tris.length; i += 3) for (let c = 0; c < 3; c++) { const a = id[p.tris[i + c]], d = id[p.tris[i + ((c + 1) % 3)]]; if (a === d) continue; const k = a < d ? `${a},${d}` : `${d},${a}`; edges.set(k, edges.has(k) ? null : [a, d]); }
  const next = new Map(), all = []; for (const e of edges.values()) if (e) for (const [a, d] of [e, [e[1], e[0]]]) next.set(a, [...(next.get(a) ?? []), d]);
  const used = new Set(); for (const from of next.keys()) { if (used.has(from)) continue; const line = [from]; used.add(from); for (let here = from; ;) { const to = next.get(here).find((n) => !used.has(n)); if (to === undefined) break; used.add(to); line.push(to); here = to; } if (next.get(line.at(-1)).includes(from)) line.push(from); all.push(line.map((i) => { const l = Math.hypot(...N[i]) || 1; return { p: P[i], n: N[i].map((v) => v / l) }; })); }
  const long = (l) => l.reduce((s, e, i) => s + (i ? Math.hypot(...e.p.map((v, c) => v - l[i - 1].p[c])) : 0), 0); return all.map((l) => ({ line: l, long: long(l) })).filter((l) => l.long > 0.5).sort((a, c) => c.long - a.long);
}
/** Fewer points, and nowhere further from the line than `off` metres. */
function fewer(line, off) { if (line.length < 3) return line; const a = line[0].p, d = line.at(-1).p, way = d.map((v, c) => v - a[c]), l2 = way.reduce((s, v) => s + v * v, 0); let worst = 0, at = 0; for (let i = 1; i < line.length - 1; i++) { const q = line[i].p.map((v, c) => v - a[c]), k = l2 ? Math.max(0, Math.min(1, q.reduce((s, v, c) => s + v * way[c], 0) / l2)) : 0, e = Math.hypot(...q.map((v, c) => v - way[c] * k)); if (e > worst) { worst = e; at = i; } } return worst > off ? [...fewer(line.slice(0, at + 1), off), ...fewer(line.slice(at), off).slice(1)] : [line[0], line.at(-1)]; }
/** A ribbon: its corners lie on the line, and the game makes it as wide as it has to be. The picture place says where the line goes on, the fourth number which side it is and how far along, in centimetres. */
function ribbon(out, line, plate, lift = 0.0015) {
  let far = 0; for (let i = 1; i < line.length; i++) {
    const [a, c] = [line[i - 1], line[i]], way = c.p.map((v, k) => v - a.p[k]), l = Math.hypot(...way); if (l < 1e-5) continue; const t = way.map((v) => v / l), key = plate(...a.p.map((v, k) => (v + c.p[k]) / 2)), set = (out[key] ??= []);
    const at = (e, s, d) => ({ p: e.p.map((v, k) => v + e.n[k] * lift), n: e.n, t, s, d: Math.round(d * 100) }), q = [at(a, 0, far), at(c, 0, far + l), at(c, 1, far + l), at(a, 1, far)]; set.push(q[0], q[1], q[2], q[0], q[2], q[3]); far += l;
  }
}
const ring = (r, x, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const a = (i / n) * Math.PI * 2; return { p: [x, Math.sin(a) * r, Math.cos(a) * r], n: [1, 0, 0] }; });
function lines(off) {
  const out = {}, of = (name) => plateOf(name)[2];
  for (const name of ['BodyDoorLColor1', 'BodyDoorRColor1', 'BodyHood', 'BodyRoofPanel', 'BodyHoodTopgrill']) for (const { line } of loops(name).slice(0, 1)) ribbon(out, fewer(line, off), of(name));
  for (const { line } of loops('BodyRearPanelsColor1').slice(0, 1)) ribbon(out, fewer(line, off), of('BodyRearPanelsColor1'));
  for (const x of [1, -1]) ribbon(out, [1.0, 0.5, 0, -0.5, -0.95].map((z) => ({ p: [x * 1.0, 0.118, z], n: [x * 0.5, -0.86, 0] })), of('BodyPanelsColor2'), 0.004);
  ribbon(out, ring(0.302, 0.142), () => 'wheel', 0); ribbon(out, ring(0.2, -0.085, 28), () => 'wheel', 0); return out;
}
/** What the model does not have: a slim pod on the roof out of which the sign shines. A row of cuts with round edges. */
function pod(out) {
  const n = 14, cuts = [[-1, 0.02], [-0.97, 0.55], [-0.86, 0.9], [-0.4, 1], [0.4, 1], [0.86, 0.9], [0.97, 0.55], [1, 0.02]].map(([x, s]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), q = (v) => Math.sign(v) * Math.abs(v) ** 0.7; return [x * 0.43, SIGN.y + 0.012 + q(d) * 0.026 * s, SIGN.z + q(c) * 0.1 * s]; })), list = [];
  for (let k = 1; k < cuts.length; k++) for (let i = 0; i < n; i++) { const a = cuts[k - 1][i], c = cuts[k][i], d = cuts[k][(i + 1) % n], e = cuts[k - 1][(i + 1) % n]; for (const p of [a, d, c, a, e, d]) { const l = [p[0] * 0.15, (p[1] - SIGN.y - 0.012) / 0.0007, (p[2] - SIGN.z) / 0.01]; const m = Math.hypot(...l) || 1; list.push([...p, ...l.map((v) => v / m), p[0], p[2] - SIGN.z, 255]); } }
  out.push({ plate: 'sign', kind: KIND.pod, corners: list });
}

/** The two openings at the lower edge of the front. What the model has behind them are crumpled leftovers, so they go, and each gets a clean intake: walls that run back, and a grille, which has a 10 in its picture place. */
const INTAKE = { from: 0.395, to: 0.616, mid: [0.505, 0.188], deep: 0.05 };
for (const p of parts.filter((e) => /^BodyHood(Under|Interior01)$/.test(e.name))) { p.tris = p.tris.filter((_, i) => { const t = i - (i % 3), at = (c) => (p.place[p.tris[t] * 3 + c] + p.place[p.tris[t + 1] * 3 + c] + p.place[p.tris[t + 2] * 3 + c]) / 3; return !(Math.abs(at(0)) > 0.37 && Math.abs(at(0)) < 0.66 && at(1) < 0.3 && at(2) > 1.95); }); }
function intakes(out, off) {
  const arch = loops('BodyHood')[0].line.filter(({ p: [x, y, z] }) => x > INTAKE.from && x < INTAKE.to && y < 0.3 && z > 1.95).sort((a, c) => a.p[0] - c.p[0]), [a, d] = [arch[0].p, arch.at(-1).p], edge = [...fewer(arch, off).map((e) => e.p), between([d[0], 0.134, d[2]], [a[0], 0.134, a[2]], 0.25), between([d[0], 0.134, d[2]], [a[0], 0.134, a[2]], 0.8)], [mx, my] = INTAKE.mid;
  const back = edge.map(([x, y, z]) => [mx + (x - mx) * 0.86, my + (y - my) * 0.86, z - INTAKE.deep]), heart = [mx, my, back.reduce((s, q) => s + q[2], 0) / back.length], walls = [], grille = [];
  for (const side of [1, -1]) {
    const put = (to, tri, ahead, uv) => { const q = tri.map(([x, y, z]) => [x * side, y, z]), [u, v] = [1, 2].map((i) => q[i].map((w, c) => w - q[0][c])), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, way = ahead(n) ? 1 : -1, row = (i) => [...q[i], ...n.map((w) => (w / l) * way), ...uv[i], 255]; to.push(row(0), row(way > 0 ? 1 : 2), row(way > 0 ? 2 : 1)); };
    edge.forEach((e, i) => {
      const k = (i + 1) % edge.length, inward = (n) => n[0] * (mx * side - e[0] * side) + n[1] * (my - e[1]) > 0; put(walls, [e, edge[k], back[k]], inward, [[0, 0], [0, 0], [0, 0]]); put(walls, [e, back[k], back[i]], inward, [[0, 0], [0, 0], [0, 0]]);
      put(grille, [heart, back[i], back[k]], (n) => n[2] > 0, [[0, 10], [1, 10], [1, 10]]);
    });
  }
  out.push({ plate: 'floorF', kind: KIND.works, corners: walls }, { plate: 'floorF', kind: KIND.black, corners: grille });
}

// --- writing
const names = [], plateNo = (name) => { let i = names.indexOf(name); if (i < 0) i = names.push(name) - 1; return i; }, boxes = new Map();
const oct = ([x, y, z]) => { const s = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1; let u = x / s, v = y / s; if (z < 0) [u, v] = [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)]; return [Math.round(u * 2047), Math.round(v * 2047)]; };
/** The corners of a level, those that are alike only once and in the order in which they are first asked for: eleven numbers each. */
function pack(sets, light) {
  const seen = new Map(), rows = [], solid = [], clear = [], add = (to, row) => { const k = row.join(); let i = seen.get(k); if (i === undefined) { seen.set(k, (i = rows.length)); rows.push(row); } to.push(i); };
  const grow = (plate, p) => { const q = boxes.get(plate) ?? boxes.set(plate, [[9, 9, 9], [-9, -9, -9]]).get(plate); for (let c = 0; c < 3; c++) { q[0][c] = Math.min(q[0][c], p[c]); q[1][c] = Math.max(q[1][c], p[c]); } };
  for (const { plate, kind, corners } of sets) for (const c of corners) { grow(plate, c); add(kind === KIND.glass ? clear : solid, [...c.slice(0, 3).map((v) => Math.round(v * 1e4)), plateNo(plate), kind, ...oct(c.slice(3, 6)), Math.round(c[6] * 64), Math.round(c[7] * 64), Math.round(c[8]), 0]); }
  for (const [plate, list] of Object.entries(light)) for (const { p, n, t, s, d } of list) add(solid, [...p.map((v) => Math.round(v * 1e4)), plateNo(plate), KIND.line, ...oct(n), ...oct(t), s * 255, d]);
  // triangles that have shrunk to nothing
  const clean = (l) => { const o = []; for (let i = 0; i < l.length; i += 3) if (l[i] !== l[i + 1] && l[i + 1] !== l[i + 2] && l[i] !== l[i + 2]) o.push(l[i], l[i + 1], l[i + 2]); return o; };
  const index = [...clean(solid), ...clean(clear)], order = new Map(), put = []; for (const i of index) if (!order.has(i)) { order.set(i, put.length); put.push(rows[i]); }
  return { rows: put, index: index.map((i) => order.get(i)), solid: clean(solid).length };
}
/** Number by number, each as what it is more than the one before; a triangle says how far back its corners are. Both pack much better. */
function file(name, levels) {
  const info = { plates: names, boxes: names.map((n) => boxes.get(n).map((v) => v.map((c) => +c.toFixed(4)))), axles: AXLES, sign: SIGN, levels: levels.map(({ name: n, pack: p }) => ({ name: n, corners: p.rows.length, index: p.index.length, solid: p.solid })) }, text = Buffer.from(JSON.stringify(info)), chunks = [];
  for (const { pack: { rows, index } } of levels) {
    for (let c = 0; c < 11; c++) { const a = new Int16Array(rows.length); let last = 0; rows.forEach((r, i) => { a[i] = r[c] - last; last = r[c]; }); chunks.push(Buffer.from(a.buffer)); }
    const a = new Uint16Array(index.length); let top = 0; index.forEach((v, i) => { a[i] = top - v; if (v === top) top++; }); if (rows.length > 65535) throw new Error(`${name}: ${rows.length} corners`); chunks.push(Buffer.from(a.buffer));
  }
  const size = Buffer.alloc(4); size.writeUInt32LE(text.length + (text.length % 2)); const all = Buffer.concat([size, text, Buffer.alloc(text.length % 2, 32), ...chunks]), zip = gzipSync(all, { level: 9 }); mkdirSync(OUT, { recursive: true }); writeFileSync(new URL(`${name}.bin`, OUT), zip); console.log(name, all.length, 'bytes, packed', zip.length);
}
const near = level(0), mid = level(1, /Steering|Floormats|Handle|InteriorDoor.0[3-6]|BrakePad|BrakeDisc/); pod(near); pod(mid); intakes(near, 0.0012); intakes(mid, 0.006);
const packed = [pack(near, lines(0.0008)), pack(mid, lines(0.005))];
for (const [i, p] of packed.entries()) console.log(['near', 'mid'][i], p.index.length / 3, 'triangles', p.rows.length, 'corners', 'glass', (p.index.length - p.solid) / 3);
file('taxi', [{ name: 'mid', pack: packed[1] }]); file('taxi-near', [{ name: 'near', pack: packed[0] }]);
for (const [i, n] of names.entries()) { const [lo, hi] = boxes.get(n); console.log(String(i).padStart(2), n.padEnd(8), lo.map((v, c) => `${v.toFixed(2)}..${hi[c].toFixed(2)}`).join('  ')); }
if (LOOK) { mkdirSync(LOOK, { recursive: true }); writeFileSync(`${LOOK}/plates.json`, JSON.stringify({ names, near: { rows: packed[0].rows, index: packed[0].index }, mid: { rows: packed[1].rows, index: packed[1].index } })); }
