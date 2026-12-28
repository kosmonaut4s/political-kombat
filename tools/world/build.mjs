/**
 * Makes the pieces of Berlin from the official data of the city: `node tools/world/build.mjs`. What is missing is fetched into tools/world/.cache first.
 * Everything comes from gdi.berlin.de under dl-de/zero-2-0. See ASSET_REGISTER.md.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync, inflateRawSync } from 'node:zlib';
import { ShapeUtils, Vector2 } from 'three';
import { CALM, KIND, LAMP, LEVEL, NEON, pack, PROP, SIGN, SURF, TREE, WIDE } from '../../src/world/city/format.ts';
import { cache, CHUNK, draw, EAST, layers, lines, NORTH, points, Raster } from './picture.mjs';

const CELLS = 50;
const AREA = { x0: -1000, z0: -500, x1: 500, z1: 1250 }, EDGE = 60; // metres around it that are looked at as well
const out = fileURLToPath(new URL('../../public/assets/world/', import.meta.url));
/** Instead of these there is a model of our own: the Brandenburg Gate with its two houses and their colonnades. */
const REPLACED = new Set(['DEBE01YYK0001xqy', 'DEBE01YYK0000APP', 'DEBE01YYK00008CG', 'DEBE01YYK0001xjG', 'DEBE01YYK0001yVz']);
/** The memorial to the murdered Jews of Europe. Nothing shines or advertises in or around it. */
const MEMORIAL = { x0: -200, z0: 485, x1: 70, z1: 645 };
const toMemorial = (x, z) => Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1));
const QUIET = /botschaft|ministerium|bundes|landtag|abgeordnetenhaus|bundesrat|\bdom\b|kirche|kathedrale|gedenk|denkmal|synagoge|vertretung/i;

