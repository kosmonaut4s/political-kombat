import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { BOARDS, CITY_START, placesIn } from '@/world/city/places';
import { DRIFT, heat, Job, JOB_KINDS, type JobKind, plan, reach, RIDDLES, WISHES } from '@/world/guide/jobs';
import { quiet } from '@/world/people/routes';
import { Haunts } from '@/world/view/city/Life';

const DIR = 'public/assets/world/', haunts = new Haunts(), roll = (x: number, z: number) => haunts.roll(x, z);
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });
const dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const from = [CITY_START, ...BOARDS.filter((b) => ['potsdamer', 'friedrichstrasse', 'alexanderplatz', 'checkpoint', 'rathaus'].includes(b.id)).map((b) => ({ x: b.x + Math.sin(b.turn) * 2, z: b.z + Math.cos(b.turn) * 2 }))];

describe('jobs in the street', () => {
  const FEET: JobKind[] = ['parcel', 'race', 'sign', 'lost'];
  it.each(FEET)('%s: every stop is on the pavement, can be reached, is away from memorials, and there is time enough for it', (kind) => {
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
  it('gates stand in the street, passengers at its edge, and there is time enough to drive there', () => {
    // in the middle of Alexanderplatz there is no street near enough, so that somebody gets another job there
    from.filter(({ x }) => x < 2300).forEach(({ x, z }, k) => {
      const rally = plan('rally', roll, x, z, dice(k * 31 + 5))!, taxi = plan('taxi', roll, x, z, dice(k * 17 + 3))!; expect(rally?.stops, `${x} ${z}`).toHaveLength(8); expect(taxi?.stops, `${x} ${z}`).toHaveLength(2);
      for (const s of rally.stops) { expect(roll(s.x, s.z)).toBe(1.6); expect(quiet(s.x, s.z, 9)).toBe(false); }
      for (const s of taxi.stops) { expect(roll(s.x, s.z)).toBe(1); expect(quiet(s.x, s.z, 9)).toBe(false); expect(reach(roll, s.x, s.z, 9, 1.6).length).toBeGreaterThan(0); }
      for (const p of [rally, taxi]) { let at = { x, z }, way = 0; for (const s of p.stops) { way += Math.hypot(s.x - at.x, s.z - at.z); at = s; } expect(p.seconds).toBeGreaterThan(way / 6); expect(p.seconds).toBeLessThan(300); }
    });
  });
  it('photos and clues lead to three famous places that are no memorials, each with a riddle, in less time than the server gives', () => {
    for (const b of BOARDS) expect(!!RIDDLES[b.id], b.id).toBe(!b.calm);
    for (const kind of ['photo', 'clues'] as const) for (const { x, z } of from) for (let i = 1; i < 6; i++) { const p = plan(kind, roll, x, z, dice(i * 977))!; expect(new Set(p.stops.map((s) => s.id)).size).toBe(3); for (const s of p.stops) expect(BOARDS.find((b) => b.id === s.id)!.calm).toBeFalsy(); expect(p.seconds).toBeLessThanOrEqual(840); }
  });
  it('the drone flies where one can walk, away from memorials; whoever follows it wins, whoever comes too near or falls behind loses it', () => {
    from.forEach(({ x, z }, k) => {
      const p = plan('drone', roll, x, z, dice(k * 13 + 11))!; expect(p, `${x} ${z}`).not.toBeNull(); for (const s of p.stops) expect(quiet(s.x, s.z, 9)).toBe(false);
      const good = new Job(p), near = new Job(p), far = new Job(p), trail: { x: number; z: number }[] = [];
      for (let i = 0; i < 6000 && good.state === 'on'; i++) { trail.push({ ...good.fly }); const b = trail[Math.max(0, trail.length - 300)]; good.update(1 / 60, b.x, b.z); near.update(1 / 60, near.fly.x, near.fly.z); far.update(1 / 60, x - 60, z); }
      expect([good.state, near.state, far.state]).toEqual(['won', 'lost', 'lost']);
    });
  });
  it('drives count: the clock waits for a vehicle, gates and passengers want one, wishes cost time, and only drifting passes the test', () => {
    const stops = [{ x: 10, z: 0 }, { x: 90, z: 0 }], go = (speed: number, drifts = false) => ({ speed, drifts });
    const rally = new Job({ kind: 'rally', stops, seconds: 5 }); rally.update(60, 10, 0); expect(rally.time).toBe(5); expect(rally.left).toHaveLength(2); expect(rally.update(0.1, 10, 0, go(20))).toBe(true); expect(rally.update(0.1, 90, 0)).toBe(false); expect(rally.update(0.1, 90, 0, go(9))).toBe(true); expect(rally.state).toBe('won');
    const none = new Job({ kind: 'rally', stops, seconds: 5 }); for (let i = 0; i < 400; i++) none.update(1, 0, 0); expect(none.state).toBe('lost');
    const ride = (wish: number) => { const j = new Job({ kind: 'taxi', stops, seconds: 60, wish }); expect(j.update(0.1, 10, 0, go(9))).toBe(false); expect(j.update(0.1, 10, 0, go(0))).toBe(true); return j; }, slow = ride(0), keep = ride(1), drift = ride(2);
    expect(WISHES.map((w) => w.id)).toEqual(['slow', 'keep', 'drift']);
    let t = slow.time; slow.update(1, 50, 0, go(20)); expect(t - slow.time).toBeCloseTo(3); expect(slow.cross).toBe(true); slow.update(1, 50, 0, go(8)); expect(slow.cross).toBe(false); expect(slow.update(0.1, 90, 0, go(1))).toBe(true); expect(slow.state).toBe('won');
    keep.update(1, 20, 0, go(0)); expect(keep.cross).toBe(false); keep.update(5, 20, 0, go(9)); t = keep.time; keep.update(1, 40, 0, go(0)); expect(t - keep.time).toBeCloseTo(3); expect(keep.update(0.1, 88, 0, go(0))).toBe(true);
    expect(drift.update(0.1, 90, 0, go(0))).toBe(false); drift.update(1, 60, 0, go(10, true)); expect(drift.update(0.1, 90, 0, go(0))).toBe(true);
    const test = new Job({ kind: 'drift', stops: [], seconds: 120 }); for (let i = 0; i < 60; i++) test.update(1, 0, 0, go(10)); expect(test.drifted).toBe(0); for (let i = 0; i < DRIFT / 10; i++) test.update(1, 0, 0, go(10, true)); expect(test.state).toBe('won');
  });
  it('a photo needs the place in the picture, and one place counts once', () => {
    const b = BOARDS.find((e) => e.id === 'potsdamer')!, job = new Job({ kind: 'photo', stops: [{ x: b.x, z: b.z, id: b.id }], seconds: 60 });
    expect(job.sees(b.x, b.z - 10, Math.PI)).toBeNull(); expect(job.sees(b.x, b.z - 90, 0)).toBeNull(); const s = job.sees(b.x, b.z - 10, 0)!; expect(s.id).toBe('potsdamer'); job.update(1, b.x, b.z); expect(job.state).toBe('on'); job.snap(s); expect(job.state).toBe('won'); expect(job.sees(b.x, b.z - 10, 0)).toBeNull();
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
