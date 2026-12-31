import { expect, it } from 'vitest';
import { AREA, toStill } from '@/world/city/format';
import { Ground } from '@/world/core/Ground';
import { createMover, move, type Mover } from '@/world/core/mover';
import { BENCH, inRoom, offerAt, PLATFORM, platformOf, roomAt, ROOMS, SPINES, underChunk } from '@/world/under/area';
import { LINES, ride, STATIONS, TUNNELS } from '@/world/under/net';

it('every station lies below the city that is there, and its stair is not at a memorial', () => {
  for (const { id, x, z } of STATIONS) { expect(x > AREA.x0 && x < AREA.x1 && z > AREA.z0 && z < AREA.z1, id).toBe(true); expect(toStill(x, z), id).toBeGreaterThan(20); }
  expect(new Set(STATIONS.map((s) => s.id)).size).toBe(STATIONS.length);
});
it('stops of a line are as far from each other as in the real city', () => { for (const t of TUNNELS) { expect(t.long, `${t.a} ${t.b}`).toBeGreaterThan(250); expect(t.long, `${t.a} ${t.b}`).toBeLessThan(1100); } });
it('one gets from every station to every other one, and changes where two lines meet', () => {
  for (const a of STATIONS) for (const b of STATIONS) expect(ride(a.id, b.id)?.at(-1)).toBe(b.id);
  expect(ride('friedrichstrasse', 'museumsinsel')).toEqual(['friedrichstrasse', 'unter-den-linden', 'museumsinsel']);
  expect(LINES.flatMap((l) => l.stops)).toEqual(expect.arrayContaining(STATIONS.map((s) => s.id)));
});

const ground = async () => { const g = new Ground(); for (let cx = -5; cx < 12; cx++) for (let cz = -5; cz < 12; cz++) { const c = await underChunk(cx, cz); if (c) g.add(c); } return g; };
/** Walks to a place in a straight line; how far from it somebody has come to a stop. */
const walk = (g: Ground, m: Mover, x: number, z: number, seconds: number) => { for (let i = 0; i < seconds * 60 && Math.hypot(x - m.x, z - m.z) > 0.5; i++) { const d = Math.hypot(x - m.x, z - m.z); move(m, { x: (x - m.x) / d, z: (z - m.z) / d, run: true, jump: false }, g); } return Math.hypot(x - m.x, z - m.z); };

it('one can walk from the platform down to the rails and through every tunnel to the next platform, on both floors', async () => {
  const g = await ground();
  for (const { id: line, stops } of LINES) for (let i = 1; i < stops.length; i++) {
    const p = ROOMS.find((r) => r.line === line && r.id === stops[i - 1])!, q = ROOMS.find((r) => r.line === line && r.id === stops[i])!, at = platformOf(stops[i - 1], line), m = createMover(at.x, at.y, at.z, at.heading), name = `${line} ${stops[i - 1]} ${stops[i]}`;
    // past the benches, the columns and the stairs, down the steps at the end, through the tunnel and up again
    for (const [r, a, c, y] of [[p, -16, 1.25, PLATFORM.high], [p, 0, 1.25, PLATFORM.high], [p, 18, 3.35, PLATFORM.high], [p, 57, 3.35, 0]] as const) { const [x, z] = inRoom(r, a, c); expect(walk(g, m, x, z, 260), `${name} ${a}`).toBeLessThan(0.6); expect(m.y, `${name} ${a}`).toBeCloseTo(r.floor + y, 1); }
    const { at: middle, halls } = SPINES.find((s) => s.line === line)!; for (const [x, z] of middle.slice(halls[i - 1] + 1, halls[i] + 1)) expect(walk(g, m, x, z, 260), `${name} ${x} ${z}`).toBeLessThan(0.6);
    for (const [r, a, c, y] of [[q, -57, 0, 0], [q, -57, 3.35, 0], [q, -18, 3.35, PLATFORM.high], [q, -3, 0, PLATFORM.high]] as const) { const [x, z] = inRoom(r, a, c); expect(walk(g, m, x, z, 260), `${name} ${a}`).toBeLessThan(0.6); expect(m.y, `${name} ${a}`).toBeCloseTo(r.floor + y, 1); }
  }
}, 60_000);
it('one can sit down on either side of every bench, and buy something at the kiosk and at the machines', () => {
  for (const r of ROOMS.filter((e) => e.id)) {
    const y = r.floor + PLATFORM.high, at = (a: number, c: number) => { const [x, z] = inRoom(r, a, c); return offerAt(x, y, z, 1.5); };
    for (const m of BENCH.at) for (const c of [-1.1, 1.1]) { const o = at(m + 0.5, c)!, [x, z] = inRoom(r, m, Math.sign(c) * 0.2), [fx, fz] = inRoom(r, m, Math.sign(c) * 1.2); expect(o.kind).toBe('bench'); expect(Math.hypot(o.x - x, o.z - z)).toBeLessThan(0.01); expect(Math.sin(o.turn) * (fx - x) + Math.cos(o.turn) * (fz - z)).toBeCloseTo(1, 3); }
    expect([at(0, 1.2)?.kind, at(18, -1)?.kind, at(-18, 1)?.kind, at(6, 1), at(-14, 0), at(0, 3)]).toEqual(['stall', 'vending', 'vending', null, null, null]);
  }
});
it('nobody gets out through a wall or up to the other floor, not even with a leap', async () => {
  const g = await ground(); let seed = 7; const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const r of ROOMS) for (let n = 0; n < 6; n++) {
    const [x, z] = inRoom(r, (chance() * 1.6 - 0.8) * r.long, (chance() * 1.4 - 0.7) * r.wide), m = createMover(x, r.floor + (r.id ? PLATFORM.high : 0), z), a = chance() * 6.28;
    for (let i = 0; i < 420; i++) move(m, { x: Math.sin(a), z: Math.cos(a), run: true, jump: i % 40 === 0, leap: 5, speed: 2 }, g);
    expect(roomAt(m.x, m.y, m.z)?.floor, `${r.line} ${r.id} ${n}: ${[m.x, m.y, m.z].map(Math.round)}`).toBe(r.floor);
  }
}, 60_000);
it('two lines on the same floor never run into each other', () => {
  for (const r of ROOMS) for (let a = -r.long; a <= r.long; a += 4) for (const c of [-r.wide, 0, r.wide]) { const [x, z] = inRoom(r, a, c); for (const o of ROOMS) if (o.line !== r.line && o.floor === r.floor) expect(Math.abs((x - o.x) * o.dx + (z - o.z) * o.dz) < o.long + 2 && Math.abs((z - o.z) * o.dx - (x - o.x) * o.dz) < o.wide + 2, `${r.line} ${r.id} ${o.line} ${o.id}`).toBe(false); }
});