// ------------------------------------------------------------------ sources
const LAYERS = {
  strassenbefahrung: ['cm_fahrbahn', 'cl_gehweg', 'ce_gruenflaeche', 'ci_oeffentlicher_platz', 'ch_radweg', 'ck_parkflaeche', 'cf_trennstreifen', 'by_gehwegueberfahrt', 'as_mast', 'at_mast_lsa', 'av_poller', 'bj_sitzbank', 'ag_werbesaeule', 'am_fahnenmast'],
  baumbestand: ['strassenbaeume', 'anlagenbaeume'], beleuchtung: ['beleuchtung'], gewaesserkarte: ['e_gew_gewaesser_fl', 'gew_becken'], gruenanlagen: ['gruenanlagen'], detailnetz: ['b_bauwerke', 'c_strassenabschnitte'], ua_flaechennutzung: ['c_reale_nutzung_2021'],
};
async function get(url, file) {
  if (existsSync(cache + file)) return;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  writeFileSync(cache + file, Buffer.from(await r.arrayBuffer())); console.log('geholt', file);
}
const tiles = (step, name) => { const l = []; for (let e = Math.floor((EAST + AREA.x0 - EDGE) / 1000 / step) * step; e * 1000 < EAST + AREA.x1 + EDGE; e += step) for (let n = Math.floor((NORTH - AREA.z1 - EDGE) / 1000 / step) * step; n * 1000 < NORTH - AREA.z0 + EDGE; n += step) l.push(name(e, n)); return l; };
const houses = tiles(1, (e, n) => `LoD2_${e}_${n}.zip`), grounds = tiles(2, (e, n) => `DGM1_${e}_${n}.zip`);
async function fetchAll() {
  mkdirSync(`${cache}wfs`, { recursive: true });
  const box = [EAST + AREA.x0 - 100, NORTH - AREA.z1 - 100, EAST + AREA.x1 + 100, NORTH - AREA.z0 + 100].join(','), crs = 'urn:ogc:def:crs:EPSG::25833', jobs = [];
  for (const f of houses) jobs.push([`https://gdi.berlin.de/data/a_lod2/atom/${f}`, f]);
  for (const f of grounds) jobs.push([`https://gdi.berlin.de/data/dgm1/atom/${f}`, f]);
  for (const [service, names] of Object.entries(LAYERS)) for (const n of names) jobs.push([`https://gdi.berlin.de/services/wfs/${service}?service=WFS&version=2.0.0&request=GetFeature&typeNames=${service}:${n}&bbox=${box},${crs}&srsName=${crs}&outputFormat=application/json`, `wfs/${n}.json`]);
  await Promise.all(Array.from({ length: 5 }, async () => { for (let j; (j = jobs.pop());) await get(...j); }));
}
/** The only file in a zip archive. */
function unzip(name) {
  const b = readFileSync(cache + name); let e = b.length - 22; while (b.readUInt32LE(e) !== 0x06054b50) e--;
  const c = b.readUInt32LE(e + 16), size = b.readUInt32LE(c + 20), l = b.readUInt32LE(c + 42), from = l + 30 + b.readUInt16LE(l + 26) + b.readUInt16LE(l + 28);
  return inflateRawSync(b.subarray(from, from + size));
}
// ------------------------------------------------------------------ outlines
/** Lines between what is above and below zero in a picture, put together to chains. */
function contours(a, w, h, x0, z0, size) {
  const next = new Map(), key = (p) => `${Math.round(p[0] * 1000)},${Math.round(p[1] * 1000)}`, at = (i, j) => a[j * w + i];
  const cut = (i, j, k, l) => { const u = at(i, j), v = at(k, l), t = u / (u - v); return [x0 + (i + (k - i) * t) * size, z0 + (j + (l - j) * t) * size]; };
  for (let j = 0; j + 1 < h; j++) for (let i = 0; i + 1 < w; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], s = c.map(([p, q]) => at(p, q) > 0), ins = [], outs = [];
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; if (s[k] !== s[n]) (s[k] ? outs : ins).push(cut(...c[k], ...c[n])); }
    ins.forEach((p, k) => next.set(key(p), [p, outs[k]]));
  }
  const chains = [], ends = new Set([...next.values()].map(([, q]) => key(q)));
  for (const begin of [...[...next.keys()].filter((k) => !ends.has(k)), ...next.keys()]) {
    let k = begin; const chain = [];
    while (next.has(k)) { const [p, q] = next.get(k); next.delete(k); if (!chain.length) chain.push(p); chain.push(q); k = key(q); }
    if (chain.length > 1) chains.push(chain);
  }
  return chains;
}
/** Leaves out corners that lie closer than `most` to the line without them. */
function simple(l, most) {
  if (l.length < 3) return l;
  const [ax, az] = l[0], [bx, bz] = l.at(-1), len = Math.hypot(bx - ax, bz - az);
  let far = 0, k = 0;
  for (let i = 1; i < l.length - 1; i++) { const [x, z] = l[i], d = len < 1e-6 ? Math.hypot(x - ax, z - az) : Math.abs((x - ax) * (bz - az) - (z - az) * (bx - ax)) / len; if (d > far) { far = d; k = i; } }
  return far <= most ? [l[0], l.at(-1)] : [...simple(l.slice(0, k + 1), most).slice(0, -1), ...simple(l.slice(k), most)];
}

// ------------------------------------------------------------------ small things
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const random = (seed) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const cm = (v) => Math.round(v * 100), wide = (v) => Math.round(v * WIDE), chunkOf = (v) => Math.floor(v / CHUNK);
const ringArea = (r) => { let a = 0; for (let i = 0, k = r.length - 1; i < r.length; k = i++) a += r[k][0] * r[i][1] - r[i][0] * r[k][1]; return a / 2; };
const around = (r) => { let l = 0; for (let i = 0, k = r.length - 1; i < r.length; k = i++) l += Math.hypot(r[i][0] - r[k][0], r[i][1] - r[k][1]); return l; };
/** One ring out of an outline and the holes in it, joined by a cut of no width. */
function keyhole([outer, ...holes]) {
  let ring = outer.slice(); if (ringArea(ring) < 0) ring.reverse();
  for (const h of holes) {
    const hole = ringArea(h) > 0 ? h.slice().reverse() : h.slice(); let best = Infinity, a = 0, b = 0;
    ring.forEach((p, i) => hole.forEach((q, k) => { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < best) { best = d; a = i; b = k; } }));
    ring = [...ring.slice(0, a + 1), ...hole.slice(b), ...hole.slice(0, b + 1), ...ring.slice(a)];
  }
  return ring;
}
class List { constructor(T) { this.T = T; this.a = []; } put(...v) { for (const x of v) this.a.push(x); return this; } done() { const o = this.T.from(this.a), k = o.findIndex((v, i) => v !== this.a[i]); if (k >= 0) throw new Error(`${this.a[k]} passt nicht in ${this.T.name}`); return o; } }

