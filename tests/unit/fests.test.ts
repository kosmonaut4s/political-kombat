import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- the server has no types
import { FEST, FIGHTS, festOn, SQUARES } from '../../server/src/catalog.js';
import { CREDITS } from '@/store/wallet';
import { readCity } from '@/world/city/City';
import { placesIn, toStill } from '@/world/city/places';
import { calm } from '@/world/fight/passerby';
import { AFTER, BEGINS, BESIDE, CATCH, EVERY, festAt, GAP, goalOf, kindOf, LASTS, PLACES, placeOf, REACH, runAt, SHEET, sheetAt, SHEETS, SOON, Tally } from '@/world/guide/fests';
import { readCity as read } from '@/world/online/cityNet';
import { Haunts } from '@/world/view/city/Life';
import { HOUR } from '@/world/WorldSession';

const DIR = 'public/assets/world/', haunts = new Haunts(), T = 1_798_000_000;
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });

describe('the golden piggy bank', () => {
  it('is known to the server with the same times, squares and rewards', () => {
    expect({ ...FEST, goal: null }).toEqual({ every: EVERY, begins: BEGINS, lasts: LASTS, after: AFTER, gap: FEST.gap, beside: BESIDE, sheet: { every: SHEET.every, stays: SHEET.falls + SHEET.lies }, goal: null }); expect(SQUARES).toEqual(PLACES.map((p) => [p.x, p.z, p.r]));
    // what the game sends on time must not be too soon for the server
    expect(FEST.gap).toBeLessThan(GAP); for (let n = 0; n < 12; n++) expect(FEST.goal(n)).toBe(goalOf(n)); expect(FIGHTS.fest.win).toBe(CREDITS.fest);
    for (let i = 0; i < 4000; i++) { const t = T + i * 1.7, f = festAt(t), s = festOn(t * 1000); if (s) { expect(f.n).toBe(s.n); expect(f.place.x).toBe(s.x); } else expect(f.phase === null || f.phase === 'soon', String(t)).toBe(true); }
  });
  it('comes eight times an hour of the city, is announced, and never stays near', () => {
    expect(HOUR % EVERY).toBe(0); const n = Math.floor(T / EVERY), at = (t: number) => festAt(n * EVERY + BEGINS + t);
    expect([-SOON - 1, -SOON + 1, 1, LASTS - 1, LASTS + 1, LASTS + AFTER].map((t) => at(t).phase)).toEqual([null, 'soon', 'on', 'on', 'after', null]); expect(at(LASTS + AFTER).n).toBe(n + 1);
    const row = Array.from({ length: PLACES.length }, (_, i) => placeOf(n + i)); expect(new Set(row).size).toBe(PLACES.length); row.forEach((p, i) => { if (i) expect(Math.hypot(p.x - row[i - 1].x, p.z - row[i - 1].z)).toBeGreaterThan(400); });
  });
  it.each(PLACES.map((p) => [p.id, p] as const))('%s: nothing stands in its way, and no place of silence is near', (_, place) => {
    for (let i = 0; i < place.way.length; i += 2) { const x = place.way[i], z = place.way[i + 1]; expect(toStill(x, z), `${x} ${z}`).toBeGreaterThan(90); expect(calm(x, z)).toBe(false); }
    let far = 0, was = runAt({ n: 3, place }, 0);
    for (let t = 0; t <= LASTS; t += 0.05) {
      const p = runAt({ n: 3, place }, t), d = Math.hypot(p.x - was.x, p.z - was.z); far += d;
      expect(d, `jumps at ${t}`).toBeLessThan(0.36); expect(Math.abs(Math.atan2(Math.sin(p.yaw - was.yaw), Math.cos(p.yaw - was.yaw))), `turns at ${t}`).toBeLessThan(0.35); expect(Math.hypot(p.x - place.x, p.z - place.z)).toBeLessThan(place.r + 2);
      expect(haunts.roll(p.x, p.z), `${place.id} ${p.x.toFixed(1)} ${p.z.toFixed(1)}`).not.toBeNull(); was = p;
    }
    // whoever runs at 5 metres a second catches up with it
    expect(far / LASTS).toBeGreaterThan(3); expect(far / LASTS).toBeLessThan(4.7);
  });
  it.each(PLACES.map((p) => [p.id, p] as const))('%s: files sail down to where somebody can stand, and one that runs catches enough of them', (_, place) => {
    const show = { n: 3, place };
    for (let i = 0; i < SHEETS; i++) {
      const at = (age: number) => sheetAt(show, i, i * SHEET.every + age), end = at(SHEET.falls + 0.01)!; expect(at(-0.01)).toBeNull(); expect(at(SHEET.falls + SHEET.lies + 0.01)).toBeNull(); expect(at(0.01)!.y).toBeGreaterThan(SHEET.high - 1);
      expect(Math.hypot(end.x - end.to.x, end.z - end.to.z), 'lies where it was to come down').toBeLessThan(0.01); expect(end.y).toBeLessThan(0.1); expect(haunts.roll(end.x, end.z), `${place.id} ${i}`).not.toBeNull(); expect(toStill(end.x, end.z)).toBeGreaterThan(85);
      let was = at(0)!; for (let age = 0.05; age < SHEET.falls + 1; age += 0.05) { const p = at(age)!; expect(Math.hypot(p.x - was.x, p.y - was.y, p.z - was.z), `jumps at ${age}`).toBeLessThan(1); was = p; }
    }
    expect(sheetAt(show, SHEETS, LASTS - 0.01)).toBeNull(); expect(sheetAt(show, SHEETS - 1, LASTS)!.y).toBeLessThan(0.6);
    // at 5 metres a second always to the next one that lies there
    const has = new Set<number>(), me = { x: place.way[0], z: place.way[1] }, tally = new Tally(3); for (let t = 0; t < LASTS && tally.hunt.won === null; t += 0.05) {
      let best = -1, least = Infinity, to = me; for (let i = 0; i < SHEETS; i++) { const s = has.has(i) ? null : sheetAt(show, i, t); if (!s || s.y > 2.5) continue; const d = Math.hypot(s.x - me.x, s.z - me.z); if (d < least) { least = d; best = i; to = s; } }
      if (best >= 0 && least < CATCH.foot) { if (tally.hit(t)) has.add(best); } else if (best >= 0) { me.x += ((to.x - me.x) / least) * 0.25; me.z += ((to.z - me.z) / least) * 0.25; }
    }
    expect(tally.hunt.won, `${tally.hunt.sum} of ${tally.hunt.goal}`).not.toBeNull(); expect(tally.hunt.won!).toBeLessThan(110);
  });
  it('takes turns with the rain of files', () => { const n = Math.floor(T / EVERY); expect([0, 1, 2, 3].map((i) => kindOf(n + i)).filter((k) => k === 'pig')).toHaveLength(2); expect(kindOf(n)).not.toBe(kindOf(n + 1)); expect(new Set(Array.from({ length: PLACES.length }, (_, i) => placeOf(2 * i + 1))).size).toBe(PLACES.length); });
  it('lets whoever is alone fill it, but not twice at once and not when it is over', () => {
    const t = new Tally(7); expect(t.hit(-1)).toBe(false); expect(t.hit(1)).toBe(true); expect(t.hit(1 + GAP / 2)).toBe(false); expect(t.hit(LASTS + 1)).toBe(false);
    let at = 1; while (t.hunt.won === null) { at += GAP + 1e-6; expect(t.hit(at)).toBe(true); } expect(t.hunt).toEqual({ n: 7, sum: goalOf(1), goal: goalOf(1), won: at }); expect(t.hit(at + 9)).toBe(false); expect(REACH.wheels).toBeGreaterThan(REACH.foot);
  });
  it('believes only what can be true', () => {
    const ok = { t: 'fest', n: 5, sum: 3, goal: 10, by: 2 }, say = (m: object) => read(JSON.stringify(m)); expect(say(ok)).toEqual(ok); expect(say({ ...ok, won: 21.5, paid: 40, more: 1 })).toEqual({ ...ok, won: 21.5, paid: 40 });
    expect(say({ ...ok, file: 0 })).toEqual({ ...ok, file: 0 }); expect(say({ ...ok, gone: [0, 7] })).toEqual({ ...ok, gone: [0, 7] }); for (const bad of [{ file: -1 }, { file: '3' }, { gone: 3 }, { gone: [1, 'x'] }, { gone: Array.from({ length: 1000 }, () => 1) }]) expect(say({ ...ok, ...bad })).toBeNull();
    for (const bad of [{ sum: '3' }, { goal: 0 }, { goal: -1 }, { n: null }, { by: 'x' }, { won: 1e6 }, { paid: 1e6 }, { sum: -1 }]) expect(say({ ...ok, ...bad }), JSON.stringify(bad)).toBeNull();
  });
});
