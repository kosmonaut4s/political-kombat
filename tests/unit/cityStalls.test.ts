import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { ARRIVAL_SPOT, FINALE_SPOT, SIGHTS } from '@/world/cinema/sights';
import { readCity } from '@/world/city/City';
import { SURF } from '@/world/city/format';
import { BOARDS, CITY_START, placesIn, STALL_PLAN } from '@/world/city/places';
import { type Stall, STALLS } from '@/world/city/stalls';
import { CHUNK, type Chunk, chunkOf, keyOf } from '@/world/core/chunk';
import { standing } from '@/world/core/fly';
import { Ground } from '@/world/core/Ground';
import { BODY, createMover, move } from '@/world/core/mover';
import { RIVALS } from '@/world/fight/rivalList';
import { findSpot } from '@/world/fight/spot';
import { Crowd } from '@/world/people/crowd';
import { BODY as APART } from '@/world/people/routes';
import { TABLES } from '@/world/view/city/LifeStalls';

const DIR = 'public/assets/world/', list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
const ground = new Ground(), chunks = new Map<string, Chunk>();
beforeAll(() => { for (const [key, file] of Object.entries(list.chunks)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer, placesIn); chunks.set(key, c); ground.add(c); } });
/** The road in the picture of the ground: 128 at its edge and more inside. */
const road = (x: number, z: number) => { const cx = chunkOf(x), cz = chunkOf(z); return chunks.get(keyOf(cx, cz))!.city!.a.surf[Math.round((z - cz * CHUNK) * 2) * SURF + Math.round((x - cx * CHUNK) * 2)]; };
/** A place of a stall in the world: `a` metres along its counter and `b` out of it; and the other way round. */
const at = (s: Stall, a: number, b: number): [number, number] => [s.x + a * Math.cos(s.turn) + b * Math.sin(s.turn), s.z + b * Math.cos(s.turn) - a * Math.sin(s.turn)];
const own = (s: Stall, x: number, z: number): [number, number] => [(x - s.x) * Math.cos(s.turn) - (z - s.z) * Math.sin(s.turn), (x - s.x) * Math.sin(s.turn) + (z - s.z) * Math.cos(s.turn)];
/** Whether a body with its feet at this place is in something. */
const stuck = (x: number, y: number, z: number, r = BODY.radius - 0.01) => { let bad = false; ground.near(x, z, r, (o) => { if (o.top > y + BODY.step && o.base < y + BODY.height - 0.01) bad = true; }); return bad; };
const free = (s: Stall, a: number, b: number, r?: number) => { const [x, z] = at(s, a, b); return !stuck(x, ground.height(x, z)!, z, r); };
/** Runs from one place of a stall straight at another for three seconds, and never gets into anything. Gives back where that ends. */
function run(s: Stall, from: readonly [number, number], to: readonly [number, number], jump = false): [number, number] {
  const [x, z] = at(s, ...from), [tx, tz] = at(s, ...to), d = Math.hypot(tx - x, tz - z), m = createMover(x, ground.height(x, z)!, z);
  expect(stuck(m.x, m.y, m.z), `start ${from.join(' ')}`).toBe(false);
  for (let i = 0; i < 180; i++) { move(m, { x: (tx - x) / d, z: (tz - z) / d, run: true, jump: jump && i % 50 === 20 }, ground); if (stuck(m.x, m.y, m.z)) expect.fail(`in it at ${own(s, m.x, m.z).map((v) => v.toFixed(2)).join(' ')}`); }
  return own(s, m.x, m.z);
}
const EACH = STALLS.map((s) => [`${s.kind} at ${s.x}, ${s.z}`, s] as const), { van: [W, D, , MID, ROOF], sign, bar, board, table: [R, TOP] } = STALL_PLAN, FRONT = MID + D, BACK = MID - D;
/** All that belongs to a stall lies within this: along the counter to both sides, and out of it. */
const WIDE = Math.max(...STALL_PLAN.tables.map(([a]) => Math.abs(a))) + R, DEEP = Math.max(...STALL_PLAN.tables.map(([, b]) => b)) + R;

