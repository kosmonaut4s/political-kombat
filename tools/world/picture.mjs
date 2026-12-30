/**
 * The picture of the ground of each piece of Berlin: how far it is to the edge of the road, of grass and of water, and how much light falls there.
 * This takes by far the longest, so every core of the computer does a part of it.
 */
import { readFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { AREA as OURS, GLOW, GLOW_MOST, SURF, SURF_STEP } from '../../src/world/city/format.ts';

export const EAST = 390_000, NORTH = 5_820_000, CHUNK = 250;
export const cache = fileURLToPath(new URL('./.cache/', import.meta.url));
/** `AREA=x0,z0,x1,z1` in the environment makes another area than ours, in metres and whole pieces. What depends on the area, the answers of the services and the Gate as it was measured, then lies in a folder of its own in the cache, so that ours stays what it is. */
const given = process.env.AREA, [x0, z0, x1, z1] = given?.split(',').map(Number) ?? [OURS.x0, OURS.z0, OURS.x1, OURS.z1];
if (given !== undefined && !(/^-?\d+(,-?\d+){3}$/.test(given) && x0 < x1 && z0 < z1 && [x0, z0, x1, z1].every((v) => v % CHUNK === 0))) throw new Error(`AREA=${given}: x0,z0,x1,z1 in Metern erwartet, jedes ein Vielfaches von ${CHUNK}`);
export const AREA = { x0, z0, x1, z1 }, own = given ? `area_${given}/` : '';
export const features = (n) => JSON.parse(readFileSync(`${cache}${own}wfs/${n}.json`, 'utf8')).features;
export const local = (c) => c.map(([e, n]) => [e - EAST, NORTH - n]);
/** Polygons of a layer as lists of rings. */
export const areas = (n, keep = () => true) => features(n).filter((f) => f.geometry && keep(f.properties)).flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates)).map((p) => p.map(local));
export const lines = (n, keep = () => true) => features(n).filter((f) => f.geometry && keep(f.properties)).flatMap((f) => (f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates)).map(local);
export const points = (n) => features(n).filter((f) => f.geometry).map((f) => { const c = f.geometry.type === 'Point' ? f.geometry.coordinates : f.geometry.coordinates[0]; return { x: c[0] - EAST, z: NORTH - c[1], p: f.properties }; });
/** Roads below the ground, which the city lists with all the others. */
export const TUNNEL = /tunnel|tierg |VSZ/i;
/** What the ground is made of, as polygons. */
export function layers() {
  const street = ['cm_fahrbahn', 'ck_parkflaeche'].flatMap((n) => areas(n)), walk = ['cl_gehweg', 'ci_oeffentlicher_platz', 'ch_radweg', 'by_gehwegueberfahrt', 'cf_trennstreifen'].flatMap((n) => areas(n));
  const river = ['e_gew_gewaesser_fl', 'gew_becken'].flatMap((n) => areas(n)), park = [...areas('gruenanlagen'), ...areas('ce_gruenflaeche'), ...areas('c_reale_nutzung_2021', (p) => /^Park|^Wald|Friedhof|Kleing/.test(p.grz_name ?? ''))];
  /** A foot bridge is only known as a line; it becomes a strip. */
  const strips = lines('b_bauwerke', (p) => /BR/.test(p.bauwerksart)).flatMap((l) => l.slice(1).map((b, i) => { const a = l[i], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = ((b[1] - a[1]) / d) * 2.5, nz = (-(b[0] - a[0]) / d) * 2.5; return [[[a[0] + nx, a[1] + nz], [b[0] + nx, b[1] + nz], [b[0] - nx, b[1] - nz], [a[0] - nx, a[1] - nz]]]; }));
  /** What the survey of the streets lacks: the bed of the tram on two bridges, and both roads of Unter den Linden where the underground was built. */
  const box = (a, b, c, d) => [[[a, b], [c, b], [c, d], [a, d]]], beside = ([[ax, az], [bx, bz]], from, to) => { const d = Math.hypot(bx - ax, bz - az), nx = -(bz - az) / d, nz = (bx - ax) / d; return [[[ax + nx * from, az + nz * from], [bx + nx * from, bz + nz * from], [bx + nx * to, bz + nz * to], [ax + nx * to, az + nz * to]]]; };
  street.push(box(622.5, -352, 629.5, -314), box(626, -314.5, 631.5, -299.5), box(1313, 176, 1336, 181));
  for (const [a, b, c, d, south] of [[464, 254.5, 676, 238, 1], [676, 238, 804, 227, 1], [804, 227, 836, 224, 1], [836, 224, 952, 214, 0]]) for (const s of south ? [-1, 1] : [-1]) street.push(beside([[a, b], [c, d]], 9.5 * s, 21.5 * s));
  const decks = [...street, ...walk, ...strips];
  return { street, walk, river, park, strips, decks, middle: lines('c_strassenabschnitte', (p) => /[GFB]/.test(p.strassenklasse) && !TUNNEL.test(p.strassenname)) };
}

