import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error -- the server has no types
import { FIGHTS, ONCE } from '../../server/src/catalog.js';
import { sanitizeGuide } from '@/store/guide';
import { CREDITS } from '@/store/wallet';
import { readCity } from '@/world/city/City';
import { ALIVE, DISTRICTS } from '@/world/city/life';
import { placesIn, toStill } from '@/world/city/places';
import { beside, CABINET, CATCH, CHAPTERS, Chase, CLUES, Counters, deskAt, END, goalOfTale, LAST, OFFICE, SHOCK, SIDE, STAMPS, START, SWITCH, TRACK, Trail } from '@/world/guide/tale';
import { Haunts } from '@/world/view/city/Life';
import { life, uVeil, VEIL } from '@/world/view/city/LifeField';

const DIR = 'public/assets/world/', haunts = new Haunts();
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });

describe('the story of the light', () => {
  it('has an aim and a place for every chapter, and the server pays its end once, as much as the game says', () => {
    expect(LAST).toBe(5); for (let n = 0; n < LAST; n++) { expect(CHAPTERS[n].goal).not.toBe(''); expect(goalOfTale(n, new Trail()), String(n)).not.toBeNull(); }
    expect(goalOfTale(LAST, null)).toBeNull(); expect(END.length).toBeGreaterThan(0); expect(FIGHTS.tale).toMatchObject({ win: CREDITS.tale, loss: 0 }); expect(ONCE.tale).toEqual(['licht', 'lobby']);
  });
  it('keeps how far somebody is; old saves begin at the beginning, and strange ones do no harm', () => {
    expect(sanitizeGuide(null).tale).toBe(0); expect(sanitizeGuide({ found: ['tor'], jobs: 3 })).toMatchObject({ tale: 0, found: ['tor'], jobs: 3 });
    expect([3, LAST, 99, -2, 'x', NaN].map((tale) => sanitizeGuide({ tale }).tale)).toEqual([3, LAST, LAST, 0, 0, 0]);
  });
});

describe('the lantern', () => {
  it('walks at the left, at the right of a wall, and in a narrow place where the player has walked', () => {
    const me = { x: 10, y: 0, z: 20, heading: 0 }, wall = (left: boolean, right: boolean) => (_x: number, _y: number, _z: number, dx: number, _dy: number, _dz: number, most: number) => ((dx > 0 ? left : right) ? 0.4 : most);
    expect(beside(me, wall(false, false))).toEqual({ x: 10 + SIDE, z: 20 }); expect(beside(me, wall(true, false))).toEqual({ x: 10 - SIDE, z: 20 }); expect(beside(me, wall(true, true))).toEqual({ x: 10, z: 20 });
  });
});

describe('the footprints', () => {
  it('lead over free ground from the lantern to the cabinet, far from every place of silence', () => {
    expect(TRACK.at(0)).toMatchObject({ x: START.x, z: START.z }); const end = TRACK.at(TRACK.long); expect(Math.hypot(end.x - CABINET.x, end.z - CABINET.z)).toBeLessThan(4);
    for (let s = 0; s < TRACK.long; s += 1) { const { x, z, yaw } = TRACK.at(s); /* a post may stand on it, then there is room beside it */ expect([0, 0.9, -0.9, 1.6, -1.6].some((d) => haunts.roll(x + Math.cos(yaw) * d, z - Math.sin(yaw) * d) !== null), `${s}: ${x.toFixed(1)} ${z.toFixed(1)}`).toBe(true); expect(toStill(x, z)).toBeGreaterThan(40); }
  });
  it('are found one after the other, go on where somebody comes back to them, and cannot be skipped', () => {
    const t = new Trail(); for (let s = 0; s < 120; s += 2) { const { x, z } = TRACK.at(s); t.update(x, z); } expect(t.seen).toBeGreaterThan(115); expect(t.seen).toBeLessThan(130); const was = t.seen;
    t.update(START.x + 300, START.z); expect(t.seen).toBe(was); const { x, z } = TRACK.at(TRACK.long); t.update(x, z); expect(t.seen).toBe(was); expect(t.done).toBe(false);
    for (let s = was; s <= TRACK.long; s += 2) { const p = TRACK.at(s); t.update(p.x, p.z); } expect(t.done).toBe(true); for (const c of CLUES) expect(c.far).toBeLessThan(TRACK.long - 20);
  });
});