describe('what a stall is made of', () => {
  it('stands where it is drawn', () => { expect(STALL_PLAN.tables).toEqual(TABLES); });
  it.each(EACH)('%s stops whoever runs at it, from all four sides', (_, s) => {
    const r = BODY.radius;
    // the counter and the back wall, the two ends, and the tow bar before one of them
    for (const a of [0.4, 1.2]) expect(run(s, [a, FRONT + 1.6], [a, 0])[1]).toBeCloseTo(FRONT + r, 2);
    for (const a of [-1.2, 0, 1.2]) expect(run(s, [a, BACK - 1.3], [a, 0])[1]).toBeCloseTo(BACK - r, 2);
    for (const b of [-0.6, 0.6]) { expect(run(s, [W + 2, b], [0, b])[0]).toBeCloseTo(W + r, 2); expect(run(s, [-W - 2, b], [0, b])[0]).toBeCloseTo(-W - r, 2); }
    expect(run(s, [bar[2] - bar[0] - 1.4, 0], [0, 0])[0]).toBeCloseTo(bar[2] - bar[0] - r, 2);
    // the board on the pavement and the two tables, which are round
    expect(run(s, [board[2], board[3] + 1.6], [board[2], 0])[1]).toBeCloseTo(board[3] + board[1] + r, 2);
    for (const [a, b] of STALL_PLAN.tables) for (const [u, v] of [[0, 1.5], [0, -1.1], [Math.sign(a) * 1.5, 0]]) {
      const [ea, eb] = run(s, [a + u, b + v], [a, b]), far = Math.hypot(ea - a, eb - b);
      expect(far).toBeGreaterThan(R * Math.cos(Math.PI / 8) + r - 0.01); expect(far).toBeLessThan(R + r + 0.01);
    }
    // and from all round, at a run and with a jump: along it and over the tow bar, but never into it or onto a table
    let tried = 0;
    for (let i = 0; i < 24; i++) { const w = (i / 24) * Math.PI * 2, from = [Math.sin(w) * 4.5, 1 + Math.cos(w) * 4.5] as const; if (free(s, ...from)) { tried++; run(s, from, [0, 0.2], true); } }
    expect(tried).toBeGreaterThan(18);
  });
  it.each(EACH)('%s keeps a camera out, but not from under the awning or past a mast', (_, s) => {
    const h = ground.height(s.x, s.z)!, clear = (a: number, b: number, y: number) => { const [x, z] = at(s, a, b); return ground.clear(x, h + y, z, 0.25); }, [[ta, tb]] = STALL_PLAN.tables;
    expect(clear(0, 0, 1.5)).toBe(false); expect(clear(1, FRONT - 0.2, 1.5)).toBe(false); expect(clear(0, sign[3], ROOF + 0.5)).toBe(false); expect(clear(board[2], board[3], 0.5)).toBe(false); expect(clear(ta, tb, TOP - 0.3)).toBe(false);
    expect(clear(0, FRONT + 0.4, 1.55)).toBe(true); expect(clear(0, FRONT + 0.4, ROOF)).toBe(true); expect(clear(ta, tb, TOP + 0.6)).toBe(true);
  });
  it.each(EACH)('%s has its tow bar and its board where a fight keeps away from them', (_, s) => {
    for (const [, , a, b] of [bar, board]) expect(ground.low(...at(s, a, b), 0.05)).toHaveLength(1);
  });
});

