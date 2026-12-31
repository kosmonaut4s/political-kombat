import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- the server has no types
import * as server from '../../server/src/revival.js';
import { translate } from '@/i18n';
import { AWAKENING, AWAKENING_SPOT, awakening } from '@/world/cinema/awakening';
import { ARENAS } from '@/world/city/arenas';
import { readCity } from '@/world/city/City';
import { SURF } from '@/world/city/format';
import { ALIVE, CAT_NAMES, CATS, DISTRICTS, lightKey, litReach, meanOf, ownLife, parseLife, PREVIEW, SENT, SITE, SITES, STAGES, stageOf, within } from '@/world/city/life';
import { BOARDS, placesIn } from '@/world/city/places';
import { STALLS } from '@/world/city/stalls';
import { CHUNK, type Chunk, chunkOf, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { calm } from '@/world/fight/passerby';
import { LifeField } from '@/world/view/city/LifeField';
import { openSpots } from '@/world/view/Repairs';

const [D] = DISTRICTS, told = (points: number[], more = {}) => ({ id: D.id, points, stage: 0, ...more });

describe('how far a district is', () => {
  it('is counted alike here and on the server', () => {
    expect(SENT).toEqual(server.CATS); expect([...CATS].sort()).toEqual([...SENT].sort()); expect(STAGES.map((s) => s.least * server.FULL)).toEqual(server.STAGES);
    expect(Object.keys(server.DISTRICTS)).toEqual(DISTRICTS.map((d) => d.id));
    for (const d of DISTRICTS) { const k = server.DISTRICTS[d.id]; expect([k.x, k.z, k.r]).toEqual([d.x, d.z, d.r]); expect(k.spots).toEqual(Object.fromEntries(d.spots.map((s) => [s.id, [s.cat, s.x, s.z]]))); }
    for (let n = 0; n <= 100; n++) { const points = SENT.map((_, i) => (n * (i + 3)) % 101); expect(parseLife([told(points)])[0].stage).toBe(server.Revival.stage(points)); }
    PREVIEW.forEach((l, i) => expect(stageOf(l)).toBe(i)); expect(meanOf(ALIVE)).toBe(1);
  });
  it('believes nothing that is not whole', () => {
    for (const bad of [null, {}, 'x', [null], [told([1])], [told([0, 0, 0, 0, 0, 0, 101])], [told([0, 0, 0, 0, 0, 0, NaN])], [{ ...told(SENT.map(() => 0)), id: '__proto__' }]]) expect(parseLife(bad)).toEqual([]);
    const [d] = parseLife([told(SENT.map(() => 40), { mine: 8, today: 4, day: 24, done: ['kasten', 7], board: [{ nick: 'Anna', you: true, n: 8 }, { nick: 3 }] })]);
    expect(d).toMatchObject({ mine: 8, today: 4, done: ['kasten'], board: [{ nick: 'Anna', you: true, n: 8 }] }); expect(d.own).toBeUndefined();
  });
  it('is each player’s own: what they have repaired, all of it is the whole district, and only then comes what is left for everybody', () => {
    const key = (n: number) => D.spots.slice(0, n).map((s) => lightKey(D.id, s.id)), stages = Array.from({ length: 15 }, (_, n) => ownLife(key(n))[0].stage), [half] = ownLife([lightKey(D.id, 'kasten')]), [whole] = ownLife(key(14));
    expect(ownLife(null)[0]).toMatchObject({ stage: 0, lit: {}, levels: PREVIEW[0] }); expect(half.levels).toMatchObject({ strom: 0.5, haus: 0 }); expect(half.lit).toEqual({ kasten: 1 }); expect(whole.levels).toEqual(ALIVE);
    expect(stages).toEqual([0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3]);
    const city = parseLife([told(SENT.map((c) => (c === 'strom' ? 100 : 0)), { done: ['beet'], own: D.spots.map((s) => s.id).filter((s) => s !== 'kasten') })]), open = (own: typeof whole) => openSpots([own], city).map((o) => o.spot.id);
    // the fuse box is whole for all, but the server has not seen this player there
    expect(open(half)).toHaveLength(13); expect(openSpots([whole])).toEqual([]); expect(open(whole)).toHaveLength(12); expect(open(whole)).toContain('kasten'); expect(open(whole)).not.toContain('laterne'); expect(open(whole)).not.toContain('beet');
  });
  it('believes only whole numbers of places that there are', () => expect(parseLife([told(SENT.map(() => 0), { lit: { kasten: 2, nix: 3, laden: -1, beet: 'x', toString: 1 } })])[0].lit).toEqual({ kasten: 2 }));
  it('lights up around what was repaired, slowly, from there outwards, and stays so', () => {
    const f = new LifeField(), [dark] = PREVIEW, [a, , , b] = D.spots, run = (s: number) => { for (let i = 0; i < s * 20; i++) f.update(0.05); }, at = (d: number) => f.at(a.x + d, a.z, 'strom');
    expect(f.set(D.id, dark, true)).toEqual([]); expect(at(0)).toBe(0);
    expect(f.set(D.id, dark, false, { [a.id]: 1 })).toEqual([a.id]); expect(f.moving(D.id)).toBe(true); expect(at(0)).toBeLessThan(0.01);
    run(4); expect(at(0)).toBeGreaterThan(0.2); expect(at(0)).toBeLessThan(0.8); expect(at(20)).toBe(0);
    run(30); expect(f.moving(D.id)).toBe(false); expect(at(0)).toBe(1); expect(at(30)).toBeGreaterThan(0.9); expect(at(litReach(1) + 1)).toBe(0); expect(f.at(b.x, b.z, 'strom')).toBe(0);
    // once more: what is lit does not go out, and it gets further
    expect(f.set(D.id, dark, false, { [a.id]: 2 })).toEqual([a.id]); expect(at(30)).toBeGreaterThan(0.9); run(40); expect(at(litReach(1) + 1)).toBeGreaterThan(0);
    // whoever comes later finds it like that
    const g = new LifeField(); expect(g.set(D.id, dark, true, { [a.id]: 2 })).toEqual([]); expect(g.at(a.x, a.z, 'leute')).toBe(1); expect(g.set(D.id, dark, true, {})).toEqual([]); expect(g.at(a.x, a.z, 'leute')).toBe(0);
  });
  it('has a text for everything, in English too', () => {
    for (const s of [D.name === 'Alexanderplatz' ? D.why : D.name, ...Object.values(CAT_NAMES), ...STAGES.flatMap((s) => [s.name, s.text]), ...D.spots.flatMap((s) => [s.title, s.act, s.done]), ...AWAKENING.text]) expect(translate(s, 'en'), s).not.toBe(s);
    for (const n of [1, 2, 3]) expect(AWAKENING.text).toContain(awakening(n).text[0]);
  });
});

describe('what stands on the square', () => {
  const DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }, ground = new Ground(), city = new Map<string, Chunk>();
  for (let cx = chunkOf(D.x - D.r); cx <= chunkOf(D.x + D.r); cx++) for (let cz = chunkOf(D.z - D.r); cz <= chunkOf(D.z + D.r); cz++) { const k = keyOf(cx, cz); if (chunks[k]) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + chunks[k]))).buffer, placesIn); city.set(k, c); ground.add(c); } }
  const road = (x: number, z: number) => { const c = city.get(keyOf(chunkOf(x), chunkOf(z)))!; return c.city!.a.surf[Math.round((z - c.cz * CHUNK) * 2) * SURF + Math.round((x - c.cx * CHUNK) * 2)]; };
  /** the way from a place to somebody who comes from any of eight sides */
  const free = (x: number, z: number, r: number) => [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => { const a = (i * Math.PI) / 4; return ground.sweep(x, ground.height(x, z)! + 1, z, Math.sin(a), 0, Math.cos(a), r, 0.3) >= r; }).length;
  it.each(D.spots.map((s) => [s.id, s] as const))('%s can be reached, belongs to the district and is nobody’s calm place', (_, s) => {
    expect(ground.height(s.x, s.z)).not.toBeNull(); expect(within(D, s.x, s.z)).toBeGreaterThan(0.9); expect(calm(s.x, s.z)).toBe(false); expect(free(s.x, s.z, 4), 'sides it can be reached from').toBeGreaterThanOrEqual(3);
  });
  it('stands in nobody’s way: not in the road, an arena, a stall or each other', () => {
    for (const s of SITES) {
      const [w, d] = SITE[s.kind], r = Math.hypot(w, d); expect(road(s.x, s.z), `${s.kind} ${s.x}`).toBeLessThan(128); expect(ground.height(s.x, s.z)!).toBeCloseTo(2.7, 0);
      for (const a of ARENAS) expect(Math.hypot(a.x - s.x, a.z - s.z)).toBeGreaterThan(13 + r); for (const o of [...STALLS, ...BOARDS]) expect(Math.hypot(o.x - s.x, o.z - s.z)).toBeGreaterThan(2.5 + r);
      for (const o of SITES) if (o !== s && o.kind !== 'valve' && s.kind !== 'valve') expect(Math.hypot(o.x - s.x, o.z - s.z), `${s.kind} ${o.kind}`).toBeGreaterThan(Math.max(...SITE[o.kind].slice(0, 2)) + Math.max(w, d));
    }
  });
  it('is filmed from the height it has', () => expect(ground.height(AWAKENING_SPOT.x + 4, AWAKENING_SPOT.z + 4)).toBeCloseTo(AWAKENING_SPOT.y, 1));
});
