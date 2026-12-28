/**
 * Last step on the way to a figure: everything the game would otherwise have to work out on every device whenever the figure is loaded, while a menu or
 * a film stands still for it.
 *
 *   npm run assets:figures                 all figures of the game, those of public/assets/heroes too
 *   npm run assets:figures -- merz viktoria
 *
 * Levels of detail: a sculpted figure has about 40,000 triangles; from across the square most of them are smaller than a pixel. Every level is a list of
 * triangles over the same corners. `indices` of the model stays the full list, so other programs see the whole figure; the coarser ones are further
 * accessors, named in `extras.levels` of the mesh.
 * Measures: how thick trunk, arms and legs are, so that no limb goes through another; `extras.measures` of the scene.
 * Can be run again at any time: what is there already is replaced.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MeshoptSimplifier as tool } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import { createServer } from 'vite';

/** largest deviation of each further level in metres */
const STEPS = [0.0013, 0.0035, 0.009];
/** a level that saves less than a fifth is not worth its memory */
const WORTH = 0.8;

function open(file) {
  const b = readFileSync(file), size = b.readUInt32LE(12), doc = JSON.parse(b.toString('utf8', 20, 20 + size)), bin = b.subarray(28 + size);
  return { doc, views: doc.bufferViews.map((v) => Buffer.from(bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength))) };
}
function save(file, { doc, views }) {
  let at = 0;
  for (const [i, v] of views.entries()) { Object.assign(doc.bufferViews[i], { byteOffset: at, byteLength: v.length }); at += Math.ceil(v.length / 4) * 4; }
  doc.buffers[0].byteLength = at;
  const pad = (b, fill) => Buffer.concat([b, Buffer.alloc(-b.length & 3, fill)]), json = pad(Buffer.from(JSON.stringify(doc)), ' '), bin = Buffer.concat(views.map((v) => pad(v, 0)));
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  head.write('glTF'); [2, 28 + json.length + bin.length, json.length].forEach((n, i) => head.writeUInt32LE(n, 4 + i * 4)); head.write('JSON', 16);
  mid.writeUInt32LE(bin.length); mid.write('BIN\0', 4);
  writeFileSync(file, Buffer.concat([head, json, mid, bin]));
}

/** Reads and writes numbers of an accessor as three.js sees them. */
function numbers(g, i, width) {
  const a = g.doc.accessors[i], view = g.views[a.bufferView], kind = { 5120: [1, 'Int8', 127], 5123: [2, 'UInt16LE', 65535], 5125: [4, 'UInt32LE', 1], 5126: [4, 'FloatLE', 1] }[a.componentType];
  const [bytes, name, full] = kind, step = g.doc.bufferViews[a.bufferView].byteStride ?? bytes * width, k = a.normalized ? 1 / full : 1, from = a.byteOffset ?? 0;
  return {
    list: Float64Array.from({ length: a.count * width }, (_, n) => view[`read${name}`](from + Math.floor(n / width) * step + (n % width) * bytes) * k),
    put: (n, v) => v.forEach((x, j) => view[`write${name}`](Math.round(x / k), from + n * step + j * bytes)),
  };
}

const minus = (a, b) => a.map((x, i) => x - b[i]), plus = (a, b) => a.forEach((_, i) => { a[i] += b[i]; }), size = (a) => Math.hypot(...a), cross = ([a, b, c], [d, e, f]) => [b * f - c * e, c * d - a * f, a * e - b * d];

/**
 * Where mouth and sleeves were cut open a few corners of the models have no normal at all. The graphics chip divides by its length, and the whole
 * triangle has no colour any more: a black spot that comes and goes. Others look into the cloth instead of out of it and leave a dark diamond with a
 * light middle on a plain sleeve. Such a corner takes the direction of the faces around it, or of its neighbours.
 */
