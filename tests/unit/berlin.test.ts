import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { locate } from '@/world/plan/locate';
import { AREA, KIND, pack, SURF, unpack } from '@/world/city/format';
import { CITY_START, placesIn } from '@/world/city/places';
import { type Chunk, chunkOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { BODY, floor } from '@/world/core/mover';

const DIR = 'public/assets/world/', list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string>; far: string; map: string };
const open = (file: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer;
const chunks = new Map<string, Chunk>(), g = new Ground();
beforeAll(() => { for (const [key, file] of Object.entries(list.chunks)) { const c = readCity(open(file), placesIn); chunks.set(key, c); g.add(c); } });

/** Somebody who is `jump` metres above `from` can come down here; where their feet are then. */
function land(x: number, z: number, from: number, jump: number): number | null {
  const y = floor(g, x, from + jump, z);
  if (y === null) return null;
  let free = true;
  g.near(x, z, BODY.radius, (s) => { if (s.top > y + BODY.step && s.base < y + BODY.height) free = false; });
  return free ? y : null;
}
const room = (x: number, z: number, from: number) => { const y = land(x, z, from, 0); return y !== null && Math.abs(y - from) < 1.2 ? y : null; }, jumpTo = (x: number, z: number, from: number) => land(x, z, from, 1);
/** Can one walk from here to there? Goes in steps of a metre, always first where it is nearest to the goal. */
function reach([ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]): boolean {
  const seen = new Set<string>(), rows: [number, number, number][][] = [], put = (x: number, z: number, y: number) => { (rows[Math.round(Math.hypot(x - bx, z - bz))] ??= []).push([x, z, y]); };
  put(ax, az, g.height(ax, az)!);
  for (let k = 0; k < rows.length;) {
    const at = rows[k]?.pop();
    if (!at) { k++; continue; }
    if (k <= 2) return true;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = at[0] + dx, z = at[1] + dz, key = `${x},${z}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const y = room(x, z, at[2]);
      if (y !== null && room(at[0] + dx / 2, at[1] + dz / 2, at[2]) !== null) { put(x, z, y); k = Math.min(k, Math.round(Math.hypot(x - bx, z - bz))); }
    }
  }
  return false;
}

describe('a stored piece of the city', () => {
  it('comes back as it was, whatever kind of numbers it holds', () => {
    const a = { one: Int8Array.of(-3, 4, 5), two: Uint16Array.of(1, 65535, 7), three: Uint32Array.of(4e9), four: Int16Array.of(-32768) }, { info, arrays } = unpack(pack({ cx: -4, name: 'Straße' }, a).buffer as ArrayBuffer);
    expect(info).toEqual({ cx: -4, name: 'Straße' }); expect(arrays).toEqual(a);
    // stored as differences, once and twice, and over the edge of what the numbers can hold
    expect(unpack(pack({}, a, { one: [1], two: [2, 1], four: [3] }).buffer as ArrayBuffer).arrays).toEqual(a);
  });
  it('is refused when it is something else', () => { expect(() => unpack(new TextEncoder().encode('<!doctype html><html></html>').buffer as ArrayBuffer)).toThrow('Teil der Welt'); });
  it('lies there under the name that the list has for it, and nothing else does', () => {
    expect(readdirSync(DIR).sort()).toEqual([...Object.values(list.chunks), list.far, list.map, 'manifest.json'].sort());
    expect(chunks.size).toBe(((AREA.x1 - AREA.x0) * (AREA.z1 - AREA.z0)) / 250 ** 2);
  });
  it('fits together with its neighbours', () => {
    for (const c of chunks.values()) {
      expect(c.city!.a.surf.length).toBe(4 * SURF * SURF);
      const e = chunks.get(`${c.cx + 1}_${c.cz}`);
      if (e) for (let j = 0; j <= 50; j++) expect(c.heights[j * 51 + 50]).toBe(e.heights[j * 51]);
    }
  });
});

describe('Berlin', () => {
  it('has its buildings where they are and as high as they are', () => {
    const high = (x: number, z: number) => { let top = -Infinity; g.near(x, z, 0.1, (s) => { top = Math.max(top, s.top); }); return top - g.height(x, z)!; };
    expect(high(-275, 1033)).toBeGreaterThan(95); expect(high(-275, 1033)).toBeLessThan(110); // the brick tower at Potsdamer Platz, 103 m
    expect(high(-654, -144)).toBeGreaterThan(30); expect(high(-654, -144)).toBeLessThan(42); // the Chancellery, 36 m
    const stones = [...chunks.values()].reduce((n, c) => n + c.city!.a.kind.filter((k) => k === KIND.memorial).length, 0);
    expect(stones).toBeGreaterThan(2500); expect(stones).toBeLessThanOrEqual(2711);
  });

  it('can be walked through, from the gate to every famous place and over the Spree', () => {
    const start = [CITY_START.x, CITY_START.z] as const;
    expect(room(...start, g.height(...start)!)).not.toBeNull();
    const goals = { 'Straße des 17. Juni, through the gate': [-130, 303], Reichstag: [-262, 40], Kanzleramt: [-560, -140], 'Potsdamer Platz': [-190, 1040], Mahnmal: [-70, 560], 'Unter den Linden': [330, 285], 'north of the Spree': [93, -160], 'over the old border in the west': [-1100, 385], 'over the old border in the north': [-600, -560], 'Neue Synagoge': [1083, -604], Volksbühne: [2229, -796], 'Schloss Bellevue': [-1660, 163] } as const;
    expect(Object.entries(goals).filter(([, to]) => !reach(start, to)).map(([name]) => name)).toEqual([]);
  });

  it('lets nobody into the river or a pond, wherever they come from and however they jump', () => {
    const W = AREA.x1 - AREA.x0, H = AREA.z1 - AREA.z0, high = new Float32Array(W * H).fill(NaN), first = (297 - AREA.z0) * W + CITY_START.x - AREA.x0, open = [first], wet: string[] = [];
    high[first] = g.height(CITY_START.x, 297)!;
    for (let k = open.pop(); k !== undefined; k = open.pop()) {
      const i = k % W, j = Math.floor(k / W), x = i + AREA.x0, z = j + AREA.z0, c = chunks.get(`${chunkOf(x)}_${chunkOf(z)}`)!, water = c.city!.a.surf[2 * SURF * SURF + (z - c.cz * 250) * 2 * SURF + (x - c.cx * 250) * 2];
      if (water > 136) { wet.push(`${x} ${z}`); continue; }
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const u = i + a, v = j + b, n = v * W + u;
        if (u < 0 || v < 0 || u >= W || v >= H || !Number.isNaN(high[n]) || (water && jumpTo(x + a / 2, z + b / 2, high[k]) === null)) continue;
        const y = water ? jumpTo(x + a, z + b, high[k]) : g.height(x + a, z + b); // eight metres from any water houses do not matter
        if (y !== null) { high[n] = y; open.push(n); }
      }
    }
    expect(wet).toEqual([]);
    expect(high.filter((y) => !Number.isNaN(y)).length).toBeGreaterThan(14_000_000); // it has really been everywhere
  });

  it('finds what is near with its squares exactly as if it looked at everything', () => {
    for (let i = 0; i < 25; i++) {
      const x = -990 + ((i * 377.7) % 1480), z = -490 + ((i * 611.3) % 1730), r = 0.3 + (i % 7), found = new Set<object>(), all = new Set<object>(), c = chunks.get(`${chunkOf(x)}_${chunkOf(z)}`)!, alone = new Ground();
      g.near(x, z, r, (s) => { if (c.solids.includes(s)) found.add(s); });
      for (const s of c.solids) { alone.add({ ...c, solids: [s] }); alone.near(x, z, r, () => { all.add(s); }); }
      expect(found).toEqual(all);
    }
  });
});

describe('what somebody says something about', () => {
  it('is the same house from every side and every piece of the city, and a famous place by its name', () => {
    expect(locate(g, -34, 288, 0, 'Pariser Platz')).toMatchObject({ key: 'gate', title: 'Brandenburger Tor', calm: false });
    expect(locate(g, -118, 476, 0, null).calm).toBe(true);
    const seen = new Map<string, number>(); let corner = 0;
    for (let x = -950; x < 1400; x += 45) for (let z = -400; z < 1100; z += 45) {
      if (!g.clear(x, (g.height(x, z) ?? 0) + 1.5, z, 0.4)) continue;
      const at = locate(g, x, z, 1, 'Straße'), again = locate(g, x + 0.2, z, 1, 'Straße'); expect(at.key).toMatch(/^(?:[a-z]{3,20}|[bp]:-?\d{1,4}:-?\d{1,4})$/);
      if (at.key.startsWith('p:')) corner++; else seen.set(at.key, (seen.get(at.key) ?? 0) + 1); if (again.key === at.key) seen.set('same', (seen.get('same') ?? 0) + 1); else seen.set('other', (seen.get('other') ?? 0) + 1);
    }
    expect(seen.size).toBeGreaterThan(100); expect(corner).toBeGreaterThan(20); expect(seen.get('same')!).toBeGreaterThan(20 * (seen.get('other') ?? 0));
    // whoever stands between two houses means the one they look at
    let turned = 0, two = 0; for (let x = 100; x < 900; x += 12) for (let z = 300; z < 900; z += 12) { const a = locate(g, x, z, 0, null), b = locate(g, x, z, Math.PI, null); if (!a.key.startsWith('b') || !b.key.startsWith('b') || a.key === b.key) continue; two++; if (a.z > b.z) turned++; }
    expect(two).toBeGreaterThan(20); expect(turned / two).toBeGreaterThan(0.85);
  });
});
