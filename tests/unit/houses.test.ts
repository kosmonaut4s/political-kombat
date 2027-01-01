import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { unpack } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import { QUARTERS } from '@/world/sound/quarters';
import { RECIPES, STUFF, SURFACE } from '@/world/view/city/BuildingsRecipe';
import { blocksOf, housesOf, LOOK, MATTER, PART } from '@/world/view/city/BuildingsShape';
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
  it('reaches every house of every district, near and at the horizon', () => {
    const count: Record<string, Record<string, [number, number]>> = {}, add = (where: string, look: number) => { const c = (count[where] ??= {}), n = (c[NAMES[look]] ??= [0, 0]); n[0]++; if (done(look)) n[1]++; };
    let bays = 0;
    for (const [key, file] of Object.entries(list.chunks)) {
      const [i, j] = key.split('_').map(Number), { position: p, aWall: w, aHouse: h, normal: m } = housesOf(readCity(open(file), placesIn), true, [wlExtra]).geometry.attributes, seen = new Set<number>();
      for (let v = 0; v < w.count; v++) {
        if (w.getW(v) & PART) { if (w.getY(v) === MATTER.teeth) expect(h.getW(v)).not.toBe(LOOK.memorial); continue; }
        if (h.getW(v) === LOOK.old && w.getY(v) === 95 && Math.abs(m.getY(v)) < 0.1) bays++;
        const seed = h.getZ(v); if (!seen.has(seed)) { seen.add(seed); add(near(p.getX(v) + (i + 0.5) * 250, p.getZ(v) + (j + 0.5) * 250), h.getW(v)); }
      }
    }
    const far = unpack(open(list.far)), b = blocksOf({ parts: (far.info as never as { parts: Record<string, [number, number]> }).parts, a: far.arrays } as never).geometry.attributes.aHouse, seen = new Set<number>();
    for (let v = 0; v < b.count; v++) if (!seen.has(b.getZ(v))) { seen.add(b.getZ(v)); add('Horizont', b.getW(v)); }
    if (process.env.HAUSZAHL) writeFileSync(process.env.HAUSZAHL, JSON.stringify(count, null, 1));
    for (const [where, looks] of Object.entries(count)) for (const [look, [all, new_]] of Object.entries(looks)) expect(new_, `${where}: ${look}`).toBe(all);
    // sides of bay windows, four corners each
    expect(bays).toBeGreaterThan(400);
  }, 100_000);
});
