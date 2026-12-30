import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { SURF } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import { CHUNK, type Chunk, chunkOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { createMover, move, type Mover, STEP_SECONDS } from '@/world/core/mover';
import { DRIVES, still } from '@/world/play/drive';
import { clearAhead, River, roll } from '@/world/play/hull';
import { Rides } from '@/world/view/city/Rides';
import { BOAT, early, services, SLACK, type Spot, spots, TRAMS } from '@/world/view/city/RidesPlan';

const DIR = 'public/assets/world/', open = (file: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer, chunks = new Map<string, Chunk>(), ground = new Ground(), river = new River();
beforeAll(() => { for (const [key, file] of Object.entries((JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }).chunks)) { const c = readCity(open(file), placesIn); chunks.set(key, c); ground.add(c); river.add(c); } }, 60_000);
/** Metres from the bank by the picture of the ground alone, negative on land and on bridges. */
const wet = (x: number, z: number) => { const c = chunks.get(`${chunkOf(x)}_${chunkOf(z)}`)!; return (c.city!.a.surf[(2 * SURF + Math.round((z - c.cz * CHUNK) * 2)) * SURF + Math.round((x - c.cx * CHUNK) * 2)] - 128) / 8; };
const [tram, spree] = services(), afloat = (x: number, z: number, heading: number): Mover => createMover(x, river.below(x, z, heading)!, z, heading);
const steer = (m: Mover, x: number, z: number) => { const by = Math.atan2(x - m.x, z - m.z) - m.heading; return Math.max(-1, Math.min(1, -Math.atan2(Math.sin(by), Math.cos(by)) * 1.6)); };

describe('a boat that somebody drives', () => {
  it('gets along the whole Spree, below every bridge, and never leaves the water', () => {
    const { line } = spree, half = line.length / 2, m = afloat(line.x(0), line.z(0), Math.atan2(line.x(4) - line.x(0), line.z(4) - line.z(0))), q = still(); let s = 0, dry = 0, below = 0, hard = 0, t = 0, far = 0;
    for (; s < half - 60 && t < 60 * 900; t++) {
      while (Math.hypot(line.x(s) - m.x, line.z(s) - m.z) < 16) s++;
      river.sail('boat-taxi', m, q, { gas: 1, right: steer(m, line.x(s), line.z(s)), hand: false, turbo: false }, ground);
      if (wet(m.x, m.z) <= 0) { below++; if (!((river.roof(m.x, m.z) ?? 0) >= BOAT.high - BOAT.draft)) dry++; } if (t > 600) hard = Math.max(hard, q.hit); far = Math.max(far, Math.abs(m.y - river.below(m.x, m.z, m.heading)!));
    }
    expect(s).toBeGreaterThanOrEqual(half - 60); expect(below).toBeGreaterThan(200); expect(dry).toBe(0); expect(hard).toBeLessThan(1); expect(far).toBeLessThan(0.6);
  }, 60_000);
  it('bounces off the banks wherever somebody steers it', () => {
    let hits = 0, out = 0;
    for (let i = 0; i < 24; i++) {
      const { line } = spree, s = (line.length / 24) * i, m = afloat(line.x(s), line.z(s), i), q = still();
      for (let t = 0; t < 60 * 12; t++) { river.sail('boat-police', m, q, { gas: t % 500 < 420 ? 1 : -1, right: Math.sin(t / 90 + i), hand: false, turbo: true }, ground); if (q.hit > 1) hits++; if (river.roof(m.x, m.z) === null || Number.isNaN(m.x)) out++; }
    }
    expect(hits).toBeGreaterThan(10); expect(out).toBe(0);
  }, 60_000);
  it('answers slowly, drifts, and only turns while it makes way', () => {
    const m = afloat(-1492, 156, Math.PI / 2), q = still(), go = (gas: number, right: number, seconds: number) => { for (let i = 0; i < seconds * 60; i++) river.sail('boat-taxi', m, q, { gas, right, hand: false, turbo: false }, ground); };
    go(0, 1, 2); expect(m.heading).toBeCloseTo(Math.PI / 2, 2);
    go(1, 0, 1); expect(q.speed).toBeLessThan(2.6); go(1, 0, 6); expect(q.speed).toBeGreaterThan(6); const before = m.heading; go(1, 1, 1.5); expect(before - m.heading).toBeGreaterThan(0.1); expect(Math.abs(q.side)).toBeGreaterThan(0.3);
    const v = q.speed; go(0, 0, 1); expect(q.speed).toBeGreaterThan(v * 0.6);
  });
  it('is called to a bank, and lets somebody out only onto dry ground from which they can go on', () => {
    let quays = 0, stuck = 0, out = 0; const { line } = spree;
    for (let s = 0; s < line.length; s += 40) {
      const x = line.x(s), z = line.z(s), here = river.shore(ground, x, z, 1.8, 6.5); if (here) { out++; expect(wet(here.x, here.z)).toBeLessThan(0); }
      const bank = river.shore(ground, x, z, 1.8, 45); if (!bank) continue; expect(wet(bank.x, bank.z)).toBeLessThan(0);
      const at = river.moor(ground, bank.x, bank.z, 0, 13); if (!at) continue; quays++; expect(river.floats(ground, at.x, at.z, at.yaw)).toBe(true);
      const land = river.shore(ground, at.x, at.z, 1.8, 6.5); expect(land, `${at.x.toFixed()} ${at.z.toFixed()}`).not.toBeNull(); expect(wet(land!.x, land!.z)).toBeLessThan(0);
      let best = 0; for (let a = 0; a < 8; a++) { const m = createMover(land!.x, land!.y, land!.z); for (let i = 0; i < 60 * 4; i++) move(m, { x: Math.sin(a * Math.PI / 4), z: Math.cos(a * Math.PI / 4), run: true, jump: i % 40 === 0 }, ground); best = Math.max(best, Math.hypot(m.x - land!.x, m.z - land!.z)); } if (best < 6) stuck++;
    }
    expect(out).toBeLessThan(quays / 4); expect(quays).toBeGreaterThan(120); expect(stuck / quays).toBeLessThan(0.03);
  }, 60_000);
});

describe('a tram that somebody drives', () => {
  const ride = (seconds: number, gas: (t: number) => number, from = 0) => { const { line } = tram, m = createMover(0, 0, 0), q = still(); let s = line.at(from).s, urged = false, off = 0, fast = 0; for (let i = 0; i < seconds * 60; i++) { const r = roll(line, 0, s, from + i * STEP_SECONDS, m, q, { gas: gas(i / 60), right: 1, hand: false, turbo: true }, ground); s = r.s; urged ||= r.urged; fast = Math.max(fast, q.speed); off = Math.max(off, Math.hypot(m.x - line.x(line.near(m.x, m.z)), m.z - line.z(line.near(m.x, m.z)))); } return { s, q, m, urged, off, fast }; };
  it('keeps to its track', () => { const r = ride(100, (t) => (t % 20 < 14 ? 1 : -1)); expect(r.off).toBeLessThan(0.02); expect(r.fast).toBeGreaterThan(7); });
  it('brakes, stands, and drives on when the timetable has waited long enough', () => { const a = ride(20, (t) => (t < 8 ? 1 : -1)); expect(a.q.speed).toBe(0); const b = ride(SLACK() + 30, () => -1); expect(b.urged).toBe(true); expect(Math.abs(early(0, b.s, SLACK() + 30))).toBeLessThan(SLACK() + 6); });
  it('stops before whoever stands on the rails', () => {
    const { line } = tram, s = line.at(0).s + 60, x = line.x(s), z = line.z(s), y = ground.height(x, z)!; ground.moving = [{ ring: [x - 1, z - 1, x + 1, z - 1, x + 1, z + 1, x - 1, z + 1], base: y - 1, top: y + 2 }];
    const r = ride(25, () => 1); expect(r.q.speed).toBeLessThan(0.3); expect(clearAhead(ground, line, r.s, r.m.y)).toBeLessThan(4); expect(clearAhead(ground, line, r.s, r.m.y)).toBeGreaterThan(0); ground.moving = [];
  });
  it('is found at the same place by the timetable and by the way back from it', () => { const { line } = tram; for (let t = 1; t < line.period; t += 3.7) { const { s, speed } = line.at(t); if (speed > 0) expect(Math.abs(early(0, s, t))).toBeLessThan(0.05); expect(Math.abs(line.near(line.x(s), line.z(s)) - s) % line.length).toBeLessThan(0.05); } });
  it('makes the ones behind it wait, and none of them jumps', () => {
    const { line } = tram, held = line.at(0).s, out: Spot[] = []; let old: Spot[] = [], jump = 0, least = Infinity;
    for (let t = 0; t < SLACK(); t += 0.25) { const now = spots(t, out, (i) => (i === 0 ? { s: held } : { ahead: 0 })).slice(0, TRAMS).map((o) => ({ ...o })); now.forEach((o, i) => { if (old[i]) jump = Math.max(jump, Math.hypot(o.x - old[i].x, o.z - old[i].z)); for (let k = 0; k < i; k++) least = Math.min(least, Math.hypot(o.x - now[k].x, o.z - now[k].z)); }); old = now; }
    expect(jump).toBeLessThan(2.4); expect(least).toBeGreaterThan(21);
  });
  it('has a slack that never lets one overtake the next', () => { expect(SLACK() * 2).toBeLessThan(tram.line.period / TRAMS); expect(DRIVES.tram.back).toBe(0); });
});

describe('one boat for one driver', () => {
  /** What Rides knows without its pictures. */
  const fleet = (): Rides => { const here = new Map<string, number | null>(); for (const [key, c] of chunks) here.set(key, c.city!.water); return Object.assign(Object.create(Rides.prototype) as Rides, { away: new Map(), own: null, lent: new Set(), soon: [], here, onMove: null, relief: { at: (x: number, z: number) => ground.height(x, z) } }); };
  const near = (r: Rides, time: number) => { const o = spots(time, [])[TRAMS]; return r.nearest(time, o.x, o.z)!; };
  it('it is gone from the timetable while somebody has it, and nobody else gets it', () => {
    const a = fleet(), b = fleet(), told: unknown[] = []; a.onMove = (m) => told.push(m); const o = near(a, 100); expect(o.kind).toMatch(/^boat/); expect(o.flies).toBe(true);
    expect(a.take(o)).toBe(true); expect(a.take(o)).toBe(false); expect(told).toEqual([{ take: [o.kind, o.car] }]);
    b.moved([{ kind: o.kind, n: o.car, at: null }]); expect(b.nearest(100, o.x, o.z)?.car).not.toBe(o.car); expect(b.take(o)).toBe(false);
    a.lead({ x: 10, z: 20, yaw: 1 }); a.leave(true, 200); const left = told[1] as { leave: number[] }; expect(left.leave).toEqual([10, expect.any(Number), 20, 1]);
    b.moved([{ kind: o.kind, n: o.car, at: left.leave }]); const lies = b.nearest(200, 12, 20)!; expect(lies.car).toBe(o.car); expect(lies.flies).toBe(false); expect(b.take(lies)).toBe(true);
    b.leave(false, 300); expect(near(b, 100).car).toBe(o.car);
  });
  it('a kind and a number that do not belong together are nobody\'s', () => { const a = fleet(); a.moved([{ kind: 'boat-taxi', n: 0, at: null }, { kind: 'tram', n: 20, at: null }]); expect(a.lend('tram', 9)).toBeNull(); expect(a.lend('tram', 1)).not.toBeNull(); const o = spots(50, [])[2], front = [o.x + Math.sin(o.yaw) * 8, o.z + Math.cos(o.yaw) * 8] as const; expect(a.nearest(50, ...front)).toMatchObject({ kind: 'tram', car: 2, flies: false }); expect(a.nearest(50, o.x - Math.sin(o.yaw) * 8, o.z - Math.cos(o.yaw) * 8)?.kind).not.toBe('tram'); });
});
