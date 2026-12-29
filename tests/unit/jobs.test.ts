import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { BOARDS, CITY_START, placesIn } from '@/world/city/places';
import { heat, Job, JOB_KINDS, plan, reach } from '@/world/guide/jobs';
import { quiet } from '@/world/people/routes';
import { Haunts } from '@/world/view/city/Life';

const DIR = 'public/assets/world/', haunts = new Haunts(), roll = (x: number, z: number) => haunts.roll(x, z);
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const from = [CITY_START, ...BOARDS.filter((b) => ['potsdamer', 'friedrichstrasse', 'alexanderplatz', 'checkpoint', 'rathaus'].includes(b.id)).map((b) => ({ x: b.x + Math.sin(b.turn) * 2, z: b.z + Math.cos(b.turn) * 2 }))];

describe('jobs in the street', () => {
  it.each(JOB_KINDS)('%s: every stop is on the pavement, can be reached, is away from memorials, and there is time enough for it', (kind) => {
    from.forEach(({ x, z }, k) => {
      const p = plan(kind, roll, x, z, dice(k * 99 + 7))!; expect(p, `${x} ${z}`).not.toBeNull();
      let at = { x, z }, way = 0;
      for (const s of p.stops) {
        expect(roll(s.x, s.z)).toBe(1); expect(quiet(s.x, s.z, 9)).toBe(false);
        const near = reach(roll, at.x, at.z, 260).find((r) => Math.hypot(r.x - s.x, r.z - s.z) < 1.6); expect(near, kind).toBeDefined(); if (kind !== 'sign') way += near!.d; at = s;
      }
      // the way along the grid at the speed of a runner
      expect(p.seconds).toBeGreaterThan(way / 5); expect(p.seconds).toBeLessThan(240);
    });
  });
  it('a race finds its way out of a dead end, wherever the dice lead it', () => {
    let none = 0; for (const { x, z } of from) for (let i = 1; i <= 8; i++) if (!plan('race', roll, x, z, dice(i * 7919))) none++;
    expect(none).toBe(0);
  });
  it('has no place for it where nobody can walk', () => { for (const kind of JOB_KINDS) expect(plan(kind, () => null, 0, 0)).toBeNull(); });
  it('counts the stops of a race in their order, others in any, and ends once', () => {
    const stops = [{ x: 10, z: 0 }, { x: 20, z: 0 }], race = new Job({ kind: 'race', stops, seconds: 5 }), sign = new Job({ kind: 'sign', stops, seconds: 5 });
    expect(race.update(0.1, 20, 0)).toBe(false); expect(sign.update(0.1, 20, 0)).toBe(true); expect(sign.goal(20, 0)).toBe(stops[0]);
    expect(race.update(0.1, 10, 0)).toBe(true); expect(race.update(0.1, 20, 0)).toBe(true); expect(race.state).toBe('won'); expect(race.update(9, 20, 0)).toBe(false); expect(race.state).toBe('won');
    sign.update(9, 50, 0); expect(sign.state).toBe('lost'); expect(sign.update(1, 10, 0)).toBe(false);
  });
  it('says how warm it is', () => { expect([3, 10, 20, 40, 99].map(heat)).toEqual(['kochend heiß', 'heiß', 'warm', 'kühl', 'eiskalt']); });
});
