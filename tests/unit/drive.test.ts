import { describe, expect, it } from 'vitest';
import { CELLS, type Solid } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { createMover } from '@/world/core/mover';
import { Bearing, drive, DRIVES, fits, still, type Wants } from '@/world/play/drive';
import { CARS, HULLS, isHull, isSky, KERB_RIDES, type Ride, SKIES } from '@/world/play/seat';
import { KIND } from '@/world/view/city/CarsTraffic';

const N = CELLS + 1, KINDS = (Object.keys(DRIVES) as Ride[]).filter((k) => !isHull(k) && !isSky(k)), IDLE: Wants = { gas: 0, right: 0, hand: false, turbo: false }, GAS = { ...IDLE, gas: 1 };
const box = (x0: number, z0: number, x1: number, z1: number, top: number): Solid => ({ ring: [x0, z0, x1, z0, x1, z1, x0, z1], base: -1, top });
/** 250 m of road; `rise`: height at a place. */
function road(solids: Solid[] = [], rise: (x: number, z: number) => number = () => 0): Ground {
  const g = new Ground(), heights = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) heights[j * N + i] = rise(i * 5, j * 5);
  g.add({ cx: 0, cz: 0, heights, solids, things: [] }); return g;
}
/** Drives for so many seconds; the wishes may depend on the time. */
function go(kind: Ride, seconds: number, w: Wants | ((t: number) => Wants), g = road(), at = createMover(125, g.height(125, 20)!, 20), q = still()) {
  let hit = 0, side = 0, high = 0; for (let i = 0; i < seconds * 60; i++) { drive(kind, at, q, typeof w === 'function' ? w(i / 60) : w, g); hit = Math.max(hit, q.hit); side = Math.max(side, Math.abs(q.side)); high = Math.max(high, at.y); }
  return { m: at, q, hit, side, high };
}

