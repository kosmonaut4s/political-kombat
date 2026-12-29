import { describe, expect, it } from 'vitest';
import { STALLS } from '@/world/city/stalls';
import { counter, DISHES, FOOD } from '@/world/play/food';
import { DRIVE, type Ride, steer } from '@/world/play/seat';
import { nearestOf, TAKEN } from '@/world/view/city/PropsNear';
import { PRICE } from '@/world/guide/guide';

const DT = 1 / 60, ahead = { x: 0, z: 1, run: true }, none = { x: 0, z: 0, run: false };
/** So many seconds on it, on a free road unless `wall`. */
const ride = (kind: Ride, seconds: number, want: { x: number; z: number; run: boolean }, at = { speed: 0, heading: 0 }, wall = false) => { let s = at; for (let i = 0; i < seconds * 60; i++) s = steer(kind, s.speed, s.heading, wall ? 0 : s.speed, want, DT); return s; };

describe('what can be used in the street', () => {
  it('gains speed, never more than it can, and comes to a stand', () => {
    for (const kind of Object.keys(DRIVE) as Ride[]) {
      const d = DRIVE[kind], full = ride(kind, 6, ahead); expect(full.speed).toBeCloseTo(d.fast, 1); expect(ride(kind, 0.5, ahead).speed).toBeLessThanOrEqual(d.push * 0.5 + 0.1);
      expect(ride(kind, 6, { ...ahead, run: false }).speed).toBeCloseTo(d.easy, 1); expect(ride(kind, 2, none, full).speed).toBe(0);
    }
  });
  it('comes round in a bend and not on the spot, slower the sharper it is', () => {
    const back = { x: 0, z: -1, run: true }; expect(steer('moto', 0, 0, 0, back, DT).heading).toBeCloseTo(0, 2);
    expect(Math.abs(ride('moto', 5, back).heading)).toBeCloseTo(Math.PI, 1); expect(ride('moto', 0.5, { x: 1, z: 0, run: true }, { speed: 17, heading: 0 }).speed).toBeLessThan(14);
  });
  it('does not store up speed before a wall', () => expect(ride('moto', 3, ahead, undefined, true).speed).toBeLessThan(1.8));
  it('finds what is nearest, and not what somebody has taken', () => {
    const list = new Float32Array([1, 0, 0, 0, 1, 1, 0, 0, 3, 0, 0, 2, 1, 1, 0, 0]), find = () => nearestOf([{ bike: list }], ['bike'], 0, 0, 5)?.i;
    expect(find()).toBe(0); list[1] += TAKEN; expect(find()).toBe(8); list[9] += TAKEN; expect(find()).toBeUndefined();
  });
  it('sells something at every counter, for about what a robot asks for', () => {
    for (const s of STALLS) { expect(counter(s.x + Math.sin(s.turn) * 2.1, s.z + Math.cos(s.turn) * 2.1)).toBe(s); expect(DISHES[s.kind]).toBeTruthy(); }
    expect(counter(1000, 1000)).toBeNull(); for (const { price, energy } of Object.values(FOOD)) { expect(price).toBeGreaterThan(0); expect(price / energy).toBeGreaterThan(PRICE.energy / 120); expect(price).toBeLessThan(PRICE.energy); }
  });
});
