import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- the server has no types
import { FEST, FIGHTS, festOn, SQUARES } from '../../server/src/catalog.js';
import { CREDITS } from '@/store/wallet';
import { EMOTES } from '@/world/actor/wear';
import { readCity } from '@/world/city/City';
import { placesIn, toStill } from '@/world/city/places';
import { calm } from '@/world/fight/passerby';
import { bearGuests, callAt, callsOf, join, NEAR, PLAYER, stageOf, STEP } from '@/world/guide/bear';
import { AFTER, BEGINS, BESIDE, CATCH, EVERY, festAt, GAP, goalOf, kindOf, KINDS, LASTS, PLACES, placeOf, REACH, runAt, SHEET, sheetAt, SHEETS, SOON, Tally } from '@/world/guide/fests';
import { HOLDS } from '@/world/guide/vote';
import { readCity as read } from '@/world/online/cityNet';
import { Haunts } from '@/world/view/city/Life';
import { HOUR } from '@/world/WorldSession';

const DIR = 'public/assets/world/', haunts = new Haunts(), T = 1_798_000_000;
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });

describe('the golden piggy bank', () => {
  it('is known to the server with the same times, squares and rewards', () => {
    expect({ ...FEST, goal: null, files: null, votes: null }).toEqual({ every: EVERY, begins: BEGINS, lasts: LASTS, after: AFTER, gap: FEST.gap, beside: BESIDE, sheet: { every: SHEET.every, stays: SHEET.falls + SHEET.lies }, goal: null, files: null, votes: null, holds: HOLDS }); for (let n = 0; n < 60; n++) expect(FEST.votes(n), String(n)).toBe(kindOf(n) === 'vote'); for (let n = 0; n < 60; n++) expect(FEST.files(n), String(n)).toBe(kindOf(n) === 'files'); expect(SQUARES).toEqual(PLACES.map((p) => [p.x, p.z, p.r]));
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
  it('takes turns with the rain of files, the bear and the vote, and each of them comes to every square', () => {
    const n = Math.floor(T / EVERY), all = Array.from({ length: 45 }, (_, i) => [kindOf(n + i), placeOf(n + i).id] as const); all.forEach(([k], i) => { if (i) expect(k).not.toBe(all[i - 1][0]); });
    expect(new Set(all.map((e) => e.join(' '))).size).toBe(45); expect(KINDS.map((k) => all.filter(([is]) => is === k).length)).toEqual([9, 9, 9, 9, 9]);
  });
  it.each(PLACES.map((p) => [p.id, p] as const))('%s: the bear has level ground and an open sky, and people can stand around it', (_, place) => {
    const { x, z, yaw } = stageOf(place), y = haunts.height(x, z)!, at = (u: number, v: number) => [x + u * Math.cos(yaw) + v * Math.sin(yaw), z - u * Math.sin(yaw) + v * Math.cos(yaw)] as const;
    for (let u = -3.2; u <= 3.2; u += 0.8) for (const v of [-1.2, 0, 1.2]) { const q = at(u, v); expect(haunts.roll(...q), `${place.id} ${u} ${v}`).not.toBeNull(); expect(Math.abs(haunts.height(...q)! - y)).toBeLessThan(0.15); }
    for (const u of [-2.4, 0, 2.4]) expect(haunts.dock(...at(u, 0))).toBe(true); expect(toStill(x, z)).toBeGreaterThan(90); expect(calm(x, z)).toBe(false);
    // wherever one takes part the server believes it
    expect(Math.hypot(x - place.x, z - place.z) + NEAR).toBeLessThan(place.r + BESIDE);
    const free = (a: number, b: number) => (haunts.roll(a, b) === null ? null : haunts.height(a, b)), all = bearGuests(place, 30, 12, free); expect(all.length).toBeGreaterThan(20);
    all.forEach((g, i) => { const dx = g.px - x, dz = g.pz - z, u = dx * Math.cos(yaw) - dz * Math.sin(yaw), v = dx * Math.sin(yaw) + dz * Math.cos(yaw); expect(Math.abs(u) > PLAYER.wide + 0.4 || Math.abs(v) > PLAYER.deep + 0.4, `${place.id} ${i} stands in it`).toBe(true); for (const o of all.slice(i + 1)) expect(Math.hypot(o.px - g.px, o.pz - g.pz)).toBeGreaterThan(0.55); });
  });
  it('the bear never shows the same twice running, shows everything, and whoever is alone can keep up', () => {
    for (let n = 4_000_000; n < 4_000_060; n++) { const all = callsOf(n, Math.ceil(LASTS / STEP)); all.forEach((c, i) => { if (i) expect(c).not.toBe(all[i - 1]); }); expect(new Set(all).size, String(n)).toBe(EMOTES.length); expect(callAt({ n }, 3 * STEP + 1)).toMatchObject({ round: 3, into: 1, which: all[3], was: all[2], move: EMOTES[all[3]] }); }
    expect(callAt({ n: 5 }, -3)).toMatchObject({ round: 0, into: 0 }); expect(goalOf(1) * STEP).toBeLessThan(LASTS * 0.6); expect(STEP).toBeGreaterThan(GAP);
  });
  it('those around the bear do as it does, a little later, wait before, and cheer when it glows', () => {
    const [place] = PLACES, all = bearGuests(place, 24, 12, () => 1), n = 4_000_001, clips = (t: number, won: number | null = null) => { join(all, { n }, t, won, LASTS, 1e6, 0, 0); return all.map((g) => g.clip); }, i = callsOf(n, 20).findIndex((c, k) => k > 0 && EMOTES[c].clip === 'salsa');
    expect(clips(-20).every((c) => ['talk', 'look', 'photo'].includes(c))).toBe(true); expect(clips(i * STEP + 4).filter((c) => c === 'dance').length).toBeGreaterThan(15); expect(clips(60, 50).every((c) => c === 'cheer' || c === 'clap')).toBe(true); expect(clips(LASTS + 5)).not.toContain('dance');
    for (const g of all) { expect(g.at).toBeGreaterThanOrEqual(0); expect(g.mix).toBeLessThanOrEqual(1); }
    // whoever walks through them pushes them aside
    const [g] = all; join(all, { n }, 9, null, LASTS, g.px + 0.1, 1, g.pz); expect(Math.hypot(g.x - g.px - 0.1, g.z - g.pz)).toBeGreaterThan(0.6);
  });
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