// ------------------------------------------------------------------ rasters
/** A square picture: `n` cells of `size` metres, whose corner lies at x and z. */
export class Raster {
  constructor(x, z, w, h, size) { Object.assign(this, { x, z, w, h, size }); }
  mask() { return new Uint8Array(this.w * this.h); }
  /** Fills polygons; a hole in one is left out. */
  fill(mask, polygons, value = 1) {
    const { w, h, size } = this;
    for (const rings of polygons) {
      let z0 = Infinity, z1 = -Infinity, x0 = Infinity, x1 = -Infinity;
      for (const [x, z] of rings[0]) { z0 = Math.min(z0, z); z1 = Math.max(z1, z); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
      if (x1 < this.x || z1 < this.z || x0 > this.x + w * size || z0 > this.z + h * size) continue;
      for (let j = Math.max(0, Math.floor((z0 - this.z) / size)); j < Math.min(h, Math.ceil((z1 - this.z) / size)); j++) {
        const z = this.z + (j + 0.5) * size, cut = [];
        for (const r of rings) for (let i = 0, k = r.length - 1; i < r.length; k = i++) if (r[i][1] > z !== r[k][1] > z) cut.push(r[k][0] + ((z - r[k][1]) / (r[i][1] - r[k][1])) * (r[i][0] - r[k][0]));
        cut.sort((a, b) => a - b);
        for (let c = 0; c + 1 < cut.length; c += 2) for (let i = Math.max(0, Math.ceil((cut[c] - this.x) / size - 0.5)); i < w && this.x + (i + 0.5) * size < cut[c + 1]; i++) mask[j * w + i] = value;
      }
    }
    return mask;
  }
  at(a, x, z) { return a[Math.max(0, Math.min(this.h - 1, Math.floor((z - this.z) / this.size))) * this.w + Math.max(0, Math.min(this.w - 1, Math.floor((x - this.x) / this.size)))]; }
  /** Squared distance in cells to the nearest cell that is set, and which one that is. */
  nearest(mask, which = false) {
    const { w, h } = this, far = 1e12, d = new Float64Array(w * h), from = which ? new Int32Array(w * h) : null, n = Math.max(w, h), f = new Float64Array(n), v = new Int32Array(n), t = new Float64Array(n + 1), src = new Int32Array(n);
    const pass = (count, at, step) => {
      for (let i = 0; i < count; i++) { f[i] = d[at + i * step]; if (from) src[i] = from[at + i * step]; }
      let k = 0; v[0] = 0; t[0] = -Infinity; t[1] = Infinity;
      for (let q = 1; q < count; q++) { let s; while ((s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * (q - v[k]))) <= t[k]) k--; v[++k] = q; t[k] = s; t[k + 1] = Infinity; }
      for (let q = 0, j = 0; q < count; q++) { while (t[j + 1] < q) j++; const o = q - v[j]; d[at + q * step] = o * o + f[v[j]]; if (from) from[at + q * step] = src[v[j]]; }
    };
    for (let i = 0; i < d.length; i++) { d[i] = mask[i] ? 0 : far; if (from) from[i] = i; }
    for (let i = 0; i < w; i++) pass(h, i, w);
    for (let j = 0; j < h; j++) pass(w, j * w, 1);
    return { d, from };
  }
  /** Metres to the edge of what is set, positive inside. */
  signed(mask) {
    const a = this.nearest(mask).d, b = this.nearest(mask.map((v) => (v ? 0 : 1))).d, o = new Float32Array(a.length);
    for (let i = 0; i < o.length; i++) o[i] = (mask[i] ? Math.sqrt(b[i]) - 0.5 : 0.5 - Math.sqrt(a[i])) * this.size;
    return o;
  }
}

