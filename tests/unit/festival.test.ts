import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { ALL, FEW, program } from '@/world/view/city/LandmarksFestival';

const at = (list: readonly number[], t: number) => { const out = [new Vector3(), new Vector3()]; program(list, t, out); return out; };

describe('festival of lights', () => {
  it('shows every picture once in a round, in its order', () => {
    for (const list of [ALL, FEW]) expect(list.map((_, k) => at(list, k * 16 + 8)[0].x)).toEqual([...list]);
    expect(at(ALL, 6 * 16 + 8)[0].x).toBe(ALL[0]);
  });
  it('never gets darker or brighter while one picture turns into the next, and goes on in both without a jump', () => {
    for (let t = 0; t < 200; t += 0.37) { const [now, last] = at(ALL, t); expect(now.z + last.z).toBeCloseTo(1); expect(last.y - now.y).toBeCloseTo(16); }
    const [before] = at(ALL, 15.999), [, after] = at(ALL, 16.001);
    expect([after.x, after.y, after.z]).toEqual([before.x, expect.closeTo(before.y, 1), expect.closeTo(before.z, 1)]);
  });
});
