import { describe, expect, it } from 'vitest';
import type { Solid } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { DEEP, GAP, LEVEL, wrap } from '@/world/view/site/Wrap';
import { nearest } from '@/world/view/site/SiteSigns';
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
  it('puts a sign above the nearest ten of a kind that is worked on, and above nobody far away', () => {
    const all = Array.from({ length: 30 }, (_, i) => ({ x: 60 - i * 3, y: 1, z: 0 })), at = nearest(all, 0, 0);
    expect(at).toHaveLength(10); expect(at[0].x).toBe(0); expect(Math.max(...at.map((o) => Math.abs(o.x)))).toBe(15); expect(nearest([{ x: 46, y: 0, z: 0 }], 0, 0)).toEqual([]);
  });
  it('goes round the whole object up to its top, and stands on the roof of a lower part', () => {
    const box = (x: number, z: number, w: number, d: number, top: number, kind?: number): Solid => ({ ring: [x, z, x + w, z, x + w, z + d, x, z + d], base: 0, top, ...(kind === undefined ? {} : { kind }) });
    const all = wrap(city(box(80, 80, 20, 12, 10)), 90, 80)!, mid = (b: (typeof all)[number]) => [b.x + (Math.cos(b.turn) * b.wide) / 2 + Math.sin(b.turn) * (GAP + DEEP / 2), b.z - (Math.sin(b.turn) * b.wide) / 2 + Math.cos(b.turn) * (GAP + DEEP / 2)];
    // four sides, all of them outside, and every corner is closed
    expect(new Set(all.map((b) => Math.round(b.turn / 1.5708) & 3)).size).toBe(4); expect(all.every((b) => { const [x, z] = mid(b); return x < 80 || x > 100 || z < 80 || z > 92; })).toBe(true); expect(all.every((b) => b.levels === Math.round(10 / LEVEL) && b.low === 0)).toBe(true);
    expect(all.reduce((l, b) => l + b.wide, 0)).toBeCloseTo(64 + 4 * (GAP + DEEP), 1); expect(all.filter((b) => b.end)).toHaveLength(4);
    const tower = wrap(city(box(80, 80, 20, 12, 10), box(85, 83, 8, 6, 30)), 90, 80)!; expect(tower.filter((b) => b.low === 10).length).toBeGreaterThan(8); expect(tower.filter((b) => b.low === 10).every((b) => b.levels === Math.round(20 / LEVEL))).toBe(true);
    // in a row of houses the ones next door have none, and there is nothing between them
    const row = wrap(city(...Array.from({ length: 11 }, (_, i) => box(i * 20, 80, 20, 12, 10, 0))), 90, 80)!, xs = row.map((b) => mid(b)[0]); expect(Math.min(...xs)).toBeGreaterThan(80); expect(Math.max(...xs)).toBeLessThan(100); expect(row).toHaveLength(16);
    // two that stand alone are one
    expect(wrap(city(box(80, 80, 20, 12, 10, 0), box(100, 80, 20, 12, 10, 0)), 90, 80)!.length).toBeGreaterThan(40); expect(wrap(city(), 90, 80)).toEqual([]);
    // part of it lies where nothing is loaded yet
    expect(wrap(city(box(230, 80, 40, 12, 10)), 240, 80)).toBeNull();
  });
});
