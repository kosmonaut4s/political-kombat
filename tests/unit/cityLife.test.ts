import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { SURF } from '@/world/city/format';
import { CITY_START, placesIn, WAR_MEMORIAL } from '@/world/city/places';
import { STALLS } from '@/world/city/stalls';
import { CHUNK, type Chunk, chunkOf, keyOf, type Solid } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { RIVALS } from '@/world/fight/rivalList';
import { toMemorial } from '@/world/view/city/BuildingsShape';
import { Haunts } from '@/world/view/city/Life';
import { Fox } from '@/world/view/city/LifeFox';
import { Flocks } from '@/world/view/city/LifePigeons';
import { Workers } from '@/world/guide/workers';
import { ASIDE, CLEAR, Robots } from '@/world/view/city/LifeRobots';
import { EACH } from '@/world/view/city/LifeShape';
import { TABLES } from '@/world/view/city/LifeStalls';

const DIR = 'public/assets/world/', list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
const ground = new Ground(), haunts = new Haunts(), chunks = new Map<string, Chunk>();
beforeAll(() => { for (const [key, file] of Object.entries(list.chunks)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer, placesIn); chunks.set(key, c); ground.add(c); haunts.add(c); } });
/** The picture of the ground: road, green or water is above 128. */
const surf = (plane: number, x: number, z: number) => { const cx = chunkOf(x), cz = chunkOf(z); return chunks.get(keyOf(cx, cz))!.city!.a.surf[(plane * SURF + Math.round((z - cz * CHUNK) * 2)) * SURF + Math.round((x - cx * CHUNK) * 2)]; };
/** Where something of a stall is: to its right and before it. */
const at = (s: (typeof STALLS)[number], a: number, b: number): [number, number] => [s.x + a * Math.cos(s.turn) + b * Math.sin(s.turn), s.z + b * Math.cos(s.turn) - a * Math.sin(s.turn)];
/** Where the piece begins that `v` is in: solids are measured from there. */
const ox = (v: number) => chunkOf(v) * CHUNK;
const round = (r: number, n = 16) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * 6.2832) * r, Math.cos((i / n) * 6.2832) * r] as const);

describe('stalls', () => {
  it.each(STALLS.map((s) => [`${s.kind} at ${s.x}, ${s.z}`, s] as const))('%s has room on level stone', (_, s) => {
    const h = ground.height(s.x, s.z)!;
    // the van and its tables are clear of everything but what belongs to them
    // a stall at the edge of a piece has some of its things in the next one, which are measured from there
    const own = (o: Solid) => [-CHUNK, 0, CHUNK].some((dx) => [-CHUNK, 0, CHUNK].some((dz) => o.ring.every((_, i) => i % 2 || Math.hypot(o.ring[i] - s.x + ox(s.x) + dx, o.ring[i + 1] - s.z + ox(s.z) + dz) < 4.1)));
    for (const [a, b, r] of [[0, 0, 2.3], ...TABLES.map(([a, b]) => [a, b, 0.6])]) ground.near(...at(s, a, b), r, (o) => { if (o.base < h + 3 && !own(o)) expect.fail(`something stands within ${r} m`); });
    for (const r of [1, 2, 3, 4]) for (const [a, b] of round(r)) {
      expect(surf(1, s.x + a, s.z + b)).toBeLessThan(128); expect(surf(2, s.x + a, s.z + b)).toBeLessThan(128); if (r < 4) expect(surf(0, s.x + a, s.z + b)).toBeLessThan(128);
      expect(Math.abs(ground.height(s.x + a, s.z + b)! - h)).toBeLessThan(0.16);
    }
    // whoever queues does not stand in the road, and neither do the tables
    for (let far = 1; far <= 5; far++) expect(surf(0, ...at(s, 0, far))).toBeLessThan(128);
    for (const [a, b] of TABLES) expect(surf(0, ...at(s, a, b))).toBeLessThan(128);
  });
  it('are away from the opponents, the start and the memorials', () => {
    for (const s of STALLS) {
      for (const r of RIVALS) expect(Math.hypot(r.x - s.x, r.z - s.z), r.id).toBeGreaterThan(6);
      expect(Math.hypot(CITY_START.x - s.x, CITY_START.z - s.z)).toBeGreaterThan(12); expect(toMemorial(s.x, s.z)).toBeGreaterThan(60); expect(Math.hypot(WAR_MEMORIAL.x - s.x, WAR_MEMORIAL.z - s.z)).toBeGreaterThan(70);
    }
    expect(new Set(STALLS.map((s) => s.kind)).size).toBe(3);
  });
});

/** Lets something live for some seconds while the player goes from `x`, `z` with a speed. */
const live = (seconds: number, step: (dt: number, t: number) => void) => { for (let i = 0; i < seconds * 60; i++) step(1 / 60, i / 60); };

