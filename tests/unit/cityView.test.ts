import { readdirSync, readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { type BufferGeometry, DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { MEMORIAL, PROP, SIGN, SURF, unpack } from '@/world/city/format';
import { placesIn, toStill } from '@/world/city/places';
import { CHUNK, type Chunk } from '@/world/core/chunk';
import { blocksOf, BULB, BULB_SIZE, cables, housesOf, LOOK, MATTER, PART, toMemorial } from '@/world/view/city/BuildingsShape';
import { MAST, tent } from '@/world/view/city/LandmarksTent';
import { EACH, type Kind, KINDS, type Things, thingsOf } from '@/world/view/city/PropsNear';
import { crossings } from '@/world/view/city/Streets';

const DIR = 'public/assets/world/', open = (file: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer;
const list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string>; far: string };
const chunks = new Map<string, Chunk>(), things = new Map<string, Things>(), houses = new Map<string, ReturnType<typeof housesOf>>();
beforeAll(() => { for (const [key, file] of Object.entries(list.chunks)) { const c = readCity(open(file), placesIn); chunks.set(key, c); things.set(key, thingsOf(c)); houses.set(key, housesOf(c, true)); } }, 90_000);

/** All things of some kinds: x, y, z, turn and four values of their own. */
const all = (...kinds: Kind[]) => [...things].flatMap(([key, t]) => kinds.flatMap((kind) => Array.from({ length: t[kind].length / EACH }, (_, i) => ({ key, kind, at: t[kind].subarray(i * EACH, (i + 1) * EACH) }))));
/** The look of each house, by the number it was given by chance. */
function looks(g: BufferGeometry, from = 0, to = g.index!.count): Map<number, Set<number>> {
  const out = new Map<number, Set<number>>(), h = g.attributes.aHouse, i = g.index!;
  for (let k = from; k < to; k++) { const v = i.getX(k), seed = h.getZ(v); let s = out.get(seed); if (!s) out.set(seed, (s = new Set())); s.add(h.getW(v)); }
  return out;
}
/** The picture of the ground as Streets keeps it: four values for each sample. */
const ground = (c: Chunk) => { const { surf } = c.city!.a, px = new Uint8Array(SURF * SURF * 4); for (let i = 0; i < SURF * SURF; i++) for (let p = 0; p < 4; p++) px[i * 4 + p] = surf[p * SURF * SURF + i]; return px; };

describe('houses', () => {
  it('have corners that can be drawn: finite places, a direction for each, no index beyond the end', () => {
    for (const [key, { geometry: g }] of houses) {
      const { position, normal } = g.attributes, index = g.index!; let broken = 0;
      for (let i = 0; i < position.count; i++) if (!Number.isFinite(position.getX(i) + position.getY(i) + position.getZ(i)) || Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1) > 0.03) broken++;
      for (let i = 0; i < index.count; i++) if (index.getX(i) >= position.count) broken++;
      expect(broken, key).toBe(0);
    }
  });
  it('have no sign where it has to be still', () => {
    for (const [key, c] of chunks) { const { signs } = c.city!.a; for (let o = 0; o < signs.length; o += 9) expect(toStill((c.cx * CHUNK) + signs[o] / 100, c.cz * CHUNK + signs[o + 2] / 100), key).toBeGreaterThan(0); }
  });
  it('have no balcony in the way of a sign that sticks out', () => {
    let blades = 0, balconies = 0; const crossed: string[] = [];
    for (const [key, c] of chunks) {
      const { signs } = c.city!.a, { index, attributes: { position: p, aWall: w } } = houses.get(key)!.geometry, found: number[] = [];
      for (let k = 0; k < index!.count; k += 3) { const v = index!.getX(k); if ((w.getW(v) & PART) && w.getY(v) === MATTER.balcony) found.push(k); }
      balconies += found.length;
      for (let o = 0; o < signs.length; o += 9) if (signs[o + 6] === SIGN.blade) {
        blades++; const sin = Math.sin(signs[o + 3] / 1e4), cos = Math.cos(signs[o + 3] / 1e4), half = signs[o + 5] / 200, deep = signs[o + 4] / 200 + 0.2;
        for (const k of found) {
          let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, d0 = Infinity, d1 = -Infinity;
          for (let i = 0; i < 3; i++) { const v = index!.getX(k + i), dx = p.getX(v) - signs[o] / 100 + CHUNK / 2, dz = p.getZ(v) - signs[o + 2] / 100 + CHUNK / 2, x = dx * cos - dz * sin, y = p.getY(v) - signs[o + 1] / 100; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); const d = dx * sin + dz * cos; d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
          if (d0 < deep && d1 > -deep && x0 < 0.9 && x1 > -0.9 && y0 < half && y1 > -half) crossed.push(`${key} ${o / 9}`);
        }
      }
    }
    expect(blades).toBeGreaterThan(100); expect(balconies).toBeGreaterThan(1000); expect(crossed).toEqual([]);
  });
  it('stay below the tent of the Sony Center', () => {
    const sails = new Mesh(tent(true), new MeshBasicMaterial({ side: DoubleSide })), ray = new Raycaster(), from = new Vector3(), down = new Vector3(0, -1, 0), tops = new Map<string, [number, number, number]>(), through: string[] = [];
    for (const [key, { geometry: { index, attributes: { position: p } } }] of houses) {
      const [cx, cz] = key.split('_').map(Number);
      for (const v of new Set(index!.array)) {
        const x = (cx + 0.5) * CHUNK + p.getX(v) - MAST.x, z = (cz + 0.5) * CHUNK + p.getZ(v) - MAST.z, y = p.getY(v), k = `${x.toFixed(0)} ${z.toFixed(0)}`; if (y > 44 && Math.hypot(x, z) < 80 && y > (tops.get(k)?.[1] ?? 0)) tops.set(k, [x, y, z]);
      }
    }
    for (const [k, [x, y, z]] of tops) { ray.set(from.set(x, 200, z), down); const hit = ray.intersectObject(sails)[0]; if (hit && hit.point.y < y) through.push(`${k}: ${(y - hit.point.y).toFixed(1)}`); }
    expect(tops.size).toBeGreaterThan(50); expect(through).toEqual([]);
  });
  it('leave the small things out for weak devices', () => {
    let fine = 0, plain = 0;
    for (const [key, c] of chunks) { const p = housesOf(c, false); plain += p.geometry.index!.count; fine += houses.get(key)!.geometry.index!.count; for (let i = 3; i < p.bulbs.length; i += BULB_SIZE) expect(p.bulbs[i]).toBe(BULB.red); }
    expect(plain).toBeLessThan(fine * 0.9);
  });
  it('put no light near the memorial, neither on a roof nor on a cable', () => {
    let n = 0;
    for (const [key, { bulbs }] of houses) { const c = chunks.get(key)!; for (let i = 0; i < bulbs.length; i += BULB_SIZE) { n++; expect(toMemorial((c.cx + 0.5) * CHUNK + bulbs[i], (c.cz + 0.5) * CHUNK + bulbs[i + 2])).toBeGreaterThan(60); } }
    expect(n).toBeGreaterThan(500);
  });
  it('span cables only over narrow streets, between walls that look at each other', () => {
    const h = { foot: 0, high: 20, seed: 7, look: LOOK.old, bits: 0 }, out = { put: () => 0, tri: () => undefined };
    // from (0, 0) to the south and, `far` metres further, from (30, far) back to the north
    const lights = (far: number, may = true, turned = -1) => { const bulbs: number[] = []; cables(out, [{ x: 0, z: 0, tx: 1, tz: 0, nx: 0, nz: 1, wide: 30, eaves: 18, h }, { x: 30, z: far, tx: -1, tz: 0, nx: 0, nz: turned, wide: 30, eaves: 18, h }], bulbs, () => may); return bulbs; };
    const some = lights(14); expect(some.length).toBeGreaterThan(5 * BULB_SIZE); expect(some.length % BULB_SIZE).toBe(0);
    for (let i = 0; i < some.length; i += BULB_SIZE) { expect(some[i + 1]).toBeGreaterThan(4.5); expect(some[i + 2]).toBeGreaterThan(0); expect(some[i + 2]).toBeLessThan(14); }
    expect(lights(40)).toEqual([]); expect(lights(14, false)).toEqual([]); expect(lights(14, true, 1)).toEqual([]);
  });
});

describe('the horizon', () => {
  it('shows each house the way it looks from near', () => {
    const { info, arrays } = unpack(open(list.far)), { geometry, parts } = blocksOf({ parts: (info as { parts: Record<string, [number, number]> }).parts, a: arrays }); let same = 0; const other: string[] = [];
    for (const [key, [start, count]] of parts) {
      const near = houses.get(key); if (!near) continue;
      const known = looks(near.geometry);
      for (const [seed, set] of looks(geometry, start, start + count)) { const l = known.get(seed); if (l) for (const look of set) if (l.has(look)) same++; else other.push(`${key}: ${seed}`); }
    }
    // heights are rounded differently: a house right at the limit between two kinds may fall on either side
    expect(same).toBeGreaterThan(300); expect(other.length / same, other.join(', ')).toBeLessThan(0.01);
  });
});

describe('things in the streets', () => {
  const NEW: readonly Kind[] = ['vending', 'bins', 'site', 'scooter', 'bike', 'moto', 'hover', 'noentry', 'fungi'];
  it('come in every kind, each of them whole', () => { for (const kind of KINDS) { const n = all(kind); expect(n.length, kind).toBeGreaterThan(0); for (const { at } of n) expect(at.every(Number.isFinite)).toBe(true); } });
  it('put on no show within sixty metres of the memorial', () => {
    for (const { kind, at } of all(...NEW, 'lit', 'uplit')) expect(toMemorial(at[0], at[2]), kind).toBeGreaterThan(60);
    expect(toMemorial((MEMORIAL.x0 + MEMORIAL.x1) / 2, MEMORIAL.z0)).toBe(0); expect(toMemorial(MEMORIAL.x1 + 30, MEMORIAL.z1 + 40)).toBe(50);
  });
  it('stand in front of the walls and not in them', () => {
    let within = 0; const n = all('vending', 'bins', 'site');
    for (const { key, at } of n) {
      const c = chunks.get(key)!, x = at[0] - c.cx * CHUNK + Math.sin(at[3]) * 0.6, z = at[2] - c.cz * CHUNK + Math.cos(at[3]) * 0.6;
      if (c.solids.some(({ ring, base, top }) => {
        if (at[1] + 1 < base || at[1] + 1 > top) return false;
        let inside = false; for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) if (ring[i + 1] > z !== ring[j + 1] > z && x < ((ring[j] - ring[i]) * (z - ring[i + 1])) / (ring[j + 1] - ring[i + 1]) + ring[i]) inside = !inside;
        return inside;
      })) within++;
    }
    expect(n.length).toBeGreaterThan(40); expect(within / n.length).toBeLessThan(0.05);
  });
  it('lie on the pavement and grow in the woods', () => {
    const at = (key: string, plane: number, x: number, z: number) => { const c = chunks.get(key)!; return c.city!.a.surf[(plane * SURF + Math.round((z - c.cz * CHUNK) * 2)) * SURF + Math.round((x - c.cx * CHUNK) * 2)]; };
    for (const { key, at: [x, , z] } of all('scooter', 'bike', 'moto', 'hover')) { expect(at(key, 0, x, z)).toBeLessThan(128); expect(at(key, 2, x, z)).toBeLessThan(128); }
    // beside a tree at the edge they may stand in the next piece, and this one does not know the ground there
    for (const { key, at: [x, , z] } of all('fungi')) { const c = chunks.get(key)!, u = x - c.cx * CHUNK, v = z - c.cz * CHUNK; if (Math.min(u, v) > 1 && Math.max(u, v) < CHUNK - 1) expect(at(key, 0, x, z)).toBeLessThan(128); }
    // one sign for each road that is closed, and not one for every bollard
    const signs = all('noentry'); for (const { key, at: [x, , z] } of signs) { expect(at(key, 0, x, z)).toBeGreaterThan(128); expect(signs.filter(({ at: s }) => Math.hypot(s[0] - x, s[2] - z) < 10).length).toBe(1); }
  });
});

describe('crossings of light', () => {
  it('are drawn only on roads, and only where there are traffic lights', () => {
    let drawn = 0;
    for (const [key, c] of chunks) {
      const { props } = c.city!.a, was = ground(c), px = was.slice(); crossings(px, props); let wrong = 0;
      const lights: [number, number][] = []; for (let i = 0; i < props.length; i += 5) if (props[i + 4] === PROP.signal) lights.push([props[i] / 50, props[i + 2] / 50]);
      for (let i = 0; i < SURF * SURF; i++) {
        if (px[i * 4 + 1] === was[i * 4 + 1]) continue;
        drawn++; if (was[i * 4] <= 128 || !lights.some(([x, z]) => Math.hypot(x - (i % SURF), z - Math.floor(i / SURF)) < 80)) wrong++;
      }
      expect(wrong, key).toBe(0);
    }
    expect(drawn).toBeGreaterThan(1000);
  });
  it('are left out without traffic lights', () => { const px = ground(chunks.get('0_1')!), was = px.slice(); crossings(px, []); expect(px).toEqual(was); });
});

it('has a piece for every file', () => { expect(readdirSync(DIR).filter((f) => /^-?\d+_-?\d+\./.test(f)).length).toBeGreaterThanOrEqual(chunks.size); });
