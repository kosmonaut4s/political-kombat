import { readFileSync } from 'node:fs';
import { Matrix4, Object3D, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BAR_TURN, BERTHS, BRIDGE_ROOM, CABINS, GLIDER_ROOM, HULL_ROOMS, frameOf, guestOf, held, hold, lay, LOUNGE, postOf, seatIn } from '@/world/play/cabin';
import { beside } from '@/world/play/climb';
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
    expect(CARS.filter((k) => !guestOf(k))).toEqual(['car-racer']); expect([guestOf('scooter'), guestOf('bike'), guestOf('sky-parcel')]).toEqual([null, null, null]); expect(guestOf('sky-car')?.hip[0]).toBe(-postOf('sky-car')!.hip[0]);
    for (const [i, kind] of CARS.entries()) {
      const p = guestOf(kind); if (!p) continue; const h = hold(held(kind, true)!, kind, null), [front, back, floor, roof, half] = CABINS[i]; expect(p.hip[0]).toBe(-postOf(kind)!.hip[0]);
      for (const v of [h.hip, h.hands.l, h.hands.r, h.feet.l, h.feet.r]) { expect(v.x, kind).toBeLessThan(0.02); expect(v.x, kind).toBeGreaterThan(-half); expect(v.y).toBeGreaterThan(floor); expect(v.y).toBeLessThan(roof); expect(v.z).toBeGreaterThan(back); expect(v.z).toBeLessThan(front); }
      expect(h.hands.l.x).toBeGreaterThan(h.hands.r.x); expect(h.feet.l.x).toBeGreaterThan(h.feet.r.x);
    }
  });
  it('in a boat and in a tram everybody who is taken along has a seat of their own, inside and out of the way of the driver and of the aisle', () => {
    for (const [kind, room] of [['tram', HULL_ROOMS[0]], ['boat-taxi', HULL_ROOMS[2]], ['boat-police', HULL_ROOMS[3]]] as const) {
      const [front, back, floor, roof, half] = room, helm = postOf(kind)!, hips = Array.from({ length: BERTHS[kind] }, (_, n) => { const h = hold(held(kind, true, n)!, kind, null); for (const v of [h.hip, h.hands.l, h.hands.r, h.feet.l, h.feet.r]) { expect(Math.abs(v.x), kind).toBeLessThan(half); expect(v.y).toBeGreaterThan(floor); expect(v.y).toBeLessThan(roof); expect(v.z).toBeGreaterThan(back); expect(v.z).toBeLessThan(front); } expect(h.feet.l.distanceTo(h.hip)).toBeLessThan(0.92); return h.hip; });
      for (const [n, hip] of hips.entries()) { expect(Math.abs(hip.x), kind).toBeGreaterThan(0.4); expect(hip.distanceTo(new Vector3(...helm.hip))).toBeGreaterThan(0.7); for (const o of hips.slice(n + 1)) expect(o.distanceTo(hip)).toBeGreaterThan(0.85); }
    }
  });
  it('in the lounge of the airship everybody has a seat of their own on a sofa and looks out of the window', () => {
    const lies = { x: 200, y: 80, z: -40, yaw: 0, pitch: 0, bank: 0 }, seats = Array.from({ length: LOUNGE }, (_, n) => { const h = hold(held('sky-ship', true, n)!, 'sky-ship', null), m = seatIn(h, lies, new Matrix4()), at = (v: Vector3) => v.clone().applyMatrix4(m).sub(new Vector3(200, 80, -40)); return { hip: at(h.hip), feet: [at(h.feet.l), at(h.feet.r)], eye: at(h.sat.eye), looks: new Vector3(0, 0, 1).transformDirection(m) }; });
    for (const [n, { hip, feet, eye, looks }] of seats.entries()) {
      const side = n % 2 ? -1 : 1; expect(looks.x).toBeCloseTo(side, 5); expect(hip.x * side).toBeGreaterThan(0.8); expect(hip.x * side).toBeLessThan(1.4); expect(hip.z).toBeGreaterThan(0.6); expect(hip.z).toBeLessThan(10.9); expect(eye.y).toBeLessThan(3.4);
      for (const f of feet) { expect(f.x * side).toBeGreaterThan(hip.x * side + 0.3); expect(f.y).toBeLessThan(1.4); expect(f.y).toBeGreaterThan(0.95); }
      for (const [k, o] of seats.entries()) if (k !== n) expect(o.hip.distanceTo(hip)).toBeGreaterThan(0.7);
    }
    expect(seats[0].hip.z).toBeGreaterThan(seats[LOUNGE - 1].hip.z); // the first is near the bridge
  });
  it('whoever steers a boat, a tram, a hover car or the airship is inside of it, and reaches wheel, levers and pedals whatever they do', () => {
    for (const [kind, room] of [['tram', HULL_ROOMS[0]], ['boat-taxi', HULL_ROOMS[2]], ['boat-police', HULL_ROOMS[3]], ['sky-car', GLIDER_ROOM], ['sky-ship', BRIDGE_ROOM]] as const) {
      const p = postOf(kind)!, b = new Bearing(kind), h = held(kind)!, [front, back, floor, roof, half] = room; expect(p.roof).toBeLessThan(roof);
      for (const [wheel, gain] of [[0, 0], [1, 2], [-1, -4]]) {
        Object.assign(b, { wheel, gain }); hold(h, kind, b);
        for (const v of [h.hip, h.hands.l, h.hands.r, h.feet.l, h.feet.r]) { expect(Math.abs(v.x), kind).toBeLessThan(half); expect(v.y).toBeGreaterThan(floor); expect(v.y).toBeLessThan(roof); expect(v.z).toBeGreaterThan(back); expect(v.z).toBeLessThan(front); }
        for (const s of ['l', 'r'] as const) { expect(h.feet[s].distanceTo(h.hip), kind).toBeLessThan(0.92); expect(h.hands[s].distanceTo(h.hip.clone().add(new Vector3(0, 0.45, -0.06))), kind).toBeLessThan(0.66); }
      }
    }
  });
  /** From where to where a piece of a model goes. */
  const model = (file: string) => {
    const b = readFileSync(`public/assets/sky/${file}.glb`), n = b.readUInt32LE(12), j = JSON.parse(b.toString('utf8', 20, 20 + n)) as { nodes: { name: string; mesh: number; scale?: number[]; translation?: number[] }[]; meshes: { primitives: { attributes: { POSITION: number } }[] }[]; accessors: { min: number[]; max: number[] }[] };
    return { has: (name: string) => j.nodes.some((e) => e.name === name), reach: (name: string) => { const o = j.nodes.find((e) => e.name === name)!, { min, max } = j.accessors[j.meshes[o.mesh].primitives[0].attributes.POSITION], at = (v: number[]) => new Vector3(...v.map((c, i) => c * (o.scale?.[i] ?? 1) + (o.translation?.[i] ?? 0))); return [at(min), at(max)]; } };
  };
  it('the model of the hover car has seat, wheel and doors where the figure is held', () => {
    const { has, reach } = model('glider');
    const { hip, wheel, r } = postOf('sky-car')!, [w0, w1] = reach('near_wheel'), [s0, s1] = reach('near_seat'), [d0, d1] = reach('near_doorL'), out = beside('sky-car');
    expect((w0.x + w1.x) / 2).toBeCloseTo(wheel[0], 2); expect(w0.y).toBeLessThan(wheel[1]); expect(w1.y).toBeGreaterThan(wheel[1]); expect((w1.x - w0.x) / 2 - r).toBeLessThan(0.03);
    expect((s0.x + s1.x) / 2).toBeCloseTo(hip[0], 2); expect(s0.y).toBeLessThan(hip[1] - 0.1); expect(s0.z).toBeLessThan(hip[2]); expect(s1.z).toBeGreaterThan(hip[2] + 0.2);
    // whoever gets in stands outside of all of it, beside the door
    expect(out[0]).toBeGreaterThan(reach('near_body')[1].x); expect(out[1]).toBeGreaterThan(d0.z); expect(out[1]).toBeLessThan(d1.z);
    for (const k of ['near_glass', 'near_paneL', 'near_paneR', 'near_doorR', 'near_pilot', 'near_sign', 'far_body', 'far_doorL', 'far_doorR', 'far_glass', 'far_paneL', 'far_paneR', 'far_sign']) expect(has(k), k).toBe(true);
  });
  it('the bridge of the airship has seat and wheel where the figure is held, and its cabin reaches into the hull', () => {
    const { has, reach } = model('airship'), { hip, wheel, r } = postOf('sky-ship')!, [w0, w1] = reach('near_wheel'), [s0, s1] = reach('near_seat'), [b0, b1] = reach('near_body');
    expect((w0.x + w1.x) / 2).toBeCloseTo(wheel[0], 2); expect((w0.y + w1.y) / 2).toBeCloseTo(wheel[1], 1); expect((w1.x - w0.x) / 2).toBeGreaterThan(r); expect((w1.x - w0.x) / 2 - r).toBeLessThan(0.1);
    expect((s0.x + s1.x) / 2).toBeCloseTo(hip[0], 2); expect(s0.z).toBeLessThan(hip[2]); expect(s1.z).toBeGreaterThan(hip[2] + 0.2); expect(b0.y).toBeGreaterThan(-0.6); expect(b1.y).toBeGreaterThan(5.2);
    for (const k of ['near_room', 'near_glass', 'near_pilot', 'near_pod', 'near_prop', 'far_body', 'far_glass', 'far_pod', 'far_prop']) expect(has(k), k).toBe(true);
  });
  it('hands stay on the wheel and on the bars while they turn, the right foot goes to the brake', () => {
    for (const kind of [...CARS, 'sky-car', ...KERB_RIDES] as const) {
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
