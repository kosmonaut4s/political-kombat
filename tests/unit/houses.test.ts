import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { unpack } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import { QUARTERS } from '@/world/sound/quarters';
import { KINDS, RECIPES, STUFF, SURFACE } from '@/world/view/city/BuildingsRecipe';
import { readParts } from '@/world/view/city/BuildingsFittings';
import { FIT, fitExtra } from '@/world/view/city/BuildingsParts';
import { BLIND, blocksOf, GUTTER, housesOf, LOOK, MATTER, PARAPET, PART } from '@/world/view/city/BuildingsShape';
import { wlExtra } from '@/world/view/city/BuildingsWalls';

const DIR = 'public/assets/world/', open = (file: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer, NAMES = Object.keys(LOOK) as (keyof typeof LOOK)[];
const list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string>; far: string };
/** Whether all that stands on a wall of this look has a photographed surface. */
const done = (look: number) => { const r = RECIPES[NAMES[look]]; return !!r && [...r.walls.map(([, s]) => s), ...r.made].every((s) => s in STUFF && s in SURFACE); };
const near = (x: number, z: number) => QUARTERS.map((q) => [Math.hypot(q.x - x, q.z - z) / q.r, q.name] as const).filter(([d]) => d < 1.6).sort(([a], [b]) => a - b)[0]?.[1] ?? 'übrige Stadt';