// ------------------------------------------------------------------ buildings
const SURFACE = /<bldg:(Wall|Roof|Ground|OuterFloor|OuterCeiling|Closure)Surface[\s\S]*?<\/bldg:\1Surface>/g, POLYGON = /<gml:Polygon[\s\S]*?<\/gml:Polygon>/g, POS = /<gml:posList[^>]*>([^<]*)</g;
function kindOf(code, x, z) {
  const f = Number(code.slice(-4));
  if (code === '51009_1750') return toMemorial(x, z) === 0 ? KIND.memorial : KIND.other;
  if (code === '51009_1610') return KIND.canopy;
  if (!code.startsWith('31001')) return KIND.other;
  if (f === 1110 || f === 1120 || f === 1130) return KIND.homeAndShop;
  if (f < 2000) return KIND.home;
  if (f < 2100 || f === 2310 || f === 2320) return KIND.commerce;
  if (f < 3000) return KIND.other;
  return f < 3020 || (f >= 3070 && f < 3080) ? KIND.state : KIND.culture;
}
/** The part of a polygon that lies above a height. */
function above(ring, y) {
  const o = [];
  ring.forEach((b, i) => { const a = ring.at(i - 1), up = b[1] >= y; if (a[1] >= y !== up) { const t = (y - a[1]) / (b[1] - a[1]); o.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]); } if (up) o.push(b); });
  return o;
}
/** Reads the buildings of a tile, each in the parts it is made of. */
function* readBuildings(file) {
  const text = unzip(file).toString('utf8');
  for (let at = text.indexOf('<bldg:Building '); at >= 0;) {
    const end = text.indexOf('</bldg:Building>', at), block = text.slice(at, end), id = block.match(/gml:id="([^"]*)"/)[1];
    at = text.indexOf('<bldg:Building ', end);
    const parts = block.split('<bldg:BuildingPart ').map((t) => {
      const s = { Wall: [], Roof: [], Ground: [] };
      for (const m of t.matchAll(SURFACE)) for (const [p] of m[0].matchAll(POLYGON)) {
        const rings = [...p.matchAll(POS)].map(([, l]) => { const v = l.trim().split(/\s+/).map(Number), r = []; for (let i = 0; i + 5 < v.length; i += 3) r.push([v[i] - EAST, v[i + 2] - LEVEL, NORTH - v[i + 1]]); return r; }).filter((r) => r.length > 2);
        if (rings.length) (s[m[1]] ?? s.Wall).push(rings);
      }
      return { code: t.match(/<bldg:function>([^<]*)</)?.[1], ...s };
    }).filter((p) => p.Ground.length && p.Roof.length);
    if (!parts.length) continue;
    const code = block.match(/<bldg:function>([^<]*)</)?.[1] ?? '', name = block.match(/<gml:name>([^<]*)</)?.[1] ?? '', all = parts.flatMap((p) => p.Ground.map((g) => g[0])).flat();
    const x = all.reduce((s, p) => s + p[0], 0) / all.length, z = all.reduce((s, p) => s + p[2], 0) / all.length;
    if (x < AREA.x0 || z < AREA.z0 || x >= AREA.x1 || z >= AREA.z1) continue;
    yield { id, code, name, x, z, parts, kind: kindOf(code, x, z) };
  }
}

