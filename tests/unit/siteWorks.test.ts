import { describe, expect, it } from 'vitest';
import type { Solid } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { survey } from '@/world/view/SiteWorks';

const city = (...solids: Solid[]) => { const g = new Ground(); g.add({ cx: 0, cz: 0, heights: new Float32Array(51 * 51), things: [], solids }); return g; };
const wall = (z: number, top: number, slant = 0): Solid => ({ ring: [80, z - 20 * slant, 120, z + 20 * slant, 120, z + 12, 80, z + 12], base: 0, top });

describe('a building site in the city', () => {
  it('waits for the ground, and puts a scaffold against the wall somebody looks at, as high as the wall', () => {
    expect(survey(new Ground(), { x: 100, z: 60, heading: 0 })).toBeNull();
    const p = survey(city(wall(80, 7)), { x: 100, z: 60, heading: 0 })!;
    expect(p.z).toBeGreaterThan(79.5); expect(p.z).toBeLessThan(80.1); expect(Math.cos(p.turn)).toBeCloseTo(-1, 3); expect([p.levels, p.bays, p.front]).toEqual([3, 5, 6]);
    expect(survey(city(wall(80, 40)), { x: 100, z: 60, heading: 0 })!.levels).toBe(6);
  });
  it('lies along a wall that is not at a right angle to the view', () => {
    const slant = 0.3, p = survey(city(wall(80, 9, slant)), { x: 100, z: 60, heading: 0 })!, out = [Math.sin(p.turn), Math.cos(p.turn)], along = [1, slant];
    expect(Math.abs(out[0] * along[0] + out[1] * along[1])).toBeLessThan(0.03); expect(out[1]).toBeLessThan(0);
  });
  it('never fences in whoever watches, and has no scaffold where there is no wall', () => {
    for (const d of [2, 3, 5, 9, 30]) { const p = survey(city(wall(60 + d, 9)), { x: 100, z: 60, heading: 0 })!; expect(p.front, `${d}`).toBeLessThan(d - 1); }
    expect(survey(city(), { x: 100, z: 60, heading: 0 })).toMatchObject({ levels: 0, z: 68, front: 2.6 });
  });
});