describe('pigeons', () => {
  it('sit on the pavement, burst up together when somebody comes too near, and land somewhere else', () => {
    const f = new Flocks(3, 14); let px = 0, pz = 296; live(5, (dt) => f.update(dt, haunts, px, pz));
    const flock = f.flocks.find((o) => o.there)!; expect(flock).toBeDefined(); expect(flock.birds.length).toBeGreaterThanOrEqual(8);
    for (const o of f.flocks) if (o.there && o.air < 0) for (const b of o.birds) { expect(surf(0, b.x, b.z)).toBeLessThan(132); expect(b.y).toBeCloseTo(ground.height(b.x, b.z)!, 1); }
    const { x, z } = flock; px = x + 1; pz = z; let high = 0, up = 0; live(1.5, (dt) => { f.update(dt, haunts, px, pz); high = Math.max(high, ...flock.birds.map((b) => b.y - ground.height(px, pz)!)); });
    expect(flock.air).toBeGreaterThan(1); expect(high).toBeGreaterThan(2); for (const b of flock.birds) if (b.bank) up++; expect(up).toBe(flock.birds.length);
    live(9, (dt) => f.update(dt, haunts, px, pz)); expect(flock.air).toBeLessThan(0); expect(Math.hypot(flock.x - x, flock.z - z)).toBeGreaterThan(5);
    for (const b of flock.birds) expect(Math.abs(b.y - ground.height(b.x, b.z)!)).toBeLessThan(0.05);
    const out = new Float32Array(f.size * EACH), n = f.write(out); expect(n).toBeGreaterThan(7); expect(out.every(Number.isFinite)).toBe(true);
  });
});

describe('delivery robots', () => {
  it('stay on the pavement for ten minutes and never stand still for long', () => {
    const r = new Robots(4), was = r.all.map(() => 0); let road = 0, seen = 0, stuck = 0;
    live(600, (dt, t) => { r.update(dt, haunts, 0, 296); if (Math.round(t * 60) % 60 === 0) for (const b of r.all) if (b.there) { seen++; if (surf(0, b.x, b.z) > 130) road++; } if (Math.round(t * 60) % 3600 === 3599) r.all.forEach((b, i) => { if (b.there && b.gone - was[i] < 5) stuck++; was[i] = b.gone; }); });
    expect(seen).toBeGreaterThan(1200); expect(road / seen).toBeLessThan(0.01); expect(stuck).toBeLessThan(4);
  });
  it('stop before somebody, look up, and go on', () => {
    const r = new Robots(1), [b] = r.all; live(4, (dt) => r.update(dt, haunts, 0, 296)); expect(b.there).toBe(true);
    const x = b.x + Math.sin(b.yaw) * 2.2, z = b.z + Math.cos(b.yaw) * 2.2, gone = b.gone; live(1.6, (dt) => r.update(dt, haunts, x, z)); expect(b.mood).toBeGreaterThan(0.9); expect(b.tilt).toBeGreaterThan(0.3); expect(b.gone - gone).toBeLessThan(0.6);
    let near = 9; live(9, (dt) => { r.update(dt, haunts, x, z); near = Math.min(near, Math.hypot(b.x - x, b.z - z)); }); expect(b.mood).toBeLessThan(0.1); expect(b.gone - gone).toBeGreaterThan(2); expect(near).toBeGreaterThan(0.45);
  });
  it('are not around a fight on the pavement, and do not roll into it', () => {
    const r = new Robots(4), fight = { x: 0, z: 296 }; live(20, (dt) => r.update(dt, haunts, 0, 296)); expect(r.all.some((b) => b.there && Math.hypot(b.x, b.z - 296) < CLEAR)).toBe(true);
    let seen = 0, inside = 0; live(300, (dt) => { r.update(dt, haunts, 0, 296, fight); for (const b of r.all) if (b.there) { seen++; if (Math.hypot(b.x - fight.x, b.z - fight.z) <= CLEAR) inside++; } });
    expect(seen).toBeGreaterThan(18000); expect(inside).toBe(0);
  });
  it('make room for the robots that work there, and go on', () => {
    const r = new Robots(4), w = new Workers(); r.workers = w.all; let met = 0, inside = 0, gone = 0;
    live(600, (dt, t) => { w.update(dt, t, (u, v) => haunts.height(u, v), 0, 330); r.update(dt, haunts, 0, 296); for (const b of r.all) if (b.there) for (const o of w.all) if (o.there) { const d = Math.hypot(b.x - o.x, b.z - o.z); if (d < 3) met++; if (d < ASIDE - 0.05) inside++; } gone = Math.max(...r.all.map((b) => b.gone)); });
    expect(met).toBeGreaterThan(200); expect(inside / met).toBeLessThan(0.02); expect(gone).toBeGreaterThan(60);
  });
});

describe('the fox', () => {
  it('trots through the grass, looks at somebody and is gone, and comes back', () => {
    const f = new Fox(), did = new Set<string>(); let far = 0, px = -335, pz = 60;
    live(240, (dt) => { f.update(dt, haunts, px, pz); did.add(f.does); if (f.does === 'trots') { if (!haunts.green(f.x, f.z)) far++; const d = Math.hypot(f.x - px, f.z - pz); if (d > 15) { px += ((f.x - px) / d) * 3 * dt; pz += ((f.z - pz) / d) * 3 * dt; } } });
    expect([...did].sort()).toEqual(['gone', 'looks', 'runs', 'trots']); expect(far).toBeLessThan(60);
  });
  it('is never seen on a square or at a memorial', () => {
    const f = new Fox(5); live(60, (dt) => f.update(dt, haunts, 0, 296)); expect(f.does).toBe('gone');
    expect(haunts.green(-470, 270)).toBe(false); expect(haunts.free(-60, 560, 1)).toBe(false);
  });
});