// ------------------------------------------------------------------ everything together
const T0 = performance.now(), told = (s) => console.log(`${((performance.now() - T0) / 1000).toFixed(1)} s  ${s}`);
await fetchAll();
const relief = new Map(grounds.map((f) => {
  const b = unzip(f), h = new Float32Array(4e6); // 30 bytes a line, south to north and west to east
  if (b.length !== 12e7) throw new Error(`${f} ist anders aufgebaut als erwartet`);
  for (let i = 0, k = 23; i < 4e6; i++, k += 30) h[i] = (b[k] - 48) * 10 + (b[k + 1] - 48) + (b[k + 3] - 48) / 10 + (b[k + 4] - 48) / 100 - LEVEL;
  return [f.slice(5, -4), h];
}));
told(`${relief.size} Kacheln Gelände`);
const raw = (e, n) => relief.get(`${Math.floor(e / 2000) * 2}_${Math.floor(n / 2000) * 2}`)?.[(n % 2000) * 2000 + (e % 2000)] ?? 0;
const whole = new Raster(AREA.x0 - EDGE, AREA.z0 - EDGE, AREA.x1 - AREA.x0 + 2 * EDGE, AREA.z1 - AREA.z0 + 2 * EDGE, 1);
const { street, walk, river, decks } = layers();
const onStreet = whole.fill(whole.fill(whole.mask(), walk), street, 2), inWater = whole.fill(whole.mask(), river), onDeck = whole.fill(whole.mask(), decks);

/** Height of what somebody can stand on, for every metre: the ground, bridges between their ends, and next to water the height of its bank. */
const stand = new Float32Array(whole.w * whole.h), level = new Map();
{
  const { w, h } = whole, dry = whole.mask(), bridge = [];
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { stand[k] = raw(EAST + whole.x + i, NORTH - whole.z - j - 1); dry[k] = inWater[k] ? 0 : 1; if (inWater[k] && onDeck[k]) bridge.push(k); }
  const sorted = Array.from(stand.filter((_, k) => inWater[k] && !onDeck[k])).sort((a, b) => a - b); level.set('all', sorted[Math.floor(sorted.length / 2)]);
  const natural = stand.slice();
  for (let j = 2; j < h - 2; j++) for (let i = 2; i < w - 2; i++) { // a bank is as high as the ground behind it
    const k = j * w + i; if (!dry[k]) continue;
    let wet = false, top = natural[k]; for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const q = k + b * w + a; if (!dry[q]) wet = true; else top = Math.max(top, natural[q]); }
    if (wet) stand[k] = top;
  }
  const near = whole.nearest(dry, true).from; for (const k of bridge) stand[k] = stand[near[k]];
  const isBridge = whole.mask(); for (const k of bridge) isBridge[k] = 1;
  for (let n = 0; n < 3000; n++) for (const k of n % 2 ? bridge : bridge.toReversed()) { let s = 0, c = 0; for (const q of [k - 1, k + 1, k - w, k + w]) if (dry[q] || isBridge[q]) { s += stand[q]; c++; } if (c) stand[k] += (s / c - stand[k]) * 1.6; }
  const firm = dry.map((v, k) => (v || isBridge[k] ? 1 : 0)), { d, from } = whole.nearest(firm, true);
  for (let k = 0; k < stand.length; k++) if (!firm[k]) stand[k] = d[k] < 100 ? stand[from[k]] : level.get('all') - 1.5;
  told(`Boden, Wasser auf ${(level.get('all') + LEVEL).toFixed(2)} m über dem Meer, ${bridge.length} m² Brücken`);
}
/** The level of the pond or river that is here. */
const waterAt = (x, z) => { const l = []; for (let b = -8; b <= 8; b += 2) for (let a = -8; a <= 8; a += 2) { const px = x + a, pz = z + b; if (whole.at(inWater, px, pz) && !whole.at(onDeck, px, pz)) l.push(raw(Math.floor(EAST + px), Math.floor(NORTH - pz))); } l.sort((a, b) => a - b); return l.length ? l[Math.floor(l.length / 2)] : level.get('all'); };
const side = CHUNK / CELLS, node = (x, z) => (whole.at(stand, x - 0.5, z - 0.5) + whole.at(stand, x + 0.5, z - 0.5) + whole.at(stand, x - 0.5, z + 0.5) + whole.at(stand, x + 0.5, z + 0.5)) / 4;
/** Exactly as in Ground.height. */
function ground(x, z) {
  const i = Math.floor(x / side), j = Math.floor(z / side), a = x / side - i, b = z / side - j, ne = node((i + 1) * side, j * side), sw = node(i * side, (j + 1) * side);
  if (a + b <= 1) { const nw = node(i * side, j * side); return nw + (ne - nw) * a + (sw - nw) * b; }
  const se = node((i + 1) * side, (j + 1) * side); return se + (sw - se) * (1 - a) + (ne - se) * (1 - b);
}

