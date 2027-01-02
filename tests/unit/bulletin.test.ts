import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EN as en } from '@/i18n';
import { LT as lt } from '@/i18n.lt';
import { RU as ru } from '@/i18n.ru';
// @ts-expect-error -- the server has no types
import { DEEDS } from '../../server/src/daily.js';
import { sanitizeDiary } from '@/store/diary';
import { along, CALM, lageFilm, PARTS, WAY, wayOf } from '@/world/cinema/lage';
import { keyAt } from '@/world/cinema/night';
import { bulletinOf, COUNTED, dayOf, EMPTY, noted, QUIET, STORIES, yesterday } from '@/world/guide/bulletin';
import { airFor, ANCHOR, blocks, DECK, DESK, HOME, isNear, toWorld, WALL, WATCH } from '@/world/guide/studio';
import { readCity } from '@/world/online/cityNet';
import { MODELS } from '@/world/view/city/CarsTraffic';

describe('the news of the day', () => {
  it('counts the same things as the server, in the same order', () => { expect(COUNTED).toEqual(DEEDS); });
  it('has a story for the greatest thing that has happened, and one for a day on which nothing did', () => {
    expect(bulletinOf({}, 5).top).toBe(QUIET); expect(bulletinOf({ wave: 900, hole: 1 }, 5).top.prop).toBe('gold'); expect(bulletinOf({ pig: 1, hole: 40, repair: 900 }, 5).top.prop).toBe('pig');
    for (const s of STORIES) for (const d of s.of) expect(bulletinOf({ [d]: 1 }, 1).top).toBe(s);
    for (const day of [0, 1, 2, 3, 4, 20820]) for (const n of [{}, { eat: 1 }, { eat: 3, wave: 9, fly: 2 }]) { const b = bulletinOf(n, day); expect(b.numbers).toHaveLength(3); expect(new Set(b.numbers.map((e) => e.label)).size).toBe(3); expect(b.end).toMatch(/Gute Nacht\.$/); }
    expect(bulletinOf({ eat: 3, wave: 9, fly: 2 }, 0).numbers.slice(0, 2).map((e) => e.n)).toEqual([9, 3]);
  });
  it('has headlines of two lines that are short enough for the wall, in every language', () => {
    for (const { head } of [...STORIES, QUIET]) for (const words of [head, en[head], lt[head], ru[head]]) { const two = words.split('|'); expect(two, words).toHaveLength(2); for (const line of two) expect(line.length, line).toBeLessThan(20); }
  });
  it('begins a new day at midnight in Berlin, in summer and in winter', () => { const at = (s: string) => dayOf(Date.parse(s) / 1000); expect(at('2027-01-02T22:59:59Z') + 1).toBe(at('2027-01-02T23:00:00Z')); expect(at('2027-07-02T21:59:59Z') + 1).toBe(at('2027-07-02T22:00:00Z')); });
  it('tells what everybody has done on the day before, or else what this player has done', () => {
    let d = { ...EMPTY }; d = { ...d, ...noted(d, 100, 'pig') }; d = { ...d, ...noted(d, 100, 'pig') }; d = { ...d, ...noted(d, 101, 'wave') };
    expect(yesterday(d, 101, null)).toEqual({ pig: 2 }); expect(yesterday(d, 102, null)).toEqual({ wave: 1 }); expect(yesterday(d, 103, null)).toEqual({});
    expect(yesterday(d, 101, { day: 100, n: { bear: 7 } })).toEqual({ bear: 7 }); expect(yesterday(d, 101, { day: 99, n: { bear: 7 } })).toEqual({ pig: 2 }); expect(yesterday(d, 101, { day: 100, n: {} })).toEqual({ pig: 2 });
  });
  it('keeps only what makes sense of a diary, and of what the server says', () => {
    expect(sanitizeDiary(null)).toEqual(EMPTY); expect(sanitizeDiary({ day: 'x', today: { pig: 3, tank: 4, wave: -2, eat: 'many' }, before: 7, seen: 12.7 })).toEqual({ ...EMPTY, today: { pig: 3 }, seen: 12 });
    const says = (m: object) => readCity(JSON.stringify(m)); expect(says({ t: 'daily', day: 100, n: { pig: 3, tank: 9, wave: -1, eat: 1.5 } })).toEqual({ t: 'daily', day: 100, n: { pig: 3 } }); for (const bad of [{ t: 'daily' }, { t: 'daily', day: 100 }, { t: 'daily', day: -1, n: {} }, { t: 'daily', day: 100, n: [] }]) expect(says(bad)).toBeNull();
  });
});