describe('the recipes of the houses', () => {
  it('has a field in both pictures for each surface', () => {
    for (const [file, n] of [['walls', 768], ['walls-s', 384]] as const) {
      const b = readFileSync(`public/assets/houses/${file}.webp`); expect(b.toString('latin1', 12, 16)).toBe('VP8X');
      expect([b.readUIntLE(24, 3) + 1, b.readUIntLE(27, 3) + 1], file).toEqual([n, n * Object.keys(STUFF).length]);
    }
  });
  it('has a model for each kind of thing that is fixed to them, near and far', () => {
    const b = readFileSync('public/assets/houses/parts.bin'), { list: models, place, index } = readParts(new Uint8Array(b).buffer); expect(models.map((m) => m.name)).toEqual([...KINDS]);
    for (const { name, lod } of models) for (const [first, corners, from, count] of lod) { const used = index.subarray(from, from + count); expect(count % 3, name).toBe(0); expect(count, name).toBeGreaterThan(0); expect(Math.min(...used), name).toBeGreaterThanOrEqual(first); expect(Math.max(...used), name).toBeLessThan(first + corners); expect(Math.max(...used)).toBeLessThan(place.length / 4); }
    for (const { name, lod: [fine, far] } of models) expect(far[3], name).toBeLessThanOrEqual(fine[3]);
  });
  it('reaches every house of every district, near and at the horizon', () => {
    const count: Record<string, Record<string, number[]>> = {}; // all, with a surface, with an edge to its roof or something on it, with windows, with a door
    const add = (where: string, look: number, ...more: boolean[]) => { const c = (count[where] ??= {}), n = (c[NAMES[look]] ??= [0, 0, 0, 0, 0]); [true, done(look), ...more].forEach((is, k) => { if (is) n[k]++; }); }, DOORS = new Set(['portal', 'front', 'gate', 'oak', 'glass', 'slide', 'shutter']);
    let bays = 0, rows = 0, naught = 0; const whole = [0, 0, 0, 0]; // of those that are higher than 2.5 m and have a wall of more than 2 m on the ground
    for (const [key, file] of Object.entries(list.chunks)) {
      const [i, j] = key.split('_').map(Number), made = housesOf(readCity(open(file), placesIn), true, [wlExtra, fitExtra]), { position: p, aWall: w, aHouse: h, normal: m } = made.geometry.attributes, seen = new Map<number, [string, number]>(), drawn = new Set<number>(), roofs = new Set<number>(), windows = new Set<number>(), doors = new Set<number>(), tall = new Map<number, [number, number]>();
      let next = made.geometry.drawRange.count; for (const { from, count: n, box } of made.trifles) { expect(from, key).toBe(next); expect(box.isEmpty(), key).toBe(false); next += n; } expect(next, key).toBe(made.geometry.index!.count); // what is always drawn and the squares of thin things follow each other without a gap
      const index = made.geometry.index!.array; for (let t = 0; t < index.length; t += 3) if (index[t] !== index[t + 1]) for (let k = 0; k < 3; k++) drawn.add(index[t + k]); // a model of its own stands in the place of some
      for (let o = 0; o < made.fits.length; o += FIT) { const kind = KINDS[made.fits[o]]; expect(kind).toBeDefined(); for (let k = 1; k < FIT; k++) if (!Number.isFinite(made.fits[o + k])) throw new Error(`${key}: ${kind} ${k}`); (DOORS.has(kind) ? doors : roofs).add(made.fits[o + 9]); }
      const ways: number[][] = []; for (let o = 0; o < made.fits.length; o += FIT) if (KINDS[made.fits[o]] === 'front') ways.push([made.fits[o + 9], made.fits[o + 1], made.fits[o + 3]]);
      for (const [n, [seed, x, z]] of ways.entries()) if (ways.slice(0, n).some((w) => w[0] === seed && Math.hypot(w[1] - x, w[2] - z) < 6)) rows++; // the same door next to itself
      for (let v = 0; v < w.count; v++) {
        if (!drawn.has(v)) continue;
        if (w.getW(v) & PART) { if (w.getY(v) === MATTER.teeth) expect(h.getW(v)).not.toBe(LOOK.memorial); if (w.getY(v) === PARAPET || w.getY(v) === GUTTER || w.getY(v) === MATTER.trim || (h.getW(v) === LOOK.glass && w.getY(v) === MATTER.metal)) roofs.add(h.getZ(v)); continue; }
        if (Math.abs(m.getY(v)) < 0.43 && w.getY(v) === 0) naught++;
        if (!(w.getW(v) & BLIND) && Math.abs(m.getY(v)) < 0.1 && w.getY(v) > 150 && w.getZ(v) > 250) windows.add(h.getZ(v));
        if (h.getW(v) === LOOK.old && w.getY(v) === 95 && Math.abs(m.getY(v)) < 0.1) bays++;
        const seed = h.getZ(v); if (Math.abs(m.getY(v)) < 0.1 && w.getW(v) >> 4 < 15) { const e = tall.get(seed) ?? [0, 0]; tall.set(seed, [Math.max(e[0], w.getZ(v)), Math.max(e[1], w.getW(v) & BLIND ? 0 : w.getY(v))]); }
        if (!seen.has(seed)) seen.set(seed, [near(p.getX(v) + (i + 0.5) * 250, p.getZ(v) + (j + 0.5) * 250), h.getW(v)]);
      }
      for (const [seed, [where, look]] of seen) { add(where, look, roofs.has(seed), windows.has(seed), doors.has(seed)); const e = tall.get(seed); if (look !== LOOK.canopy && look !== LOOK.memorial && e && e[0] > 250 && e[1] > 200) { whole[0]++; if (roofs.has(seed)) whole[1]++; if (windows.has(seed)) whole[2]++; if (doors.has(seed)) whole[3]++; } }
    }
    const far = unpack(open(list.far)), b = blocksOf({ parts: (far.info as never as { parts: Record<string, [number, number]> }).parts, a: far.arrays } as never).geometry.attributes.aHouse, seen = new Set<number>();
    for (let v = 0; v < b.count; v++) if (!seen.has(b.getZ(v))) { seen.add(b.getZ(v)); add('Horizont', b.getW(v), true, true, true); }
    if (process.env.HAUSZAHL) writeFileSync(process.env.HAUSZAHL, JSON.stringify({ ...count, ganze: whole }, null, 1));
    for (const [where, looks] of Object.entries(count)) for (const [look, [all, new_]] of Object.entries(looks)) expect(new_, `${where}: ${look}`).toBe(all);
    // an edge or something on its roof, windows with depth, and a door that is a model
    for (const n of whole.slice(1)) expect(n / whole[0]).toBeGreaterThan(0.98);
    expect(naught).toBe(0); // the shader divides by the width of a wall: without one the piece is black
    expect(rows).toBeLessThan(1000); // a side door and then the entrance around the corner; it was 23,545 while each bend of a front had its own
    // sides of bay windows, four corners each
    expect(bays).toBeGreaterThan(400);
  }, 100_000);
});
