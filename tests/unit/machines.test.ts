import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AWAY, Drones, FILM, HOVER, LIGHT, LIGHTS, LIGHTS_OVER, PORTS, PRESS, SCOUT, TRIP } from '@/world/guide/drones';
import { Press } from '@/world/guide/Press';
import { Scout } from '@/world/guide/Scout';
import { Workers } from '@/world/guide/workers';
import type { Cab } from '@/world/play/seat';
import { DANCE, type Hum, machines, SNAPS } from '@/world/sound/machines';

const flat = () => 0, parked = (): Cab => ({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, solid: 0, morph: 0 });
const city = () => ({ drones: new Drones(), press: new Press(), workers: new Workers(), taxi: parked(), cabs: [] as Cab[] });
const of = (c: ReturnType<typeof city>, bed: Hum['bed']) => machines(c, flat).filter((h) => h.bed === bed && h.id !== DANCE);
const run = (d: Drones, s: number) => { for (let t = 0; t < s - 1e-6; t += 0.1) d.update(0.1, flat, (_x, _y, _z, _a, _b, _c, most) => most); };

describe('what flies and works in the streets, for the ears', () => {
  it('is a drone with a parcel from far away to over the pad and off again, deeper as long as it carries something', () => {
    const c = city(), p = PORTS[2]; run(c.drones, 0.1); expect(of(c, 'drone')).toEqual([]); c.drones.order(2, 1); run(c.drones, 0.2);
    const [far] = of(c, 'drone'); expect(Math.hypot(far.x - p.x, far.z - p.z)).toBeGreaterThan(AWAY.far * 0.8); run(c.drones, TRIP.there + 0.3); const [there] = of(c, 'drone'); expect(Math.hypot(there.x - p.x, there.z - p.z)).toBeLessThan(0.1); expect(there.y).toBeCloseTo(HOVER, 0); expect(there.id).toBe(far.id);
    run(c.drones, TRIP.leaves - TRIP.there); expect(of(c, 'drone')[0].rate).toBeGreaterThan(there.rate); run(c.drones, TRIP.gone - TRIP.leaves + 0.5); expect(of(c, 'drone')).toEqual([]);
  });
  it('is the press at a port and at a fight', () => {
    const c = city(); run(c.drones, 0.1); c.drones.order(0, 0, false, PRESS); run(c.drones, 6); expect(of(c, 'drone')).toHaveLength(1);
    c.press.call({ x: 120, z: 300, yaw: 0 }); for (let t = 0; t < 5; t += 0.1) c.press.update(0.1, 0, (_x, _y, _z, _a, _b, _c, most) => most); const [, fight] = of(c, 'drone'); expect(Math.hypot(fight.x - 120, fight.z - 300)).toBeLessThan(8);
  });
  it('is one swarm for a whole picture of light, which rises from the pad and comes back to it', () => {
    const c = city(), p = PORTS[1]; run(c.drones, 0.1); c.drones.order(1, 0, false, LIGHT); run(c.drones, LIGHTS.starts); const [low] = of(c, 'swarm'); expect(Math.hypot(low.x - p.x, low.z - p.z)).toBeLessThan(1);
    run(c.drones, LIGHTS.flies + 2); const all = of(c, 'swarm'), { sky } = c.drones.jobs.get(1)!; expect(all).toHaveLength(1); expect(all[0]).toMatchObject({ x: sky!.x, y: sky!.y, z: sky!.z }); expect(all[0].level).toBeGreaterThan(low.level);
    run(c.drones, LIGHTS_OVER - LIGHTS.starts - LIGHTS.flies - 2 - 0.1); expect(of(c, 'swarm').every((h) => h.level < 0.1)).toBe(true);
    // the big one has no place of its own to ask for
    expect(machines(city(), flat)).toEqual([expect.objectContaining({ bed: 'swarm', ...DANCE })]); expect(readFileSync('src/world/view/city/ShowDrones.ts', 'utf8')).toContain(`STAGE = { x: ${DANCE.x}, y: ${DANCE.y}, z: ${DANCE.z} }`);
  });
  it('is the drone that somebody steers, as their own only while they do, and that of another player', () => {
    const c = city(), s = c.drones.scout = new Scout(4, 0, true); s.age = 0.3; const [starts] = of(c, 'drone'); expect(starts.own).toBe(true); s.phase = 'flies'; const [flies] = of(c, 'drone'); expect(flies.level).toBeGreaterThan(starts.level); expect(flies.rate).toBeGreaterThan(starts.rate);
    s.phase = 'lands'; s.age = 1; expect(of(c, 'drone')[0].own).toBe(false); s.age = SCOUT.lands + 1.2; expect(of(c, 'drone')).toEqual([]);
    const p = PORTS[4], row = { kind: 5, id: 4 + FILM * 2048, turn: 0, busy: false, up: false, x: p.x + 5, y: 9, z: p.z, yaw: 0, a: 0, b: 0, c: 0 }, other = city(); run(other.drones, 0.1); other.drones.hear(7, [row]); expect(of(other, 'drone')).toEqual([expect.objectContaining({ x: p.x + 5, own: false })]);
  });
  it('are robots that hum while they roll, and the brushes of those who sweep also on the spot', () => {
    const c = city(); let rolls = 0; for (let t = 0; t < 120; t += 1) { c.workers.update(1, t, flat, 9999, 9999); for (const w of c.workers.all) { const h = machines(c, flat).find((e) => e.id === w); if (w.round.trade === 'sweep') expect(h?.bed).toBe('brush'); else if (w.v < 0.02) expect(h).toBeUndefined(); else if (w.v > 0.3) { expect(h?.bed).toBe('servo'); rolls++; } } }
    expect(rolls).toBeGreaterThan(50); const [w] = c.workers.all.filter((e) => e.round.trade === 'sweep'); w.v = 0; expect(machines(c, flat).find((h) => h.id === w)!.level).toBeCloseTo(0.3);
  });
  it('is a taxi as long as it changes, and its plates lock one after the other', () => {
    const c = city(); expect(of(c, 'servo')).toEqual([]); c.taxi.morph = 0.5; expect(of(c, 'servo')).toHaveLength(1); c.taxi.morph = 1; expect(of(c, 'servo')).toEqual([]);
    expect(SNAPS.length).toBeGreaterThan(12); expect(SNAPS[0]).toBeGreaterThan(0.1); expect(SNAPS.at(-1)).toBeLessThanOrEqual(1); expect([...SNAPS].sort((a, b) => a - b)).toEqual(SNAPS);
  });
});