const chunks = new Map();
for (let cz = chunkOf(AREA.z0); cz * CHUNK < AREA.z1; cz++) for (let cx = chunkOf(AREA.x0); cx * CHUNK < AREA.x1; cx++) chunks.set(`${cx}_${cz}`, {
  cx, cz, pos: new List(Int16Array), u: new List(Uint16Array), b: new List(Uint16Array), n: new List(Int8Array), idx: [], kind: new List(Uint8Array), code: new List(Uint16Array), base: new List(Int16Array), top: new List(Int16Array), seed: new List(Uint16Array),
  ring: new List(Int16Array), ringEnd: new List(Uint32Array), solidBase: new List(Int16Array), solidTop: new List(Int16Array), solidKind: new List(Uint8Array), trees: new List(Int16Array), lamps: new List(Int16Array), props: new List(Int16Array), signs: new List(Int16Array), skirts: new List(Int16Array), far: [], light: [],
});
const at = (x, z) => chunks.get(`${chunkOf(x)}_${chunkOf(z)}`);
function solid(ring, base, top, kind) {
  const xs = ring.map((p) => p[0]), zs = ring.map((p) => p[1]);
  for (let cx = chunkOf(Math.min(...xs)); cx <= chunkOf(Math.max(...xs)); cx++) for (let cz = chunkOf(Math.min(...zs)); cz <= chunkOf(Math.max(...zs)); cz++) {
    const c = chunks.get(`${cx}_${cz}`); if (!c) continue;
    for (const [x, z] of ring) c.ring.put(wide(x - (cx + 0.5) * CHUNK), wide(z - (cz + 0.5) * CHUNK));
    c.ringEnd.put(c.ring.a.length); c.solidBase.put(cm(base)); c.solidTop.put(cm(top)); c.solidKind.put(kind);
  }
}
let count = 0;
const originals = {};
function building({ id, code, name, x, z, parts, kind }) {
  if (REPLACED.has(id)) { originals[id] = parts; return; }
  const c = at(x, z), ox = c.cx * CHUNK, oz = c.cz * CHUNK, seed = hash(id), rnd = random(seed), n = c.kind.a.length, foot = Math.min(...parts.flatMap((p) => p.Ground.flatMap((g) => g[0].map((q) => q[1])))), high = Math.max(...parts.flatMap((p) => p.Roof.flatMap((g) => g[0].map((q) => q[1]))));
  count++; c.kind.put(kind); c.code.put(Number(code.slice(-4)) || 0); c.base.put(cm(foot)); c.top.put(cm(high)); c.seed.put(seed & 0xffff);
  const draw = (rings) => {
    const nor = [0, 0, 0], r = rings[0]; r.forEach((b, i) => { const a = r.at(i - 1); nor[0] += (a[1] - b[1]) * (a[2] + b[2]); nor[1] += (a[2] - b[2]) * (a[0] + b[0]); nor[2] += (a[0] - b[0]) * (a[1] + b[1]); });
    const l = Math.hypot(...nor); if (l < 0.02) return null; nor.forEach((v, i) => { nor[i] = v / l; });
    const flat = Math.abs(nor[1]) > 0.5, along = flat ? null : [nor[2] / Math.hypot(nor[0], nor[2]), -nor[0] / Math.hypot(nor[0], nor[2])], u = (p) => (flat ? 0 : p[0] * along[0] + p[2] * along[1]), least = Math.min(...r.map(u));
    const plane = (p) => (flat ? new Vector2(p[0], p[2]) : new Vector2(u(p), p[1])), first = c.pos.a.length / 3, every = rings.flat();
    for (const p of every) { c.pos.put(wide(p[0] - ox - CHUNK / 2), wide(p[1]), wide(p[2] - oz - CHUNK / 2)); c.u.put(cm(u(p) - least)); c.b.put(n); c.n.put(...nor.map((v) => Math.round(v * 127))); }
    for (const t of ShapeUtils.triangulateShape(rings[0].map(plane), rings.slice(1).map((h) => h.map(plane)))) {
      const [a, b, d] = t.map((i) => every[i]), e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], turn = (e[1] * f[2] - e[2] * f[1]) * nor[0] + (e[2] * f[0] - e[0] * f[2]) * nor[1] + (e[0] * f[1] - e[1] * f[0]) * nor[2];
      c.idx.push(first + t[0], first + t[turn > 0 ? 1 : 2], first + t[turn > 0 ? 2 : 1]);
    }
    return { nor, along, width: Math.max(...r.map(u)) - least, low: Math.min(...r.map((p) => p[1])), high: Math.max(...r.map((p) => p[1])), eaves: r.map((p) => p[1]).sort((a, b) => b - a)[Math.min(1, r.length - 1)], x: r.reduce((s, p) => s + p[0], 0) / r.length, z: r.reduce((s, p) => s + p[2], 0) / r.length };
  };
  const quiet = QUIET.test(name) || kind === KIND.state || kind === KIND.memorial || kind === KIND.canopy || kind === KIND.other || toMemorial(x, z) < 110;
  let band = rnd() < (kind === KIND.home ? 0.12 : 0.75), blade = rnd() < (kind === KIND.home ? 0.12 : 0.6), holo = rnd() < 0.7;
  for (const p of parts) {
    const outline = p.Ground.map((g) => g.map((r) => r.map((q) => [q[0], q[2]]))), size = Math.abs(ringArea(outline[0][0])), roofLow = Math.min(...p.Roof.flatMap((g) => g[0].map((q) => q[1]))), roofHigh = Math.max(...p.Roof.flatMap((g) => g[0].map((q) => q[1])));
    const low = Math.min(...p.Ground.flatMap((g) => g[0].map((q) => q[1]))), open = kind === KIND.canopy && (2 * size) / around(outline[0][0]) > 1.5 && roofLow - low > 2.5, under = roofLow - 0.45;
    for (const g of p.Roof) draw(g);
    if (open) for (const g of p.Ground) draw(g.map((r) => r.map((q) => [q[0], under, q[2]])));
    for (const g of p.Wall) {
      const rings = open ? g.map((r) => above(r, under)).filter((r) => r.length > 2) : g, w = rings.length ? draw(rings) : null;
      if (!w || quiet || w.width < 5 || Math.abs(w.nor[1]) > 0.1 || w.low > ground(x, z) + 3) continue;
      const nx = w.nor[0], nz = w.nor[2], front = [2, 5].every((d) => whole.at(onStreet, w.x + nx * d, w.z + nz * d) > 0), floor = ground(w.x + nx, w.z + nz), tall = w.eaves - floor, turn = Math.round(Math.atan2(nx, nz) * 1e4);
      if (!front || tall < 5) continue;
      const hue = Math.floor(rnd() * NEON.length), slot = Math.floor(rnd() * 64), post = (type, sx, y, sz, wide, highS, off) => { const o = at(sx, sz); if (o) { o.signs.put(cm(sx - o.cx * CHUNK), cm(y), cm(sz - o.cz * CHUNK), turn, cm(wide), cm(highS), type, slot, hue); lights.push({ x: sx + nx * off, z: sz + nz * off, c: NEON[hue], p: type === SIGN.holo ? 1.5 : 0.9, r: type === SIGN.holo ? 13 : 6 }); } };
      if (band) { const wide = Math.min(w.width * 0.7, 9); post(SIGN.band, w.x + nx * 0.12, floor + 3.7, w.z + nz * 0.12, wide, Math.min(0.95, wide / 5), 2.5); band = rnd() < 0.35; }
      if (blade && tall > 11) { const s = (rnd() < 0.5 ? -1 : 1) * (w.width / 2 - 0.8), hs = Math.min(tall - 6.5, 4 + rnd() * 4); post(SIGN.blade, w.x + w.along[0] * s + nx * 0.85, floor + 5 + hs / 2, w.z + w.along[1] * s + nz * 0.85, 1.3, hs, 2); blade = rnd() < 0.3; }
      if (holo && tall > 24 && w.width > 13) { const wide = Math.min(w.width * 0.6, 16), hs = Math.min(wide * 1.4, tall * 0.5); post(SIGN.holo, w.x + nx * 0.7, floor + tall * 0.62, w.z + nz * 0.7, wide, hs, 6); holo = rnd() < 0.3; }
    }
    for (const g of outline) solid(keyhole(g), open ? under : Math.min(low, foot) - 1, roofHigh, kind === KIND.memorial ? 2 : 0);
    if (kind !== KIND.memorial && kind !== KIND.canopy && roofHigh - low > 9 && size > 60) c.far.push({ ring: simple([...outline[0][0], outline[0][0][0]], 1.2).slice(0, -1), low, high: roofHigh, n });
  }
}
const lights = [];
for (const f of houses) for (const b of readBuildings(f)) building(b);
told(`${count} Gebäude, ${lights.length} Leuchtreklamen`);