describe('the store of the diary', () => {
  const kept = new Map<string, string>(); beforeEach(() => { kept.clear(); vi.resetModules(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }); }); afterEach(() => vi.unstubAllGlobals());
  it('writes down what was done and when the news were seen, but never what the server says', async () => {
    const { newsOf, useDiary } = await import('@/store/diary'), s = () => useDiary.getState(); s().see(100); s().note('pig', 100); s().note('pig', 100); s().hear({ day: 100, n: { bear: 3 } });
    expect(newsOf(101).top.prop).toBe('bear'); s().hear(null); expect(newsOf(101).top.prop).toBe('pig'); expect(newsOf(101)).toBe(newsOf(101)); s().see(101);
    expect(JSON.parse(kept.get('political-kombat/diary/1')!)).toEqual({ day: 101, today: {}, before: { day: 100, n: { pig: 2 } }, seen: 101 });
  });
});

describe('where the studio hangs', () => {
  const eye = { x: 10, y: 2, z: 20, heading: 0.7 };
  it('takes the lowest place in front of the player that is free, and opens towards them', () => {
    const p = airFor(eye, () => true)!; expect(p.y - eye.y).toBe(10.4); expect(Math.atan2(p.x - eye.x, p.z - eye.z)).toBeCloseTo(0.7); const front = toWorld(p, 0, 5); expect(Math.hypot(front.x - eye.x, front.z - eye.z)).toBeCloseTo(Math.hypot(p.x - eye.x, p.z - eye.z) - 5);
    // a house on that side: it goes to another; a street with a roof of leaves: it does not come at all
    const beside = airFor(eye, (x, _y, z) => Math.sin(Math.atan2(x - eye.x, z - eye.z) - 0.7) > 0.3)!; expect(Math.atan2(beside.x - eye.x, beside.z - eye.z) - 0.7).toBeCloseTo(0.5); expect(airFor(eye, (_x, y) => y > 30)).toBeNull(); expect(airFor(eye, () => false)).toBeNull();
  });
  it('is out of reach for whatever drives below it, and the place to watch it from is not in it', () => {
    const roof = Math.max(...MODELS.map((m) => m.low + m.more + m.high)), lowest = airFor({ ...eye, y: 0 }, () => true)!.y; expect(Math.min(HOME.y, lowest) + DECK.keel).toBeGreaterThan(roof + 0.5); expect(isNear(WATCH.x, WATCH.z)).toBe(true); expect(isNear(HOME.x, HOME.z)).toBe(false); const away = Math.hypot(WATCH.x - HOME.x, WATCH.z - HOME.z); expect(away).toBeGreaterThan(20); expect(away).toBeLessThan(45);
    // who stands there looks into its open front
    const a = Math.atan2(WATCH.x - HOME.x, WATCH.z - HOME.z) - HOME.turn; expect(Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))).toBeLessThan(DECK.open);
    for (const s of blocks({ ...HOME, y: 10 })) { expect(s.top).toBeGreaterThan(s.base); expect(s.ring.every(Number.isFinite)).toBe(true); }
  });
});

describe('the film of the news', () => {
  const pose = { x: 0, y: 10, z: 0, turn: 0 }, way = wayOf(pose, { x: 0, y: 1, z: 27 }, 3), ride = Array.from({ length: 401 }, (_, i) => keyAt((i / 400) * PARTS.length, way)), b = bulletinOf({ pig: 1, wave: 31 }, 3);
  it('has two places for each paragraph and begins behind the player', () => { expect(way).toHaveLength(PARTS.length * 2 + 1); expect(WAY).toHaveLength(PARTS.length * 2); expect(CALM).toHaveLength(PARTS.length); expect(way[0][2]).toBeGreaterThan(27); const film = lageFilm(b, 9, 27); expect(film.text).toHaveLength(PARTS.length); expect(film.plan.beats).toHaveLength(PARTS.length); expect(film.text[1]).toBe(b.top.says); });
  it('flies in and out through the open front, never through glass, desk or anchor', () => {
    for (const [x, y, z, , , tz] of ride) {
      expect(tz).toBeLessThan(z); if (z < DECK.b * 1.1 + 0.5) { expect(y).toBeGreaterThan(pose.y + 1.5); expect(y).toBeLessThan(pose.y + 2.6); } if (z < DECK.b && z > 3) expect(Math.abs(Math.atan2(x / DECK.a, z / DECK.b))).toBeLessThan(DECK.open);
      expect(Math.hypot(x - ANCHOR.x, z - ANCHOR.z)).toBeGreaterThan(2); expect(Math.hypot(x, z - DESK.z)).toBeGreaterThan(DESK.r + 0.4); expect(Math.hypot(x, z - WALL.z)).toBeLessThan(WALL.r + 25);
    }
  });
  it('goes on in every paragraph, and ends where it has to', () => { PARTS.forEach((long, part) => { let last = -1; for (let s = 0; s <= long; s += 0.1) { const p = along(part, s); expect(p).toBeGreaterThanOrEqual(last); last = p; } expect(along(part, 0)).toBeCloseTo(part); expect(along(part, long + 1)).toBeCloseTo(part + 1); }); });
});
