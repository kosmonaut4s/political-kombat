import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { AREA, SURF } from '@/world/city/format';
import { CAR, CARS, DECK, LONG, PILLAR, PILLARS, PLATFORM, railAt, railNear, ROUND, STATIONS, TRACK, trainAt, TRAINS, TURN } from '@/world/city/hochbahn';
import { placesIn } from '@/world/city/places';
import { CHUNK, type Chunk, chunkOf } from '@/world/core/chunk';
import { createMover } from '@/world/core/mover';
import { Passenger } from '@/world/guide/Passenger';
import { Ground } from '@/world/core/Ground';
import { BUS } from '@/world/view/city/CarsPosts';

const g = new Ground(), chunks = new Map<string, Chunk>();
beforeAll(() => {
  const D = 'public/assets/world/', list = JSON.parse(readFileSync(`${D}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
  // the pillars themselves are left out: they are what is looked at
  for (const [k, f] of Object.entries(list.chunks)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(D + f))).buffer, (x, z, h) => { const p = placesIn(x, z, h); return { ...p, solids: p.solids.filter((s) => s.top !== PILLAR_TOP) }; }); chunks.set(k, c); g.add(c); }
}, 90_000);
const PILLAR_TOP = 8.2;
/** What the ground is made of: 128 is the edge of the road (0) or of the water (2), an eighth of a metre each. */
const surf = (x: number, z: number, l: number) => { const c = chunks.get(`${chunkOf(x)}_${chunkOf(z)}`)!; return c.city!.a.surf[l * SURF * SURF + Math.round((z - c.cz * CHUNK) * 2) * SURF + Math.round((x - c.cx * CHUNK) * 2)]; };
const inside = (u: number) => { const p = railAt(u); return p.x < AREA.x1 - 1; }, first = railNear(243.75, 2217).u;
/** How far a pillar there would be from the road and the water, in metres; -1 where something stands. */
function room(u: number, side: number): number {
  const { x, z } = railAt(u, side), y = g.height(x, z); if (y === null || !g.clear(x, y + 1, z, PILLAR + 0.35) || !g.clear(x, y + 5, z, PILLAR + 0.2)) return -1;
  return Math.min((128 - surf(x, z, 0)) / 8, (128 - surf(x, z, 2)) / 8) - PILLAR;
}

describe('the elevated railway', () => {
  it('stands on pillars that are in nobody\'s way', () => {
    if (process.env.FEET) {
      const out: number[] = []; let u = first + 5;
      for (;;) {
        let best: [number, number, number] | null = null;
        for (let far = 22; far >= 12; far--) for (let side = -2; side <= 2; side += 0.5) { const r = room(u + far, side); if (r > 0.25 && (!best || Math.min(r, 0.9) - Math.abs(side) * 0.1 + far * 0.02 > best[2])) best = [u + far, side, Math.min(r, 0.9) - Math.abs(side) * 0.1 + far * 0.02]; }
        for (let far = 23; !best && far < 60; far++) for (let side = -3; side <= 3; side += 0.5) { const r = room(u + far, side); if (r > 0.25) { best = [u + far, side, 0]; break; } }
        if (!best || !inside(best[0] + 3)) break; out.push(best[0], best[1]); u = best[0];
      }
      for (u += 20; u < LONG; u += 20) out.push(u, 0);
const F = 'src/world/city/hochbahn.ts'; writeFileSync(F, readFileSync(F, 'utf8').replace(/const FOOT = \[.*?\];/, `const FOOT = [${out.join(', ')}];`)); return;
    }
    const all = PILLARS.filter(([u]) => inside(u)); expect(all.length).toBeGreaterThan(90);
    for (const [u, side] of all) expect(room(u, side), `${u}`).toBeGreaterThan(0.2);
    const gaps = PILLARS.slice(1).map(([u], i) => u - PILLARS[i][0]); expect(Math.max(...gaps)).toBeLessThan(45); expect(gaps.filter((v) => v > 30).length).toBeLessThan(8);
  });
  it('hits no house but its own stations, and every car fits below', () => {
    const low: string[] = [], hit: string[] = [];
    for (let u = first + 1; inside(u); u += 2) {
      for (const side of [-DECK, 0, DECK]) {
        const { x, y, z } = railAt(u, side), ground = g.height(x, z);
        if (ground !== null && surf(x, z, 0) > 128 && y - 0.9 - ground < BUS.low + BUS.high) low.push(`${u} ${(y - ground).toFixed(1)}`);
        for (const h of [-0.7, 1, 3]) if (!g.clear(x, y + h, z, 0.1)) hit.push(`${u} ${side} ${h}`);
      }
    }
    expect(low).toEqual([]); expect(hit).toEqual([]);
  });
  it('has bends that a train can take', () => { for (let u = 0; u < LONG - 12; u += 2) { const a = railAt(u).yaw, b = railAt(u + 10).yaw; expect(Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)))).toBeLessThan(0.16); } });
  it('runs trains that never jump or meet on one track, and stop at every platform', () => {
    expect(TURN).toBeGreaterThan(8); expect(TURN).toBeLessThan(ROUND / TRAINS - 10); expect(3584 % ROUND).toBe(0);
    const seen = new Set<number>(); let was = trainAt(0, 0);
    for (let t = 0.25; t <= ROUND; t += 0.25) {
      const o = trainAt(t, 0); expect(Math.abs(o.u - was.u)).toBeLessThan(4.3); expect(Math.abs(o.speed - was.speed)).toBeLessThan(0.3); if (o.at >= 0) seen.add(o.at); was = o;
      const all = Array.from({ length: TRAINS }, (_, k) => trainAt(t, k)); for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) if (a.dir === b.dir) expect(Math.abs(a.u - b.u)).toBeGreaterThan(CARS * CAR + 5);
    }
    expect([...seen].sort()).toEqual([0, 1, 2]); expect(CARS * CAR).toBeLessThan(PLATFORM * 2); expect(TRACK * 2 - 2.4).toBeGreaterThan(0.6);
    // whoever turns round does so where nobody sees it: in the hall, and behind the border
    expect(railAt(STATIONS[0].u + (CARS * CAR) / 2).x).toBeLessThan(243.75); expect(railAt(STATIONS[0].u - (CARS * CAR) / 2).x).toBeGreaterThan(186); expect(railAt(LONG - CARS * CAR - 4).x).toBeGreaterThan(AREA.x1 + 150);
  });
  it('takes people from every sign to another, whenever they come', () => {
    for (const [from, { door }] of STATIONS.entries()) for (let start = 0; start < ROUND; start += 37) {
      const p = new Passenger(), m = createMover(door.x, door.y, door.z, 0); expect(p.sign(door.x + 2, door.z)).toBe(from); p.ask(from); let off = -1, t = start, on = 0;
      for (; off < 0 && t < start + 400; t += 0.05) { off = p.update(t, m, true); if (p.aboard && !on) { on = t; p.out = start % 2 === 0; } }
      expect(on - start, `${from} ${start}`).toBeLessThan(ROUND / TRAINS + 25); expect(off, `${from} ${start}`).toBeGreaterThanOrEqual(0); expect(off).not.toBe(from); expect(m.y).toBeGreaterThan(9);
    }
    const p = new Passenger(), m = createMover(900, 0, 900, 0); p.ask(1); p.update(0, m, true); expect(p.waits).toBe(false);
  });
});