for (const { x, z, p } of points('beleuchtung')) { const c = at(x, z); if (!c || /Ausser|Demont/.test(p.status) || /Schalt|Boden/.test(p.leuchtentyp)) continue; const calm = toMemorial(x, z) < 60, road = whole.at(onStreet, x, z) > 0; const tall = /Ausleger|ausleger/.test(p.leuchtentyp) ? 1 : 0; c.lamps.put(cm(x - c.cx * CHUNK), cm(ground(x, z)), cm(z - c.cz * CHUNK), Math.round(((90 - (p.rotation ?? 0)) * Math.PI / 180) * 1e4) % 31416, tall, calm ? 1 : 0); lights.push({ x, z, c: calm ? CALM : LAMP, p: calm ? 0.55 : road ? 0.95 : 0.6, r: tall ? 13 : 9 }); }
const SHAPE = { Linde: TREE.oval, Hainbuche: TREE.oval, Birke: TREE.slim, Pappel: TREE.slim, Kiefer: TREE.conifer, Eibe: TREE.conifer, Fichte: TREE.conifer, Lärche: TREE.conifer };
for (const n of ['strassenbaeume', 'anlagenbaeume']) for (const { x, z, p } of points(n)) { const c = at(x, z); if (c) c.trees.put(cm(x - c.cx * CHUNK), cm(ground(x, z)), cm(z - c.cz * CHUNK), Math.round(Math.max(3, Math.min(35, Number(p.baumhoehe) || 9)) * 10), Math.round(Math.max(1.5, Math.min(22, Number(p.kronedurch) || 5)) * 10), SHAPE[p.gattung_deutsch] ?? TREE.round); }
const prop = (x, z, kind, turn = 0) => { const c = at(x, z); if (c) c.props.put(cm(x - c.cx * CHUNK), cm(ground(x, z)), cm(z - c.cz * CHUNK), Math.round(turn * 1e4), kind); };
for (const [n, k] of [['av_poller', PROP.bollard], ['ag_werbesaeule', PROP.column], ['am_fahnenmast', PROP.flagpole], ['at_mast_lsa', PROP.signal], ['as_mast', PROP.mast]]) for (const { x, z } of points(n)) prop(x, z, k);
for (const l of lines('bj_sitzbank')) { const a = l[0], b = l.at(-1); prop((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, PROP.bench, Math.atan2(-(b[1] - a[1]), b[0] - a[0])); }

/** Banks and the edges of bridges: a wall down to the water (or a hand's breadth of a deck), and a railing that nobody gets over. */
rmSync(out, { recursive: true, force: true }); mkdirSync(out, { recursive: true });
const manifest = { format: 1, made: new Date().toISOString().slice(0, 10), licence: 'dl-de/zero-2-0', source: 'Geoportal Berlin', chunks: {} };
const store = (name, info, arrays) => { const z = gzipSync(pack(info, arrays), { level: 9 }), file = `${name}.${createHash('sha256').update(z).digest('hex').slice(0, 8)}.bin`; writeFileSync(out + file, z); return [file, z.length]; };
const pictures = await draw([...chunks.values()].map(({ cx, cz }) => [cx, cz]), lights);
told('Bodenbilder');
let bytes = 0, railings = 0;
for (const c of chunks.values()) {
  const { cx, cz } = c, ox = cx * CHUNK, oz = cz * CHUNK, { surf, glow, waterD } = pictures.get(`${cx}_${cz}`);
  const water = waterD.some((v) => v > 0) ? waterAt(...(() => { let k = 0; waterD.forEach((v, i) => { if (v > waterD[k]) k = i; }); return [ox + (k % SURF) / 2, oz + Math.floor(k / SURF) / 2]; })()) : null;
  if (water !== null) {
    const edge = (a, b, railing) => { const drop = railing && whole.at(inWater, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2) && whole.at(onDeck, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ha = ground(...a), hb = ground(...b); c.skirts.put(cm(a[0] - ox), cm(a[1] - oz), cm(b[0] - ox), cm(b[1] - oz), cm(ha), cm(hb), drop ? cm(Math.min(ha, hb) - 1.2) : cm(water - 0.6), railing ? 1 : 0); };
    for (const l of contours(waterD, SURF, SURF, ox, oz, 0.5)) { const s = simple(l, 0.2); for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d < 0.05) continue; edge(a, b, true); railings += d; const nx = ((b[1] - a[1]) / d) * 0.12, nz = (-(b[0] - a[0]) / d) * 0.12, base = Math.min(ground(...a), ground(...b)); solid([[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]], water - 1, base + 1.15, 1); } }
  }
  const n = CELLS + 1, heights = new Int16Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) heights[j * n + i] = cm(node(ox + i * side, oz + j * side));
  const vertices = c.pos.a.length / 3, [file, size] = store(`${cx}_${cz}`, { cx, cz, water }, {
    heights, surf, glow, pos: c.pos.done(), u: c.u.done(), b: c.b.done(), n: c.n.done(), idx: vertices > 65535 ? Uint32Array.from(c.idx) : Uint16Array.from(c.idx), kind: c.kind.done(), code: c.code.done(), base: c.base.done(), top: c.top.done(), seed: c.seed.done(),
    ring: c.ring.done(), ringEnd: c.ringEnd.done(), solidBase: c.solidBase.done(), solidTop: c.solidTop.done(), solidKind: c.solidKind.done(), trees: c.trees.done(), lamps: c.lamps.done(), props: c.props.done(), signs: c.signs.done(), skirts: c.skirts.done(),
  });
  manifest.chunks[`${cx}_${cz}`] = file; bytes += size; c.size = size; c.triangles = c.idx.length / 3;
}
{ // the same houses as plain blocks for the horizon, tenths of a metre, one piece after the other
  const pos = new List(Int16Array), idx = [], parts = {}, seed = new List(Uint16Array);
  for (const [key, c] of chunks) {
    const start = idx.length;
    for (const { ring, low, high, n } of c.far) {
      if (ring.length < 3) continue;
      const r = ringArea(ring) < 0 ? ring.slice().reverse() : ring, v = pos.a.length / 3, s = c.seed.a[n];
      for (const y of [low, high]) for (const [x, z] of r) { pos.put(Math.round(x * 10), Math.round(y * 10), Math.round(z * 10)); seed.put(s); }
      r.forEach((_, i) => { const k = (i + 1) % r.length, a = v + i, b = v + k; idx.push(a, a + r.length, b, b, a + r.length, b + r.length); });
      for (const t of ShapeUtils.triangulateShape(r.map((p) => new Vector2(...p)), [])) { const [a, b, d] = t.map((i) => r[i]), up = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0; idx.push(...(up ? t : [t[0], t[2], t[1]]).map((i) => v + r.length + i)); }
    }
    parts[key] = [start, idx.length - start];
  }
  const [file, size] = store('far', { parts }, { pos: pos.done(), seed: seed.done(), idx: Uint32Array.from(idx) }); manifest.far = file; bytes += size; told(`Horizont: ${idx.length / 3} Dreiecke, ${(size / 1024).toFixed(0)} KB`);
}
writeFileSync(`${out}manifest.json`, `${JSON.stringify(manifest, null, 1)}\n`);
writeFileSync(`${cache}gate.json`, JSON.stringify(originals));
const all = [...chunks.values()], worst = (f) => { const c = all.toSorted((a, b) => f(b) - f(a))[0]; return `${Math.round(f(c))} (${c.cx}_${c.cz})`; };
told(`${readdirSync(out).length} Dateien, ${(bytes / 1048576).toFixed(2)} MB. Größtes Stück ${worst((c) => c.size / 1024)} KB, meiste Dreiecke ${worst((c) => c.triangles)}, meiste Körper ${worst((c) => c.ringEnd.a.length)}, Bäume ${worst((c) => c.trees.a.length / 6)}, Geländer ${Math.round(railings)} m`);
