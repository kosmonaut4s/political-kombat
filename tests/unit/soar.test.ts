import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { AREA } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import { type Chunk } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { createMover, type Mover, STEP_SECONDS } from '@/world/core/mover';
import { still } from '@/world/play/drive';
import { River } from '@/world/play/hull';
import { AIRS, coarse, type Reins, soar } from '@/world/play/soar';
import { calm } from '@/world/fight/passerby';
import { type SkyRide, SKIES } from '@/world/play/seat';
import { SkyTaken } from '@/world/view/city/SkyTaken';

const DIR = 'public/assets/world/', open = (file: string): ArrayBuffer => new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer, chunks = new Map<string, Chunk>(), ground = new Ground(), river = new River();
beforeAll(() => { for (const [key, file] of Object.entries((JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }).chunks)) { const c = readCity(open(file), placesIn); chunks.set(key, c); ground.add(c); river.add(c); } }, 60_000);
const water = (x: number, z: number) => river.level(x, z), go = (kind: SkyRide, m: Mover, q: ReturnType<typeof still>, w: Partial<Reins>, seconds: number, each?: () => void) => { for (let i = 0; i < seconds / STEP_SECONDS; i++) { soar(kind, m, q, { gas: 0, right: 0, up: 0, turbo: false, ...w }, ground, water, calm); each?.(); } };
/** Whether a point is in the middle of a house. */
const inside = (x: number, y: number, z: number) => { let hit = false; ground.near(x, z, 0.01, (s, e) => { if (s.kind !== 1 && e.d < -0.6 && y > s.base + 0.6 && y < s.top - 0.6) hit = true; }); return hit; };

describe('what flies high over the city', () => {
  it('goes up and down, no higher than it can, and lands on the street and not in it', () => {
    for (const kind of SKIES) {
      const m = createMover(-800, 40, 380), q = still(), { ceiling, climb, low } = AIRS[kind]; let fast = 0; go(kind, m, q, { up: 1 }, 100, () => { fast = Math.max(fast, m.vy); });
      expect(m.y).toBeLessThanOrEqual(ceiling + 0.5); expect(m.y).toBeGreaterThan(ceiling - 4); expect(fast).toBeLessThanOrEqual(climb + 0.01); go(kind, m, q, { up: -1 }, 120); const h = ground.height(m.x, m.z)!; expect(m.y - h).toBeGreaterThanOrEqual(low - 0.7); expect(m.y - h).toBeLessThan(low + 4);
    }
  });
  it('each has its own way to fly: the drone turns on the spot, the airship takes its time', () => {
    const run = (kind: SkyRide) => { const m = createMover(-800, 60, 380), q = still(); go(kind, m, q, { gas: 1 }, 3); const speed = q.speed; go(kind, m, q, { right: 1 }, 1); return { speed, turned: -m.heading }; }, [car, drone, ship] = SKIES.map(run);
    expect(car.speed).toBeGreaterThan(drone.speed); expect(drone.speed).toBeGreaterThan(ship.speed); expect(drone.turned).toBeGreaterThan(car.turned); expect(car.turned).toBeGreaterThan(ship.turned * 5);
  });
  it('bounces off houses and towers and stays in the city, wherever somebody steers it', () => {
    let hits = 0, deep = 0, out = 0;
    for (let i = 0; i < 60; i++) {
      const kind = SKIES[i % 3], m = createMover(-2000 + ((i * 733) % 4300), kind === 'sky-ship' ? 150 : 14 + (i % 7) * 6, -1100 + ((i * 419) % 3400), i), q = still(); if (inside(m.x, m.y, m.z) || calm(m.x, m.z)) continue;
      for (let t = 0; t < 15; t++) go(kind, m, q, { gas: t % 8 < 7 ? 1 : -1, right: Math.sin(t * 1.3 + i), up: Math.sin(t * 0.9 + i) * 0.7, turbo: true }, 1, () => { if (q.hit > 1) hits++; if (inside(m.x, m.y + 1, m.z)) deep++; if (m.x < AREA.x0 || m.x > AREA.x1 || m.z < AREA.z0 || m.z > AREA.z1 || Number.isNaN(m.y) || m.y < ground.height(m.x, m.z)! - 0.05) out++; });
    }
    expect(hits).toBeGreaterThan(20); expect(deep).toBe(0); expect(out).toBe(0);
  }, 60_000);
  it('is pushed away from the memorial at every height and never gets over it', () => {
    for (const kind of SKIES) for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6, m = createMover(-65 + Math.sin(a) * 260, 60 + i * 5, 565 + Math.cos(a) * 260), q = still(); if (calm(m.x, m.z)) continue; m.heading = a + Math.PI; let over = 0;
      go(kind, m, q, { gas: 1, turbo: true, up: i % 2 ? 0.2 : 0 }, 14, () => { if (calm(m.x, m.z)) over++; }); expect(over, `${kind} ${i}`).toBe(0);
    }
  }, 60_000);
  it('does not dive into the river', () => { const m = createMover(-1492, 20, 156), q = still(); go('sky-car', m, q, { up: -1 }, 8); expect(m.y).toBeGreaterThanOrEqual(river.level(m.x, m.z)!); });
  it('a camera far behind it stays out of the houses', () => { const g = coarse(ground); expect(g.sweep(-800, 100, 380, 0, 0, 1, 90, 0.2)).toBe(90); expect(g.sweep(-800, 20, 380, 0, -1, 0, 90, 0.2)).toBeLessThan(21); });
});