describe('how the vehicles drive', () => {
  it('has a way to drive for everything, in the order of the traffic', () => { expect(CARS.map((c) => c.slice(4))).toEqual(Object.keys(KIND)); expect(Object.keys(DRIVES).toSorted()).toEqual([...KERB_RIDES, ...CARS, ...HULLS, ...SKIES].toSorted()); });
  it('gains speed, never more than it can, rolls out and brakes harder than it rolls', () => {
    for (const k of KINDS) {
      const d = DRIVES[k], a = go(k, 6, GAS); expect(a.q.speed, k).toBeGreaterThan(d.top * 0.85); expect(a.q.speed, k).toBeLessThanOrEqual(d.top + 0.01);
      const from = () => ({ ...createMover(125, 0, 20), vz: d.top }), roll = go(k, 1, IDLE, undefined, from()), brake = go(k, 1, { ...IDLE, gas: -1 }, undefined, from());
      expect(roll.q.speed, k).toBeGreaterThan(d.top * 0.4); expect(brake.q.speed, k).toBeLessThan(roll.q.speed - 2); expect(go(k, 14, IDLE, undefined, from()).q.speed, k).toBe(0);
    }
  });
  it('goes backwards, and to the right with the wheel to the right both ways', () => {
    const back = go('car-sedan', 3, { ...IDLE, gas: -1 }, undefined, createMover(125, 0, 100)); expect(back.q.speed).toBeCloseTo(-DRIVES['car-sedan'].back, 1); expect(back.m.z).toBeLessThan(90);
    // looking to +z the right is at -x
    for (const k of KINDS) expect(go(k, 1.6, { ...GAS, right: 1 }).m.x, k).toBeLessThan(125);
    const turned = go('car-sedan', 2, { ...IDLE, gas: -1, right: 1 }, undefined, createMover(125, 0, 100)); expect(turned.m.heading).toBeGreaterThan(0.1); expect(turned.m.x).toBeLessThan(125);
  });
  it('does not turn on the spot, and in a wider bend the faster it is', () => {
    expect(go('moto', 1, { ...IDLE, right: 1 }).m.heading).toBeCloseTo(0, 5);
    const rate = (v: number) => { const { q } = go('car-racer', 0.8, { ...IDLE, gas: 0.6, right: 1 }, undefined, { ...createMover(125, 0, 20), vz: v }); return q.speed / q.turn; };
    expect(rate(22)).toBeGreaterThan(rate(8) * 1.5);
  });
  it('drifts with the handbrake and holds the road without it', () => {
    for (const k of ['moto', 'hover', 'car-sedan', 'car-racer'] as const) { const at = () => ({ ...createMover(125, 0, 20), vz: 16 }), a = go(k, 1, { ...GAS, right: 1 }, undefined, at()), b = go(k, 1, { ...GAS, right: 1, hand: true }, undefined, at()); expect(b.side, k).toBeGreaterThan(a.side * 1.7); expect(b.side, k).toBeGreaterThan(3); expect(Math.abs(b.m.heading), k).toBeGreaterThan(Math.abs(a.m.heading)); }
  });
  it('burns its turbo until it is empty and fills it again', () => {
    const at = createMover(125, 0, 10), q = still(); go('car-racer', 2.5, { ...GAS, turbo: true }, undefined, at, q); expect(q.speed).toBeGreaterThan(DRIVES['car-racer'].top + 2); expect(q.burns).toBe(true); expect(q.tank).toBeLessThan(0.3);
    const w = still(); go('scooter', 6, { ...GAS, turbo: true }, undefined, undefined, w); expect(w.tank).toBeLessThan(0.45); go('scooter', 7.5, IDLE, undefined, undefined, w); expect(w.tank).toBe(1);
  });
  it('never gets into a wall, comes back from it a little and is not stuck there', () => {
    const g = road([box(0, 60, 250, 62, 6)]);
    for (const k of KINDS) {
      const d = DRIVES[k]; for (const right of [0, 0.5]) { const a = go(k, 6, { ...GAS, right, turbo: true }, g); expect(a.m.z + Math.cos(a.m.heading) * d.long, k).toBeLessThan(60.01); if (!right) expect(a.hit, k).toBeGreaterThan(3); }
      const b = createMover(125, 0, 45), q = still(); go(k, 4, GAS, g, b, q); const z = b.z; go(k, 2, { ...IDLE, gas: -1 }, g, b, q); expect(b.z, k).toBeLessThan(z - 1);
    }
  });
  it('slides along a wall that it meets at a small angle', () => { const at = createMover(125, 0, 20, 0.25), g = road([box(135, 0, 140, 250, 6)]), a = go('car-sedan', 5, GAS, g, at); expect(a.m.x + 0.9).toBeLessThan(135.05); expect(a.m.z).toBeGreaterThan(60); });
  it('climbs a kerb, stays on a hill, flies off an edge and comes down', () => {
    for (const k of KINDS) expect(go(k, 5, GAS, road([box(100, 40, 150, 250, 0.15)])).m.y, k).toBeCloseTo(0.15, 2);
    const hill = go('moto', 5, GAS, road([], (_, z) => Math.max(0, z - 40) * 0.2)); expect(hill.m.y).toBeGreaterThan(3); expect(hill.m.grounded).toBe(true);
    const at = createMover(125, 0.39, 60), q = still(), g = road([box(100, 30, 150, 80, 0.39)]); let air = 0, down = 0; q.speed = 15; at.vz = 15; for (let i = 0; i < 180; i++) { drive('hover', at, q, GAS, g); air = Math.max(air, q.air); down = Math.max(down, q.down); } expect(air).toBeGreaterThan(0.05); expect(down).toBeGreaterThan(1); expect(at.y).toBeCloseTo(0, 5);
  });
  it('stays in the world', () => { for (const k of KINDS) { const a = go(k, 12, { ...GAS, turbo: true }, road(), createMover(125, 0, 215)); expect(a.m.z, k).toBeLessThan(250); expect(Number.isFinite(a.q.speed)).toBe(true); } });
  it('knows where it has room', () => { const g = road([box(120, 60, 130, 70, 3)]); expect(fits(g, 'car-bus', 125, 30, 0)).toBe(true); expect(fits(g, 'car-bus', 125, 56, 0)).toBe(false); expect(fits(g, 'moto', 125, 56, 0)).toBe(true); expect(fits(g, 'moto', 125, 400, 0)).toBe(false); });
  it('tells from the way alone how it leans, brakes and burns', () => {
    const g = road(), b = new Bearing('moto'), at = createMover(125, 0, 20), q = still(), run = (s: number, w: Wants) => { for (let i = 0; i < s * 60; i++) { drive('moto', at, q, w, g); b.update(1 / 60, at, g); } };
    run(2, GAS); expect(b.speed).toBeCloseTo(q.speed, 0); expect(b.roll).toBeCloseTo(0, 2); expect(b.burn).toBeLessThan(0.05); run(1.4, { ...GAS, turbo: true }); expect(b.burn).toBeGreaterThan(0.6);
    run(0.7, { ...GAS, right: 1 }); expect(b.roll).toBeGreaterThan(0.2); expect(b.wheel).toBeGreaterThan(0.1); run(0.4, { ...IDLE, gas: -1 }); expect(b.brake).toBeGreaterThan(0.5); expect(b.pitch).toBeLessThan(-0.03);
  });
  it('changes up one step after the other, does not hunt to and fro, and comes back to the first', () => {
    const at = createMover(125, 0, 5), q = still(), g = road(), seen: number[] = []; for (let i = 0; i < 6 * 60; i++) { drive('car-racer', at, q, { ...GAS, gas: i < 240 ? 1 : -1 }, g); if (q.speed > 0 && seen.at(-1) !== q.gear) seen.push(q.gear); expect(q.revs).toBeGreaterThanOrEqual(0); expect(q.revs).toBeLessThanOrEqual(1); }
    const top = Math.max(...seen); expect(top).toBeGreaterThan(2); expect(seen.slice(0, top)).toEqual(Array.from({ length: top }, (_, i) => i + 1)); expect(seen.at(-1)).toBeLessThan(top);
  });
  it('has less hold in a bend for whoever brakes hard', () => { const turn = (gas: number) => { const at = { ...createMover(125, 0, 20), vz: 18 }; go('car-sedan', 0.35, { ...IDLE, gas, right: 1 }, undefined, at); return Math.abs(at.heading); }; expect(turn(-1)).toBeLessThan(turn(0.5)); });
  it('hangs in springs: they give way on landing, swing back and settle', () => {
    const b = new Bearing('car-sedan'), g = road(), at = { x: 125, y: 2, z: 40, heading: 0 }; let low = 0, high = 0; for (let i = 0; i < 240; i++) { at.y = Math.max(0, 2 - 9 * (i / 60) ** 2); b.update(1 / 60, at, g); low = Math.min(low, b.rise); if (i > 40) high = Math.max(high, b.rise); }
    expect(low).toBeLessThan(-0.05); expect(high).toBeGreaterThan(0.005); expect(Math.abs(b.rise)).toBeLessThan(0.004);
  });
  it('is bent on the side of the blow and not by its own brakes, and mends itself', () => {
    const b = new Bearing('car-sedan'), g = road([box(0, 60, 250, 62, 6)]), at = createMover(125, 0, 20), q = still(), run = (s: number, w: Wants) => { for (let i = 0; i < s * 60; i++) { drive('car-sedan', at, q, w, g); b.update(1 / 60, at, g); } };
    run(1, GAS); run(1, { ...IDLE, gas: -1 }); expect(Math.hypot(b.hurtX, b.hurtZ)).toBe(0); run(5, GAS); expect(b.hurtZ).toBeGreaterThan(0.15); expect(Math.abs(b.hurtX)).toBeLessThan(0.1); const was = b.hurtZ; run(20, IDLE); expect(b.hurtZ).toBeLessThan(was * 0.5);
  });
});
