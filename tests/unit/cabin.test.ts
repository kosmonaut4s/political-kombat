import { Matrix4, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BAR_TURN, CABINS, HULL_ROOMS, frameOf, guestOf, held, hold, lay, postOf } from '@/world/play/cabin';
import { Bearing } from '@/world/play/drive';
import { CARS, KERB_RIDES } from '@/world/play/seat';

describe('where somebody sits', () => {
  it.each(CARS.map((k, i) => [k, i] as const))('%s: hips, wheel and pedals are inside of it, and arms and legs reach them', (kind, i) => {
    const h = hold(held(kind)!, kind, null), [front, back, floor, roof, half] = CABINS[i];
    for (const v of [h.hip, h.hands.l, h.hands.r, h.feet.l, h.feet.r]) { expect(Math.abs(v.x)).toBeLessThan(half); expect(v.y).toBeGreaterThan(floor); expect(v.y).toBeLessThan(roof); expect(v.z).toBeGreaterThan(back); expect(v.z).toBeLessThan(front); }
    expect(h.hands.l.x).toBeGreaterThan(h.hands.r.x); expect(h.feet.l.x).toBeGreaterThan(h.feet.r.x);
    for (const s of ['l', 'r'] as const) { expect(h.feet[s].distanceTo(h.hip)).toBeLessThan(0.92); expect(h.hands[s].distanceTo(h.hip.clone().add(new Vector3(0, 0.45, -0.12)))).toBeLessThan(0.66); }
  });
  it('beside the driver of every car but the racer there is a seat of the same height on the right, with room for hands and feet', () => {
    expect(CARS.filter((k) => !guestOf(k))).toEqual(['car-racer']); expect([guestOf('moto'), guestOf('tram')]).toEqual([null, null]);
    for (const [i, kind] of CARS.entries()) {
      const p = guestOf(kind); if (!p) continue; const h = hold(held(kind, true)!, kind, null), [front, back, floor, roof, half] = CABINS[i]; expect(p.hip[0]).toBe(-postOf(kind)!.hip[0]);
      for (const v of [h.hip, h.hands.l, h.hands.r, h.feet.l, h.feet.r]) { expect(v.x, kind).toBeLessThan(0.02); expect(v.x, kind).toBeGreaterThan(-half); expect(v.y).toBeGreaterThan(floor); expect(v.y).toBeLessThan(roof); expect(v.z).toBeGreaterThan(back); expect(v.z).toBeLessThan(front); }
      expect(h.hands.l.x).toBeGreaterThan(h.hands.r.x); expect(h.feet.l.x).toBeGreaterThan(h.feet.r.x);
    }
  });
  it('whoever steers a boat or a tram is inside of it, and reaches wheel, levers and pedals whatever they do', () => {
    for (const [kind, at] of [['tram', 0], ['boat-taxi', 2], ['boat-police', 3]] as const) {
      const p = postOf(kind)!, b = new Bearing(kind), h = held(kind)!, [front, back, floor, roof, half] = HULL_ROOMS[at]; expect(p.roof).toBeLessThan(roof);
      for (const [wheel, gain] of [[0, 0], [1, 2], [-1, -4]]) {
        Object.assign(b, { wheel, gain }); hold(h, kind, b);
        for (const v of [h.hip, h.hands.l, h.hands.r, h.feet.l, h.feet.r]) { expect(Math.abs(v.x), kind).toBeLessThan(half); expect(v.y).toBeGreaterThan(floor); expect(v.y).toBeLessThan(roof); expect(v.z).toBeGreaterThan(back); expect(v.z).toBeLessThan(front); }
        for (const s of ['l', 'r'] as const) { expect(h.feet[s].distanceTo(h.hip), kind).toBeLessThan(0.92); expect(h.hands[s].distanceTo(h.hip.clone().add(new Vector3(0, 0.45, -0.06))), kind).toBeLessThan(0.66); }
      }
    }
  });
  it('hands stay on the wheel and on the bars while they turn, the right foot goes to the brake', () => {
    for (const kind of [...CARS, ...KERB_RIDES]) {
      const h = held(kind)!, b = new Bearing(kind), p = postOf(kind)!, wide = 2 * p.r;
      for (const wheel of [-1, -0.4, 0, 0.7, 1]) { b.wheel = wheel; hold(h, kind, b); expect(h.hands.l.distanceTo(h.hands.r)).toBeCloseTo(wide, 2); }
    }
    const h = held('car-sedan')!, b = new Bearing('car-sedan'), gas = hold(h, 'car-sedan', b).feet.r.clone(); b.brake = 1; expect(hold(h, 'car-sedan', b).feet.r.x - gas.x).toBeCloseTo(0.13);
    expect(BAR_TURN).toBeGreaterThan(0);
  });
  it('whatever is turned by its shader lies as the frame says, also high above the street', () => {
    const o = { x: 310, y: 34, z: -220, yaw: 2.1, pitch: 0.3, bank: -0.5 }, to = new Object3D(); lay(o, to); to.updateMatrix();
    const spot = new Vector3(0.4, 1.1, -0.6), here = spot.clone().applyMatrix4(new Matrix4().makeRotationY(o.yaw)).add(new Vector3(o.x, o.y, o.z)).applyMatrix4(to.matrix);
    expect(here.distanceTo(spot.applyMatrix4(frameOf(o, new Matrix4())))).toBeLessThan(1e-9);
  });
});