function mendNormals(place, normal, index) {
  const p = (i) => [...place.list.subarray(i * 3, i * 3 + 3)], n = (i) => [...normal.list.subarray(i * 3, i * 3 + 3)], count = normal.list.length / 3;
  // corners that share a place, with the faces around it; the best that any face of a corner says about its normal
  const spots = new Map(), spot = Array.from({ length: count }, (_, i) => { const k = p(i).map((x) => Math.round(x * 2e4)).join(), s = spots.get(k) ?? { faces: [0, 0, 0], beside: [0, 0, 0], area: 0 }; spots.set(k, s); return s; }), best = new Float64Array(count).fill(-2);
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]], a = p(tri[0]), face = cross(minus(p(tri[1]), a), minus(p(tri[2]), a)), l = size(face), sum = [0, 0, 0];
    for (const i of tri) plus(sum, n(i));
    for (const i of tri) { plus(spot[i].faces, face); plus(spot[i].beside, sum); spot[i].area += l; if (l > 1e-9) { const m = n(i); best[i] = Math.max(best[i], (m[0] * face[0] + m[1] * face[1] + m[2] * face[2]) / l); } }
  }
  let mended = 0;
  for (let i = 0; i < count; i++) {
    const m = n(i), none = size(m) < 0.0316, { faces, beside, area } = spot[i], flat = size(faces);
    // wrong is what no face agrees with, and on even cloth what looks away from most of it
    if (!none && (best[i] === -2 || (best[i] > -0.1 && !(flat > 0.7 * area && (m[0] * faces[0] + m[1] * faces[1] + m[2] * faces[2]) / flat < -0.3)))) {
      // right, but so short that it says next to nothing once it is rounded to whole numbers
      const l = size(m); if (l < 0.32) { const one = m.map((x) => x / l); normal.put(i, one); normal.list.set(one, i * 3); mended++; }
      continue;
    }
    const v = size(faces) > 1e-8 ? faces : none && size(beside) > 1e-3 ? beside : none ? [0, 0, 1] : m, l = size(v), one = v.map((x) => x / l);
    normal.put(i, one); normal.list.set(one, i * 3); mended++;
  }
  return mended;
}

function refine(id, file) {
  const g = open(file), { doc, views } = g, skins = doc.meshes.map((m) => m.primitives[0]).filter((p) => p.attributes.JOINTS_0 !== undefined), said = [];
  const old = skins.flatMap((p) => p.extras?.levels?.map((l) => l.indices) ?? []);
  if (old.length) {
    // they were added last, so they can be cut off
    const first = Math.min(...old); if (old.length !== doc.accessors.length - first) throw new Error(`${file}: the levels are not at the end`);
    const view = Math.min(...old.map((i) => doc.accessors[i].bufferView));
    doc.accessors.length = first; doc.bufferViews.length = views.length = view;
  }
  let mended = 0;
  for (const p of skins) {
    const place = numbers(g, p.attributes.POSITION, 3), normal = numbers(g, p.attributes.NORMAL, 3), full = Uint32Array.from(numbers(g, p.indices, 1).list), count = [full.length / 3];
    mended += mendNormals(place, normal, full);
    const levels = []; let last = full;
    for (const off of STEPS) {
      // open edges stay where they are: that is where face and body meet
      const [less] = tool.simplifyWithAttributes(last, Float32Array.from(place.list), 3, Float32Array.from(normal.list), 3, [0.01, 0.01, 0.01], null, 0, off, ['LockBorder', 'ErrorAbsolute']);
      if (less.length > last.length * WORTH) continue;
      last = less; count.push(less.length / 3);
      const wide = doc.accessors[p.indices].componentType === 5125, list = wide ? Uint32Array.from(less) : Uint16Array.from(less);
      views.push(Buffer.from(list.buffer)); doc.bufferViews.push({ buffer: 0, target: 34963 });
      doc.accessors.push({ bufferView: views.length - 1, componentType: wide ? 5125 : 5123, count: list.length, type: 'SCALAR' });
      levels.push({ indices: doc.accessors.length - 1, off });
    }
    p.extras = { ...p.extras, levels };
    said.push(count.join(' → '));
  }
  save(file, g);
  console.log(`${id}: ${said.join(', ')} triangles${mended ? `, ${mended} normals mended` : ''}`);
}

/** With the same code as the tests and the game. */
function measure(c, file, openFigure) {
  const { measures } = openFigure(c, true).rig, g = open(file);
  g.doc.scenes[0].extras = { ...g.doc.scenes[0].extras, measures };
  save(file, g);
  console.log(`${c.id}: ${measures.trunk.sections.length} sections of the trunk, ${JSON.stringify(measures).length} characters`);
}

const root = fileURLToPath(new URL('../..', import.meta.url)), named = process.argv.slice(2);
await tool.ready;
// only turns TypeScript into JavaScript. With a cache of its own: in the usual one it would throw away the packages that a running development server delivers from there
const vite = await createServer({ root, logLevel: 'error', appType: 'custom', cacheDir: join(tmpdir(), 'political-kombat-figures'), server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
try {
  const { openFigure } = await vite.ssrLoadModule('/tests/unit/figure.ts'), { ROSTER } = await vite.ssrLoadModule('/src/game/characters/roster.ts'), { HEROES, heroConfig } = await vite.ssrLoadModule('/src/game/characters/heroes/index.ts');
  const all = [...ROSTER, ...HEROES.map(heroConfig)], strange = named.filter((id) => !all.some((c) => c.id === id));
  if (strange.length) throw new Error(`nobody is called ${strange.join(', ')}`);
  for (const c of all.filter(({ id }) => !named.length || named.includes(id))) {
    const file = join(root, 'public', c.model);
    if (existsSync(file)) { refine(c.id, file); measure(c, file, openFigure); } else console.log(`${c.id}: ${c.model} is not there yet`);
  }
} finally { await vite.close(); }