describe('room around the stalls', () => {
  it('is left for a fight with everybody who stands in the city', () => { for (const r of RIVALS) expect(findSpot(ground, r.x, r.z), r.id).not.toBeNull(); });
  it('is left where somebody stands, arrives, jumps to on the map or is filmed', () => {
    const places: [string, number, number][] = [['start', CITY_START.x, CITY_START.z], ['arrival', ARRIVAL_SPOT.x, ARRIVAL_SPOT.z], ['finale', FINALE_SPOT.x, FINALE_SPOT.z], ...RIVALS.map((r): [string, number, number] => [r.id, r.x, r.z]),
      ...BOARDS.map((b): [string, number, number] => [`map ${b.id}`, b.x + Math.sin(b.turn) * 1.6, b.z + Math.cos(b.turn) * 1.6]), ...Object.entries(SIGHTS).map(([id, { spot }]): [string, number, number] => [`film ${id}`, spot.x, spot.z])];
    for (const [name, x, z] of places) {
      // nothing of a stall is further from its middle than 4.1 m
      expect(Math.min(...STALLS.map((s) => Math.hypot(s.x - x, s.z - z))), name).toBeGreaterThan(10);
      const there = standing(ground, x, z)!; expect(Math.hypot(there.x - x, there.z - z), name).toBeLessThan(1e-6);
    }
  });
  it.each(EACH)('%s leaves a metre and a half of pavement on one side at least', (_, s) => {
    // a strip along each side of all that belongs to it: no road in it, and nothing that stands
    const open = (a0: number, a1: number, b0: number, b1: number) => { for (let a = a0; a <= a1 + 1e-6; a += 0.25) for (let b = b0; b <= b1 + 1e-6; b += 0.25) { const [x, z] = at(s, a, b); if (road(x, z) >= 128 || !free(s, a, b, 0.2)) return false; } return true; };
    const sides = { behind: open(-WIDE, WIDE, BACK - 1.5, BACK - 0.25), before: open(-WIDE, WIDE, DEEP + 0.25, DEEP + 1.5), left: open(-WIDE - 1.5, -WIDE - 0.25, BACK, DEEP), right: open(WIDE + 0.25, WIDE + 1.5, BACK, DEEP) };
    expect(Object.values(sides).filter(Boolean).length, JSON.stringify(sides)).toBeGreaterThanOrEqual(1);
  });
  it.each(EACH)('%s: whoever queues stands before the counter, whoever eats at the table, and nobody is in anything', (_, s) => {
    // the player looks at the stall from nine metres before it
    const [px, pz] = at(s, 0, 9), c = new Crowd(3), [ex, ez] = at(s, 0, 13), eye = { x: ex, y: ground.height(px, pz)! + 2.6, z: ez }, near = () => c.people.filter((p) => p.there > 0.5).map((p) => own(s, p.x, p.z));
    c.most = 45; for (const p of chunks.values()) if (Math.abs((p.cx + 0.5) * CHUNK - px) < 255 && Math.abs((p.cz + 0.5) * CHUNK - pz) < 255) c.add(p);
    for (let i = 0; i < 40 * 60; i++) {
      c.update(1 / 60, px, pz, eye);
      if (i === 60) {
        const line = near().filter(([a, b]) => Math.abs(a) < 0.6 && b > FRONT && b < FRONT + 3.4).map(([, b]) => b - FRONT), [ta, tb] = STALL_PLAN.tables[1], eats = near().map(([a, b]) => Math.hypot(a - ta, b - tb)).filter((d) => d < 1.3);
        expect(line.length).toBeGreaterThanOrEqual(2); expect(Math.min(...line)).toBeGreaterThan(APART); expect(Math.min(...line)).toBeLessThan(APART + 0.3);
        expect(eats).toHaveLength(1); expect(eats[0]).toBeGreaterThan(R + APART - 0.05);
      }
      if (i % 10 === 0) for (const p of c.people) if (p.there > 0.05 && Math.hypot(p.x - s.x, p.z - s.z) < 7 && stuck(p.x, p.y, p.z, 0.3)) expect.fail(`somebody in it at ${own(s, p.x, p.z).map((v) => v.toFixed(2)).join(' ')} after ${(i / 60).toFixed(1)} s`);
    }
  });
});
