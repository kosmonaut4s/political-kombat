import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { within } from '@/world/city/life';
import { placesIn } from '@/world/city/places';
import { chunkOf, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { calm } from '@/world/fight/passerby';
import { AGAIN, BAGS, CATCH, FLEES, Hunt, LOBBY, NOTICES, PACE, PUFFS, REST, Runner, WORN } from '@/world/guide/lobby';
import { translate } from '@/i18n';
import { sanitizeGuide } from '@/store/guide';

const ground = new Ground(), DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
for (let cx = chunkOf(LOBBY.x - LOBBY.r); cx <= chunkOf(LOBBY.x + LOBBY.r); cx++) for (let cz = chunkOf(LOBBY.z - LOBBY.r); cz <= chunkOf(LOBBY.z + LOBBY.r); cz++) { const k = keyOf(cx, cz); if (chunks[k]) ground.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + chunks[k]))).buffer, placesIn)); }
/** always the same luck */
const dice = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const DT = 1 / 30, at = (x: number, z: number, foot = true) => ({ x, y: ground.height(x, z) ?? 0, z, foot });

describe('the briefcases of the lobby', () => {
  it('have a place to walk about in, far from each other, and something to say in every language', () => {
    for (const b of BAGS) { expect(ground.height(b.x, b.z), b.id).not.toBeNull(); expect(within(LOBBY, b.x, b.z)).toBeGreaterThan(0.95); expect(calm(b.x, b.z)).toBe(false); for (const o of BAGS) if (o !== b) expect(Math.hypot(o.x - b.x, o.z - b.z), `${b.id} ${o.id}`).toBeGreaterThan(70); }
    expect(new Set(BAGS.map((b) => b.id)).size).toBe(7); for (const s of [...BAGS.flatMap((b) => [b.cry, b.law]), ...PUFFS, AGAIN]) for (const l of ['en', 'lt', 'ru'] as const) expect(translate(s, l), `${l}: ${s}`).not.toBe(s);
  });
  it('stroll about for minutes without getting stuck, into the river or to a memorial', () => {
    for (const [i, b] of BAGS.entries()) {
      const r = new Runner(b, ground, dice(i + 7)); let way = 0, far = 0;
      for (let t = 0; t < 180; t += DT) { const { x, z } = r; r.update(DT, at(b.x + 60, b.z)); way += Math.hypot(r.x - x, r.z - z); far = Math.max(far, Math.hypot(r.x - b.x, r.z - b.z)); expect(within(LOBBY, r.x, r.z)).toBeGreaterThan(0.85); expect(calm(r.x, r.z)).toBe(false); expect(Math.abs(ground.height(r.x, r.z)! - r.y)).toBeLessThan(0.4); if (r.mood !== 'strolls') break; }
      expect(way, b.id).toBeGreaterThan(r.mood === 'strolls' ? 150 : 2); expect(far, b.id).toBeLessThan(70);
    }
  });
  it('run from whoever comes near faster than they can run, and are caught once they are out of breath', () => {
    const took: number[] = [];
    for (const [i, b] of BAGS.entries()) for (let n = 0; n < 4; n++) {
      const r = new Runner(b, ground, dice(i * 10 + n + 1)), a = (n * Math.PI) / 2; let p = { x: b.x + Math.sin(a) * 22, z: b.z + Math.cos(a) * 22 }, t = 0, cried = 0;
      for (; t < 90 && r.mood !== 'caught'; t += DT) { const dx = r.x - p.x, dz = r.z - p.z, d = Math.hypot(dx, dz) || 1, nx = p.x + (dx / d) * 5 * DT, nz = p.z + (dz / d) * 5 * DT; p = { x: nx, z: nz }; r.update(DT, at(p.x, p.z)); if (r.cried) cried++; }
      expect(r.mood, `${b.id} from side ${n}`).toBe('caught'); expect(cried).toBe(1); took.push(t);
    }
    took.sort((a, b) => a - b); expect(took[Math.floor(took.length / 2)]).toBeGreaterThan(5); expect(took.at(-1)).toBeLessThan(45);
    expect(PACE.flees).toBeGreaterThan(5); expect(PACE.worn * WORN).toBeLessThan(5 * WORN - (PACE.flees - 5) * FLEES); expect(CATCH.fresh).toBeLessThan(CATCH.worn); expect(NOTICES).toBeGreaterThan(8);
  });
  it('are not caught out of a car or while a film runs', () => {
    const r = new Runner(BAGS[0], ground, dice(3)); r.update(DT, at(BAGS[0].x, BAGS[0].z, false)); expect(r.mood).not.toBe('caught'); const s = new Runner(BAGS[0], ground, dice(3)); for (let t = 0; t < 3; t += DT) s.update(DT, null); expect(s.mood).toBe('strolls');
  });
  it('all set out again a while after the last one, and a save keeps those that were caught', () => {
    const h = new Hunt(ground, BAGS.slice(1).map((b) => b.id), dice(5)); expect(h.left).toBe(1); expect(h.nearest(0, 0)!.bag.id).toBe('essen'); const one = h.runners[0]; h.update(DT, at(one.x, one.z)); expect(one.got).toBe(true); expect(h.won).toBe(true); expect(h.nearest(0, 0)).toBeNull();
    h.update(DT, null); expect(h.won).toBe(false); for (let t = 0; t < REST - 1; t += 0.5) h.update(0.5, null); expect(h.again).toBe(false); let again = false; for (let t = 0; t < 2; t += 0.5) { h.update(0.5, null); again ||= h.again; } expect(again).toBe(true); expect(h.left).toBe(7);
    const back = new Hunt(ground, BAGS.map((b) => b.id)); expect(back.left).toBe(0); back.update(DT, null); expect(back.won).toBe(false);
  });
  it('stay caught in the save, and nobody writes others into it', () => {
    expect(sanitizeGuide({ bags: ['essen', 'essen', 'x', 3], hunts: 2.6 })).toMatchObject({ bags: ['essen'], hunts: 2 }); expect(sanitizeGuide({ bags: 'essen', hunts: -1 })).toMatchObject({ bags: [], hunts: 0 });
  });
});