describe('the chase', () => {
  const SPEED = 5;
  /** Somebody who runs straight at her when that is safe and out of the circle when it is not. */
  const play = (seconds: number, clever: boolean) => {
    const c = new Chase(0, 0), me = { x: c.at.x + 12, z: c.at.z }; let struck = 0, bangs = 0, t = 0;
    for (; t < seconds && c.mood !== 'caught'; t += 1 / 60) {
      const { x, z } = c.at, dx = x - me.x, dz = z - me.z, d = Math.hypot(dx, dz) || 1, to = !clever || c.mood === 'worn' ? 1 : d < SHOCK + 1.5 ? -1 : d > SHOCK + 3 ? 1 : 0;
      me.x += (dx / d) * to * SPEED / 60; me.z += (dz / d) * to * SPEED / 60; c.update(1 / 60, me); if (c.struck) struck++; if (c.bang) bangs++;
    }
    return { c, struck, bangs, t };
  };
  it('is won with three catches by whoever waits for the bang, in a minute or so and without being struck', () => {
    const { c, struck, bangs, t } = play(180, true); expect(c.mood).toBe('caught'); expect(c.hits).toBe(3); expect(struck).toBe(0); expect(bangs).toBeGreaterThanOrEqual(3); expect(t).toBeGreaterThan(12); expect(t).toBeLessThan(120);
  });
  it('throws back whoever runs into her while she charges, but nobody loses', () => { const { struck, c } = play(60, false); expect(struck).toBeGreaterThan(0); expect(c.hits).toBeGreaterThanOrEqual(0); });
  it('goes on by itself while nobody is there', () => { const c = new Chase(0, 0); for (let i = 0; i < 3000; i++) c.update(1 / 60, null); expect(c.hits).toBe(0); expect(c.mood).not.toBe('caught'); expect(CATCH).toBeLessThan(SHOCK); });
});

describe('the office', () => {
  it('stands on free ground', () => { for (let i = 0; i < OFFICE.desks; i++) { const { x, z } = deskAt(i), front = deskAt(i, OFFICE.r - 1.2); expect(haunts.roll(x, z), `desk ${i}`).not.toBeNull(); expect(haunts.roll(front.x, front.z), `before desk ${i}`).not.toBeNull(); } });
  it('gives five stamps to whoever runs to the counter that is open, which is never the one before', () => {
    const c = new Counters(), me = { x: OFFICE.x, z: OFFICE.z }; let was = -1, open = -1, t = 0; const seen: number[] = [];
    for (; t < 120 && c.stamps < STAMPS.length; t += 1 / 60) {
      if (c.open >= 0 && c.open !== open) { expect(c.open).not.toBe(was); seen.push(c.open); } if (c.open !== open) { if (open >= 0) was = open; open = c.open; }
      if (c.open >= 0) { const to = deskAt(c.open, OFFICE.r - 1.2), dx = to.x - me.x, dz = to.z - me.z, d = Math.hypot(dx, dz) || 1; me.x += (dx / d) * Math.min(d, 5 / 60); me.z += (dz / d) * Math.min(d, 5 / 60); }
      c.update(1 / 60, me);
    }
    expect(c.stamps).toBe(STAMPS.length); expect(t).toBeLessThan(75); expect(seen.length).toBeGreaterThanOrEqual(5);
  });
  it('closes for lunch when nobody comes, takes no stamp away, and opens another counter', () => {
    const c = new Counters(); let missed = 0; const seen = new Set<number>(); for (let i = 0; i < 60 * 40; i++) { c.update(1 / 60, null); if (c.missed) missed++; if (c.open >= 0) seen.add(c.open); }
    expect(missed).toBeGreaterThan(2); expect(seen.size).toBeGreaterThan(1); expect(c.stamps).toBe(0);
  });
});

describe('the dark of a film', () => {
  const { id } = DISTRICTS[0], half = { ...ALIVE, strom: 0.4, haus: 0.2 }, picture = () => (life.texture.image as { data: Uint8Array }).data.slice();
  afterEach(() => { life.veil(0, 0, 0, 0); life.set(id, ALIVE, true); });
  it('takes no light from anybody before a film does', () => { expect(uVeil.value.toArray()).toEqual([0, 0, 0, 0]); expect(life.dark(1400, 1040)).toBe(0); });
  it('takes the light from the picture only, further out more, and gives all of it back', () => {
    const before = picture(), v = life.version; life.veil(SWITCH.x, SWITCH.z, 200, 0.9); expect(picture()).not.toEqual(before); expect(life.version).toBe(v); expect(uVeil.value.w).toBe(0.9);
    expect(life.at(SWITCH.x + 900, SWITCH.z, 'strom')).toBe(1); expect(life.dark(SWITCH.x, SWITCH.z)).toBe(0); expect(life.dark(SWITCH.x + 200 + VEIL, SWITCH.z)).toBeCloseTo(0.9, 5);
    life.veil(0, 0, 0, 0); expect(picture()).toEqual(before); expect(uVeil.value.w).toBe(0); expect(life.dark(0, 0)).toBe(0);
  });
  it('keeps what others repair meanwhile', () => {
    life.set(id, half, true); const want = picture(); life.set(id, ALIVE, true); expect(picture()).not.toEqual(want);
    life.veil(0, 0, -VEIL, 0.95); life.set(id, half, true); life.veil(0, 0, 0, 0); expect(picture()).toEqual(want);
  });
});
