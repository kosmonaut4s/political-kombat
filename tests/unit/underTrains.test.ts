import { beforeAll, expect, it } from 'vitest';
import { Ground } from '@/world/core/Ground';
import { createMover, move } from '@/world/core/mover';
import { allChunks, hallOf, PLATFORM, RAILS, roomAt } from '@/world/under/area';
import { LINES } from '@/world/under/net';
import { arrives, CAR, carSolids, countOf, DAY, fromCar, HEADWAY, renumber, toCar, trainAt, trainsNear, within } from '@/world/under/trains';
import { HOUR } from '@/world/WorldSession';

const g = new Ground(); beforeAll(() => { for (const c of allChunks()) g.add(c); });
/** How far the walls and columns are from the outside of a car, at its corners and in its middle; what is below its floor does not count. */
const room = (line: string, k: number, day: number) => {
  let least = Infinity; for (const c of trainAt(line, k, day).cars) for (const l of [-CAR.wide, CAR.wide]) for (const a of [-CAR.long, -4, 0, 4, CAR.long]) { const [x, z] = fromCar(c, l, a); g.near(x, z, 1, (s, e) => { if (s.top > c.y + PLATFORM.high + 0.05 && s.base < c.y + 3.4) least = Math.min(least, e.d); }); }
  return least;
};

it('no train touches a wall or a column on the whole of its way, and none jumps', () => {
  for (const { id } of LINES) {
    const loop = countOf(id) * HEADWAY; let least = Infinity, was = trainAt(id, 0, 0), jump = 0, spin = 0, tight = '';
    for (let t = 0.25; t <= loop; t += 0.25) {
      const now = trainAt(id, 0, t), r = room(id, 0, t); if (r < least) { least = r; tight = `${now.at ?? now.next} ${t}`; }
      now.cars.forEach((c, i) => { const o = was.cars[i]; jump = Math.max(jump, Math.hypot(c.x - o.x, c.z - o.z)); spin = Math.max(spin, Math.abs(Math.atan2(Math.sin(c.yaw - o.yaw), Math.cos(c.yaw - o.yaw)))); }); was = now;
    }
    expect(least, `${id} ${tight}`).toBeGreaterThan(0.12); expect(jump, id).toBeLessThan(26 * 0.25 + 0.2); expect(spin * 4, id).toBeLessThan(0.45);
  }
});
it('no two trains of a line are ever in the same place', () => {
  for (const { id } of LINES) for (let t = 0; t < HEADWAY; t += 0.5) {
    const all = Array.from({ length: countOf(id) }, (_, k) => trainAt(id, k, t).cars);
    for (let a = 0; a < all.length; a++) for (let b = a + 1; b < all.length; b++) for (const p of all[a]) for (const q of all[b]) if (Math.hypot(p.x - q.x, p.z - q.z) < 18) { const [l, d] = toCar(p, q.x, q.z); expect(Math.abs(l) > 2 * CAR.wide || Math.abs(d) > 2 * CAR.long, `${id} ${a} ${b} ${t}`).toBe(true); }
  }
});
it('a train stops beside the platform of every station with its doors at the edge, in both directions', () => {
  for (const { id, stops } of LINES) for (const stop of stops) for (const back of [0, 1] as const) {
    const wait = arrives(id, stop, back, 1000), r = hallOf(id, stop), here = trainsNear(1000 + wait + 5, r.x, r.floor, r.z, 10).filter((t) => t.at === stop && t.back === back); expect(here.length, `${id} ${stop} ${back}`).toBe(1);
    const [t] = here; expect(t.open).toBe(1); expect(t.left).toBeCloseTo(11, 5);
    for (const c of t.cars) for (const d of CAR.doors) { const [x, z] = fromCar(c, t.side * CAR.wide, d), across = (z - r.z) * r.dx - (x - r.x) * r.dz, along = (x - r.x) * r.dx + (z - r.z) * r.dz; expect(Math.abs(across)).toBeCloseTo(RAILS - CAR.wide, 1); expect(Math.abs(along)).toBeLessThan(PLATFORM.long); }
  }
});
it('everybody has the same trains, and they go on when the day begins anew', () => {
  expect(DAY).toBe(HOUR);
  for (const { id } of LINES) for (let k = 0; k < countOf(id); k++) { const a = trainAt(id, k, HOUR - 0.001).cars[0], b = trainAt(id, renumber(id, k, 1), -0.001).cars[0]; expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.01); }
});
it('one walks from the platform into a train and stays in it while its doors are shut', () => {
  const r = hallOf('U6', 'friedrichstrasse'), day = arrives('U6', 'friedrichstrasse', 0, 0) + 5, t = trainsNear(day, r.x, r.floor, r.z, 10).find((e) => e.at === 'friedrichstrasse' && !e.back)!, c = t.cars[1], [x, z] = fromCar(c, t.side * 2.4, 0), m = createMover(x, r.floor + PLATFORM.high, z), to = (l: number, a: number, seconds: number) => {
    const [px, pz] = fromCar(c, l, a); for (let i = 0; i < seconds * 60; i++) { const d = Math.hypot(px - m.x, pz - m.z); if (d < 0.05) return; move(m, { x: (px - m.x) / d, z: (pz - m.z) / d, run: false, jump: false }, g); }
  };
  g.moving = carSolids(t, 1); to(0, 0, 4); expect(within(t, m.x, m.y, m.z)).toBe(1); expect(m.y).toBeCloseTo(r.floor + PLATFORM.high, 3); to(0, 6, 5); expect(toCar(c, m.x, m.z)[1]).toBeCloseTo(6, 0);
  g.moving = carSolids({ ...t, open: 0 }, 1); to(0, 0, 5); to(t.side * 4, 0, 3); expect(within(t, m.x, m.y, m.z)).toBe(1); expect(roomAt(m.x, m.y, m.z)?.id).toBe('friedrichstrasse');
  g.moving = carSolids(t, 1); to(t.side * 3, 0, 3); expect(within(t, m.x, m.y, m.z)).toBe(-1); g.moving = [];
});
