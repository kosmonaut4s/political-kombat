import { describe, expect, it } from 'vitest';
import { kerbMessage, readCity, rideNumber, rideOf } from '@/world/online/cityNet';
import type { Moving } from '@/world/play/seat';
import { type Offer, Taken } from '@/world/view/city/CarsTaken';

const above: Offer = { kind: 'car-racer', car: 377, x: 10, y: 4, z: 20, yaw: 1, pitch: 0, bank: 0, solid: 1, brake: 0, turn: 0, burn: 0, flies: true };

describe('cars out of the traffic', () => {
  it('are missing there for as long as somebody has them, and stand where they were left', () => {
    const said: Moving[] = [], t = new Taken(() => {}); t.onMove = (m) => said.push(m);
    expect(t.take(above, 4)).toBe(true); expect(t.has(377, 4)).toBe(true); expect(t.has(377, 5)).toBe(false); expect(t.take({ ...above, car: 1 }, 4)).toBe(false); expect([...t.parked()]).toHaveLength(0);
    t.leave(new Float32Array([30, 0, 40, 2])); const [p] = t.parked(); expect(p).toMatchObject({ kind: 'car-racer', car: 377, x: 30, z: 40, flies: false }); expect(t.has(377, 4)).toBe(true);
    expect(t.solids(30, 40, [])).toHaveLength(1); expect(t.solids(300, 40, [])).toHaveLength(0);
    // the same one again, in a later run of the traffic: it keeps its name
    expect(t.take(p, 6)).toBe(true); expect(said.at(-1)).toMatchObject({ do: 'take', x: 377, z: 4 }); t.leave(null); expect(t.has(377, 4)).toBe(false);
  });
  it('are told to the others, with their colours', () => {
    for (const [kind, car] of [['car-taxi', 0], ['car-stage', 539], ['car-racer', 377]] as const) expect(rideOf(rideNumber(kind, car))).toEqual({ ride: kind, car });
    expect(rideOf(rideNumber('moto'))).toEqual({ ride: 'moto' }); expect(rideOf(25).ride).toBeNull(); expect(rideOf(undefined).ride).toBeNull();
    expect(JSON.stringify(kerbMessage({ do: 'take', kind: 'car-racer', x: 377, z: 4 }))).toContain('[12,377,4]');
    const m = readCity('{"t":"kerb","all":[[12,377,4,30,0,40,2],[1,2,3]]}'), t = new Taken(() => {}); if (m?.t !== 'kerb') throw new Error('not read');
    t.moved(m.all); expect([...t.parked()]).toHaveLength(1); expect(t.has(377, 4)).toBe(true);
  });
});