describe('one of the sky for one driver', () => {
  const sky = () => new SkyTaken((n) => (n < 100 ? 'sky-car' : n < 120 ? 'sky-parcel' : null)), offer = (kind: SkyRide, car: number) => ({ kind, car, x: 1, y: 40, z: 2, yaw: 0, pitch: 0, bank: 0, solid: 1, brake: 0, turn: 0, burn: 0, flies: true });
  it('it is gone from the sky meanwhile, and stands where it was left', () => {
    const a = sky(), b = sky(), told: unknown[] = []; a.onMove = (m) => told.push(m); expect(a.take(offer('sky-car', 100))).toBe(false); expect(a.take(offer('sky-car', 7))).toBe(true); expect(a.gone(7)).toBe(true); expect(a.take(offer('sky-car', 8))).toBe(false);
    b.moved([{ kind: 'sky-car', n: 7, at: null }]); expect(b.gone(7)).toBe(true); expect([...b.all()]).toEqual([]); expect(b.take(offer('sky-car', 7))).toBe(false); expect(b.lend('sky-parcel', 7)).toBeNull(); const lent = b.lend('sky-car', 7)!; expect([...b.all()]).toHaveLength(1);
    a.lead({ x: 5, y: 0, z: 6 }); a.leave(true, 10); expect(told).toEqual([{ take: ['sky-car', 7] }, { leave: [5, 0, 6, 0] }]); b.moved([{ kind: 'sky-car', n: 7, at: [5, 0, 6, 0] }]); expect([...b.all()]).toHaveLength(1); lent.end(); expect([...b.all()]).toMatchObject([{ n: 7, x: 5 }]); expect(b.solids(5, 6)).toHaveLength(1);
    expect(b.take(offer('sky-car', 7))).toBe(true); b.leave(false, 20); expect(b.gone(7)).toBe(false);
  });
  it('the airship flies back to its round and does not jump', () => {
    const a = sky(), round = (t: number) => ({ kind: 'sky-ship' as const, n: 0, x: 100 + (t - 3580) * 5, y: 250, z: 0, yaw: 0, pitch: 0, bank: 0, burn: 0 }); a.take(offer('sky-ship', 0)); a.lead({ x: -500, y: 80, z: 300 }); a.leave(true, 3580); let was = a.ship(3580, round), most = 0; expect(was).toMatchObject({ x: -500, y: 80, z: 300 });
    for (let t = 3580; t < 3780; t += 0.5) { const now = a.ship(t % 3584, (u) => round(u < 1000 ? u + 3584 : u)); most = Math.max(most, Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z)); was = now; } expect(most).toBeLessThan(12); expect(a.gone(-1)).toBe(false);
  });
});
