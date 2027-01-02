import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { ENERGY, effort, energyAt, minutesTo, sanitizeEnergy, useEnergy } from '@/store/energy';
import { sanitizeGuide } from '@/store/guide';
import { CREDITS, useWallet } from '@/store/wallet';
import { readCity } from '@/world/city/City';
import { BOARDS, CITY_START, placesIn } from '@/world/city/places';
import { RIVALS } from '@/world/fight/rivalList';
import { FILES, nextFile, nextPlace, nextRival, PRICE } from '@/world/guide/guide';
import { findWay } from '@/world/guide/way';
import { Haunts } from '@/world/view/city/Life';
import { type Led, Robots } from '@/world/view/city/LifeRobots';

const DIR = 'public/assets/world/', haunts = new Haunts(), roll = (x: number, z: number) => haunts.roll(x, z);
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });
/** Goes on in stretches, as a robot does. Gives back where it ends and whether every step of it can be rolled. */
const walk = (x: number, z: number, tx: number, tz: number) => {
  for (let n = 0; n < 30; n++) {
    const job = findWay(roll, x, z, tx, tz); let r = job.next(); while (!r.done) r = job.next();
    if (!r.value) return Infinity;
    for (let i = 2; i < r.value.length; i += 2) if (roll(r.value[i], r.value[i + 1]) === null) return NaN;
    x = r.value.at(-2)!; z = r.value.at(-1)!; if (Math.hypot(x - tx, z - tz) < 3) break;
  }
  return Math.hypot(x - tx, z - tz);
};

describe('energy', () => {
  it('grows with time, never over the brim, and what is stored is checked', () => {
    const c = { energy: 40, at: 1000 }, half = 1000 + (ENERGY.minutes * 60_000) / 2;
    expect(energyAt(c, 1000)).toBe(40); expect(energyAt(c, half)).toBeCloseTo(90); expect(energyAt(c, half * 9)).toBe(ENERGY.most); expect(energyAt(c, 0)).toBe(40);
    expect(minutesTo(c, 100, 1000)).toBe(30); expect(minutesTo(c, 10, 1000)).toBe(0);
    expect(sanitizeEnergy(null, 5)).toEqual({ energy: 100, at: 5 }); expect(sanitizeEnergy({ energy: -4, at: 99 }, 5)).toEqual({ energy: 0, at: 5 }); expect(sanitizeEnergy({ energy: 'x', at: NaN }, 5)).toEqual({ energy: 100, at: 5 });
  });
  it('a boss and a mask take more, and nobody gets below nothing', () => {
    expect([effort('scholz'), effort('trump'), effort('scholz', true)]).toEqual([ENERGY.fight, ENERGY.boss, ENERGY.boss]);
    const e = useEnergy.getState(); e.fill(); e.use(95); expect(e.has(ENERGY.fight)).toBe(false); expect(e.has(5)).toBe(true); e.use(50); expect(Math.floor(energyAt(useEnergy.getState(), Date.now()))).toBe(0); e.fill(); expect(e.has(ENERGY.most)).toBe(true);
  });
});

describe('the help of the robots', () => {
  it('is only paid by whoever can, and a found file brings more than the way to it costs', () => {
    useWallet.setState({ credits: 6 }); const w = useWallet.getState(); expect(w.spend(PRICE.tip)).toBe(true); expect(w.spend(PRICE.tip)).toBe(false); expect(useWallet.getState().credits).toBe(1); w.reset();
    expect(CREDITS.file).toBeGreaterThan(PRICE.file);
  });
  it('leads to somebody weak and near first, to files that are left, and through all places before one comes again', () => {
    expect(nextRival([], CITY_START.x, CITY_START.z)!.id).toBe('scholz'); expect(nextRival(RIVALS.map((r) => r.id), 0, 0)).toBeNull();
    expect(nextFile(FILES.slice(1).map((f) => f.id), 0, 0)).toBe(FILES[0]); expect(nextFile(FILES.map((f) => f.id), 0, 0)).toBeNull();
    const shown: string[] = []; for (let i = 0; i < BOARDS.filter((b) => !b.calm).length; i++) shown.push(nextPlace(shown, 0, 300)!.id); expect(shown.slice().sort()).toEqual(BOARDS.filter((b) => !b.calm).map((b) => b.id).sort()); expect(nextPlace(shown, 0, 300)).not.toBeNull();
    expect(sanitizeGuide({ found: ['tor', 'tor', 'x', 3], shown: 'gate', tips: -1 })).toEqual({ found: ['tor'], shown: [], walked: {}, tips: 0, jobs: 0, arenas: {}, seen: [], done: [], light: null, tale: 0, bags: [], hunts: 0, poll: 50, sunday: 0 });
    expect(sanitizeGuide({ light: { 'alexanderplatz:laterne': 2.7, 'alexanderplatz:kasten': 1, 'alexanderplatz:beet': -3, 'alexanderplatz:baum': 'x', 'mitte:kasten': 1 } }).light).toEqual({ 'alexanderplatz:kasten': 1, 'alexanderplatz:laterne': 2 }); expect(sanitizeGuide({ light: {} }).light).toEqual({});
  });
  it.each([...RIVALS, ...FILES])('$id: there is a way from the start', ({ x, z }) => { expect(walk(CITY_START.x, CITY_START.z + 5, x, z)).toBeLessThan(3.01); });
  it.each(BOARDS.filter((b) => !b.calm))('$id: there is a way to its board', (b) => { expect(walk(CITY_START.x, CITY_START.z + 5, b.x + Math.sin(b.turn) * 2, b.z + Math.cos(b.turn) * 2)).toBeLessThan(3.01); });
  it('a robot goes ahead, waits for whoever falls behind, arrives, and stays when the picture gets another level', () => {
    const r = new Robots(3), said: Led[] = []; for (let i = 0; i < 300 && !r.all[1].there; i++) r.update(0.05, haunts, 0, 296);
    const b = r.all[1], goal = RIVALS.find((e) => e.id === 'gysi')!; let px = b.x, pz = b.z; expect(b.there).toBe(true);
    r.guide(b, goal.x, goal.z, (e) => said.push(e)); r.resize(1); expect(r.all).toEqual([b]);
    // nobody follows: it does not go far
    for (let i = 0; i < 400; i++) r.update(0.05, haunts, px, pz); expect(said).toEqual(['go']); const away = Math.hypot(b.x - px, b.z - pz); expect(away).toBeGreaterThan(7); expect(away).toBeLessThan(16);
    for (let i = 0; i < 2400 && r.lead; i++) { const d = Math.hypot(b.x - px, b.z - pz); if (d > 3) { px += ((b.x - px) / d) * 0.25; pz += ((b.z - pz) / d) * 0.25; } r.update(0.05, haunts, px, pz); }
    expect(said).toEqual(['go', 'there']); expect(Math.hypot(b.x - goal.x, b.z - goal.z)).toBeLessThan(4);
  });
  it('says so when there is no way, and when somebody is gone', () => {
    const r = new Robots(1), said: Led[] = [], [b] = r.all; for (let i = 0; i < 300 && !b.there; i++) r.update(0.05, haunts, 0, 296);
    r.guide(b, -17, 562, (e) => said.push(e)); r.lead!.job = (function* () { yield; return null; })(); for (let i = 0; i < 9 && r.lead; i++) r.update(0.05, haunts, b.x + 2, b.z); expect(said).toEqual(['none']);
    r.guide(b, 53, 291, (e) => said.push(e)); r.update(0.05, haunts, b.x + 500, b.z); expect(said).toEqual(['none', 'lost']); expect(r.lead).toBeNull();
  });
});