function picture(cx, cz, { street, walk, river, park, decks, middle }, lights) {
  const ox = cx * CHUNK, oz = cz * CHUNK, M = 16, R = 0.125, near = new Raster(ox - M, oz - M, (CHUNK + 2 * M) / R, (CHUNK + 2 * M) / R, R);
  const walkMask = near.fill(near.mask(), walk), road = near.fill(near.mask(), street), wet = near.fill(near.mask(), river), deck = near.fill(near.mask(), decks), green = near.fill(near.mask(), park);
  for (let i = 0; i < road.length; i++) { if (walkMask[i]) road[i] = 0; if (walkMask[i] || road[i]) green[i] = 0; if (deck[i]) wet[i] = 0; if (wet[i]) green[i] = 0; }
  const nodes = (mask) => { const s = near.signed(mask), o = new Float32Array(SURF * SURF), w = near.w, n = 0.5 / R; for (let j = 0; j < SURF; j++) for (let i = 0; i < SURF; i++) { const k = (M / R + j * n) * w + M / R + i * n; let v = 0; for (let b = -n; b < n; b++) for (let a = -n; a < n; a++) v += s[k + b * w + a]; o[j * SURF + i] = v / (4 * n * n); } return o; }; // the mean of a metre: single cells would make every slanting kerb a staircase
  const code = (a) => Uint8Array.from(a, (v) => Math.max(0, Math.min(255, Math.round(128 + v * SURF_STEP)))), roadD = nodes(road), waterD = nodes(wet), lane = new Uint8Array(SURF * SURF).fill(255);
  const seg = middle.flatMap((l) => l.slice(1).map((b, i) => [...l[i], ...b])).filter(([ax, az, bx, bz]) => Math.max(ax, bx) > ox - 30 && Math.min(ax, bx) < ox + CHUNK + 30 && Math.max(az, bz) > oz - 30 && Math.min(az, bz) < oz + CHUNK + 30);
  for (let j = 0, k = 0; j < SURF; j++) for (let i = 0; i < SURF; i++, k++) if (roadD[k] > -1) { const x = ox + i / 2, z = oz + j / 2; let d = 1e9; for (const [ax, az, bx, bz] of seg) { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); d = Math.min(d, (x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2); } lane[k] = Math.min(255, Math.round(Math.sqrt(d) * SURF_STEP)); }
  // Nobody asks how deep inside something is once it is deep, or how far away once it is far: what is said about it ends early, and a fourteenth of the whole city less has to be loaded.
  const ends = (l, far) => l.map((v) => (v < 128 - far * SURF_STEP ? 0 : Math.min(v, 128 + 8 * SURF_STEP)));
  const surf = new Uint8Array(4 * SURF * SURF); [ends(code(roadD), 13), ends(code(nodes(green)), 6), ends(code(waterD), 8), lane.map((v) => Math.min(v, 8 * SURF_STEP))].forEach((a, i) => surf.set(a, i * SURF * SURF));
  const glow = new Uint8Array(3 * GLOW * GLOW), here = lights.filter((l) => l.x > ox - 45 && l.x < ox + CHUNK + 45 && l.z > oz - 45 && l.z < oz + CHUNK + 45);
  for (let j = 0, k = 0; j < GLOW; j++) for (let i = 0; i < GLOW; i++, k++) { const x = ox + i * 2, z = oz + j * 2, s = [0, 0, 0]; for (const l of here) { const d = ((x - l.x) ** 2 + (z - l.z) ** 2) / (l.r * l.r); if (d < 7) { const v = l.p * Math.exp(-d); for (let q = 0; q < 3; q++) s[q] += l.c[q] * v; } } for (let q = 0; q < 3; q++) glow[q * GLOW * GLOW + k] = Math.min(255, Math.round(255 * Math.sqrt(s[q] / GLOW_MOST))); }
  return { surf, glow, waterD };
}

/** Draws all of them, with as many helpers as there are cores to spare. */
export async function draw(places, lights) {
  const open = places.slice(), done = new Map();
  await Promise.all(Array.from({ length: Math.min(places.length, Math.max(1, availableParallelism() - 2), 10) }, () => new Promise((ok, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { lights } }), next = () => { const p = open.pop(); if (p) w.postMessage(p); else { void w.terminate(); ok(); } };
    w.on('message', ({ key, ...rest }) => { done.set(key, rest); next(); }); w.on('error', fail); next();
  })));
  return done;
}
if (!isMainThread && workerData?.lights) {
  const all = layers();
  parentPort.on('message', ([cx, cz]) => { const p = picture(cx, cz, all, workerData.lights); parentPort.postMessage({ key: `${cx}_${cz}`, ...p }, [p.surf.buffer, p.glow.buffer, p.waterD.buffer]); });
}
