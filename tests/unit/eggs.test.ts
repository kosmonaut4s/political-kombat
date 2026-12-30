import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- the server has no types
import { ONCE } from '../../server/src/catalog.js';
import { sanitizeGuide } from '@/store/guide';
import { translate } from '@/i18n';
import { SIGNS } from '@/i18n.signs';
import { readCity } from '@/world/city/City';
import { CITY_START, placesIn } from '@/world/city/places';
import { calm } from '@/world/fight/passerby';
import { EGG_REACH, EGG_SETS, EGGS, eggAt, EXCUSES, prizeOf, SETS, whole } from '@/world/guide/eggs';
import { FILES } from '@/world/guide/guide';
import { findWay } from '@/world/guide/way';
import { Haunts } from '@/world/view/city/Life';

const DIR = 'public/assets/world/', haunts = new Haunts(), roll = (x: number, z: number) => haunts.roll(x, z);
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });
/** How near somebody gets who follows the way stretch by stretch. */
function walk(x: number, z: number, tx: number, tz: number): number {
  for (let i = 0; i < 80; i++) { const all = findWay(roll, x, z, tx, tz); let s = all.next(); while (!s.done) s = all.next(); if (!s.value || s.value.length < 2) break; const nx = s.value.at(-2)!, nz = s.value.at(-1)!; if (Math.hypot(nx - x, nz - z) < 1) break; x = nx; z = nz; if (Math.hypot(x - tx, z - tz) < 1.6) break; }
  return Math.hypot(x - tx, z - tz);
}

describe('odd things in the street', () => {
  it('has twenty in five districts, each with a name of its own, and the server knows all of them', () => {
    expect(EGGS).toHaveLength(20); expect(new Set([...EGGS, ...FILES].map((e) => e.id)).size).toBe(EGGS.length + FILES.length);
    for (const s of EGG_SETS) expect(EGGS.filter((e) => e.set === s).length, s).toBeGreaterThan(2);
    expect([...ONCE.file].sort()).toEqual([...FILES, ...EGGS].map((e) => e.id).sort()); expect([...ONCE.set].sort()).toEqual(EGG_SETS.map(prizeOf).sort());
  });
  it.each(EGGS)('$id: stands in a quiet corner away from memorials, and somebody can walk up to its front from the start', ({ x, z, turn, body, at, long, cues }) => {
    for (const [a, b] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) expect(calm(x + a, z + b)).toBe(false);
    const d = (body?.[1] ?? 0) + 1.2, fx = x + Math.sin(turn) * d, fz = z + Math.cos(turn) * d; expect(d).toBeLessThan(EGG_REACH); expect(roll(fx, fz)).not.toBeNull(); expect(eggAt(fx, fz)?.x).toBe(x);
    expect(walk(CITY_START.x, CITY_START.z + 5, fx, fz)).toBeLessThan(3.01); // as near as the way leads
    expect(at).toBeLessThan(long); expect(Math.max(...cues.map((c) => c[0]))).toBeLessThan(long);
  });
  it('remembers what was found, and a set is whole with all of its things', () => {
    const north = EGGS.filter((e) => e.set === 'nord').map((e) => e.id); expect(whole(north, 'nord')).toBe(true); expect(whole(north.slice(1), 'nord')).toBe(false);
    expect(sanitizeGuide({ found: [...north, 'nothing', prizeOf('nord'), north[0]] }).found).toEqual([...north, prizeOf('nord')]);
  });
  it('says all of it in English, on paper and on the signs', () => {
    const shapes = ['EggShapes', 'EggKit'].map((f) => readFileSync(`src/world/view/${f}.ts`, 'utf8')).join('\n'), signs = [...shapes.matchAll(/(?:write\(c, |, w, h, |\? |: )'([^'#+=]*[A-Za-zÄÖÜäöü]{3,}[^'#]*)'(?=[,) ])/g)].map((m) => m[1]).filter((t) => /[A-ZÄÖÜ]{3}|^[A-Z(]/.test(t));
    expect(signs.length).toBeGreaterThan(40); for (const s of signs) if (s !== 'TAXI!') expect(SIGNS[s] ?? translate(s, 'en'), s).not.toBe(s);
    for (const text of [...Object.values(SETS), ...EXCUSES, ...EGGS.flatMap((e) => [e.title, e.riddle, e.act, e.text])]) { expect(translate(text, 'en'), text).not.toBe(text); expect(translate(text, 'en')).not.toMatch(/[äöüÄÖÜ]/); }
  });
});
