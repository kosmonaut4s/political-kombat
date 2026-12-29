import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { MEMORIAL } from '@/world/city/format';
import { CITY_START, placesIn, STILL, toStill } from '@/world/city/places';
import { Ground } from '@/world/core/Ground';
import { createMover } from '@/world/core/mover';
import { keepOut, type Phase, route, Taxi } from '@/world/guide/Taxi';
import { CAB, packRows, unpackRows } from '@/world/online/creatures';
import { Haunts } from '@/world/view/city/Life';
import { Robots } from '@/world/view/city/LifeRobots';

const DIR = 'public/assets/world/', haunts = new Haunts(), ground = new Ground();
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn); haunts.add(c); ground.add(c); } });
const inMemorial = (x: number, z: number) => x > MEMORIAL.x0 && x < MEMORIAL.x1 && z > MEMORIAL.z0 && z < MEMORIAL.z1;
/** Calls a taxi at the start and goes on until it waits. */
function called() {
  const robots = new Robots(2), taxi = new Taxi(robots, haunts), m = createMover(CITY_START.x, haunts.height(CITY_START.x, CITY_START.z)!, CITY_START.z, 0), said: Phase[] = [], [who] = robots.all;
  Object.assign(who, { x: m.x + 1.5, z: m.z, y: m.y, there: true }); taxi.onPhase = (p) => said.push(p); expect(taxi.call(who, m.x, m.z, true)).toBe(true);
  for (let i = 0; i < 300 && taxi.phase === 'form'; i++) taxi.update(1 / 30, ground, m);
  return { robots, taxi, m, said, who };
}

describe('taxi', () => {
  it('is told to the others, and is as solid for them; under one in the air anybody may walk', () => {
    const cab = { x: 10, y: 1.4, z: 5, yaw: 0, pitch: 0, bank: 0, solid: 1, morph: 0.7 }, [row] = unpackRows(packRows([{ kind: CAB, id: 0, turn: 0, busy: false, up: false, x: cab.x, y: cab.y, z: cab.z, yaw: 0, a: cab.solid, b: cab.morph, c: 0 }], 8, 4)[0], 8, 4);
    expect(row).toMatchObject({ kind: CAB, x: 10, z: 5, a: 1, b: 0.7 });
    const m = createMover(10.5, 1, 5, 0); keepOut(cab, m); expect(Math.abs(m.x - 10)).toBeCloseTo(1.4);
    const under = createMover(10.5, 1, 5, 0); keepOut({ ...cab, y: 20 }, under); expect(under.x).toBe(10.5);
  });
  it('goes around every memorial', () => {
    for (const [a, b] of [[[-60, 300], [-60, 1000]], [[700, 300], [1400, 300]], [[-600, 560], [840, 560]], [[600, 700], [1300, 330]]] as const) {
      const way = route(a, b); expect(way.length).toBeGreaterThan(2);
      for (let i = 1; i < way.length; i++) for (let k = 0; k <= 100; k++) { const x = way[i - 1][0] + ((way[i][0] - way[i - 1][0]) * k) / 100, z = way[i - 1][1] + ((way[i][1] - way[i - 1][1]) * k) / 100; expect(inMemorial(x, z)).toBe(false); expect(toStill(x, z)).toBeGreaterThan(0); }
    }
    expect(route([0, 0], [100, 0])).toHaveLength(2);
  });
  it('comes out of the robot, not where the player stands, and is solid', () => {
    const { taxi, m, said, robots, who } = called(); expect(said).toEqual(['form', 'wait']); expect(taxi.solid).toBe(1); expect(who.there).toBe(false); expect(robots.nearest(who.x, who.z, 9)).not.toBe(who);
    expect(Math.hypot(taxi.x - m.x, taxi.z - m.z)).toBeGreaterThan(3.5); expect(taxi.call(who, m.x, m.z, true)).toBe(false);
    m.x = taxi.x + 0.3; m.z = taxi.z; taxi.update(1 / 30, ground, m); expect(Math.hypot(m.x - taxi.x, m.z - taxi.z)).toBeGreaterThan(1.3);
  });
  it('leaves when nobody comes, and the robot is there again', () => {
    const { taxi, m, said, who, robots } = called(); for (let i = 0; i < 1200 && taxi.phase !== 'none'; i++) taxi.update(0.1, ground, m); expect(said).toEqual(['form', 'wait', 'back', 'none']); expect(who.there).toBe(true); expect(robots.cab).toBeNull(); expect(taxi.rode).toBe(false);
  });
  // near, far, in a memorial, in the river, on a roof, in the park, beside a church, in a corner of the city
  it.each([['near', 53, 291], ['far', 1210, -122], ['memorial', -60, 560], ['river', 246, -190], ['roof', 300, 420], ['park', -500, 420], ['still', 1020, 300], ['corner', -760, 1180]])('flies: %s', (_, tx, tz) => {
    const { taxi, m, said, who } = called(); taxi.ride(tx, tz); let inside = 0, calm = 0, last = 0, jump = 0;
    for (let i = 0; i < 30 * 200 && taxi.aboard; i++) {
      const { x, z } = taxi; taxi.update(1 / 30, ground, m); jump = Math.max(jump, Math.hypot(taxi.x - x, taxi.z - z)); last = i;
      ground.near(taxi.x, taxi.z, 0.5, (s, e) => { if (e.d < 0 && taxi.y < s.top - 0.2 && taxi.y + 1.5 > s.base) inside++; });
      if (taxi.aboard && (inMemorial(taxi.x, taxi.z) || toStill(taxi.x, taxi.z) < 0)) calm++;
      if (taxi.aboard) expect([m.x, m.z]).toEqual([taxi.x, taxi.z]);
    }
    expect(said.slice(0, 5)).toEqual(['form', 'wait', 'fly', 'down', 'back']); expect(inside).toBe(0); expect(calm).toBe(0); expect(jump).toBeLessThan(1.5); expect(last / 30).toBeLessThan(110);
    expect(haunts.dock(taxi.x, taxi.z)).toBe(true); expect(Math.abs(m.y - haunts.height(m.x, m.z)!)).toBeLessThan(0.01); expect(ground.clear(m.x, m.y + 0.6, m.z, 0.3)).toBe(true); expect(Math.hypot(taxi.x - tx, taxi.z - tz)).toBeLessThan(175);
    for (let i = 0; i < 200 && taxi.phase !== 'none'; i++) taxi.update(1 / 30, ground, m); expect(who.there).toBe(true); expect(Math.hypot(who.x - taxi.x, who.z - taxi.z)).toBe(0);
  });
  it('is there at once for whoever is in a hurry', () => {
    const { taxi, m } = called(); taxi.ride(1210, -122); taxi.update(1 / 30, ground, m); taxi.hurry(); let n = 0; for (; n < 3000 && taxi.aboard; n++) taxi.update(1 / 30, ground, m); expect(n / 30).toBeLessThan(12); expect(Math.hypot(m.x - 1210, m.z + 122)).toBeLessThan(95);
    expect(STILL.length).toBeGreaterThan(0);
  });
});
