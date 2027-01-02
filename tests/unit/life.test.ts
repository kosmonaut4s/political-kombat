import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- the server has no types
import * as server from '../../server/src/revival.js';
// @ts-expect-error -- the server has no types
import { ONCE } from '../../server/src/catalog.js';
import { translate } from '@/i18n';
import { AWAKENING, AWAKENING_SPOT, awakening } from '@/world/cinema/awakening';
import { ARENAS } from '@/world/city/arenas';
import { readCity } from '@/world/city/City';
import { SURF } from '@/world/city/format';
import { ALIVE, CAT_NAMES, CATS, DISTRICTS, FORM, inDistrict, type Light, lightKey, lightPrize, litReach, meanOf, ownLife, parseLife, PREVIEW, SENT, SIGNAL_TOWER, SITE, roundOf, SITES, STAGES, stageOf, tally, TILES, middleOf, within } from '@/world/city/life';
import { BOARDS, placesIn, STILL, WAR_MEMORIAL, WAR_PLAN } from '@/world/city/places';
import { STALLS } from '@/world/city/stalls';
import { CHUNK, type Chunk, chunkOf, keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { calm } from '@/world/fight/passerby';
import { LifeField } from '@/world/view/city/LifeField';
import { signal } from '@/world/view/city/Shows';
import { LightRun, type Moment } from '@/world/view/LightRun';
import { openSpots } from '@/world/view/Repairs';
import type { WorldSession } from '@/world/WorldSession';

const [D] = DISTRICTS, told = (points: number[], more = {}) => ({ id: D.id, points, stage: 0, ...more });
/** The first `n` places, each of them brought back so many times. */
const times = (n: number, often: number): Light => Object.fromEntries(D.spots.slice(0, n).map((s) => [lightKey(D.id, s.id), often]));

describe('how far a district is', () => {
  it('is counted alike here and on the server', () => {
    expect(SENT).toEqual(server.CATS); expect([...CATS].sort()).toEqual([...SENT].sort()); expect(STAGES.map((s) => s.least * server.FULL)).toEqual(server.STAGES);
    expect(Object.keys(server.DISTRICTS)).toEqual(DISTRICTS.map((d) => d.id));
    for (const d of DISTRICTS) { const k = server.DISTRICTS[d.id]; expect([k.x, k.z, k.r]).toEqual([d.x, d.z, d.r]); expect(k.spots).toEqual(Object.fromEntries(d.spots.map((s) => [s.id, [s.cat, s.x, s.z]]))); }
    for (let n = 0; n <= 100; n++) { const points = SENT.map((_, i) => (n * (i + 3)) % 101); expect(parseLife([told(points)])[0].stage).toBe(server.Revival.stage(points)); }
    PREVIEW.forEach((l, i) => expect(stageOf(l)).toBe(i)); expect(meanOf(ALIVE)).toBe(1);
    // a deed is known by its place alone, a show is started by its name, and the reward has to be known
    for (const of of [DISTRICTS.flatMap((d) => d.spots), DISTRICTS.flatMap((d) => d.shows)]) expect(new Set(of.map((e) => e.id)).size).toBe(of.length); expect(ONCE.set).toEqual(expect.arrayContaining(DISTRICTS.map((d) => lightPrize(d.id))));
  });
  it('believes nothing that is not whole', () => {
    for (const bad of [null, {}, 'x', [null], [told([1])], [told([0, 0, 0, 0, 0, 0, 101])], [told([0, 0, 0, 0, 0, 0, NaN])], [{ ...told(SENT.map(() => 0)), id: '__proto__' }]]) expect(parseLife(bad)).toEqual([]);
    const [d] = parseLife([told(SENT.map(() => 40), { mine: 8, today: 4, day: 24, done: ['kasten', 7], board: [{ nick: 'Anna', you: true, n: 8 }, { nick: 3 }] })]);
    expect(d).toMatchObject({ mine: 8, today: 4, done: ['kasten'], board: [{ nick: 'Anna', you: true, n: 8 }] }); expect(d.own).toBeUndefined();
  });
  it('is each player’s own: what they have repaired, and all of it is the whole district', () => {
    const [half] = ownLife(times(1, 1)), stages = Array.from({ length: 15 }, (_, n) => ownLife(times(n, 1))[0].stage);
    expect(ownLife(null)[0]).toMatchObject({ stage: 0, lit: {}, levels: PREVIEW[0] }); expect(half.levels).toMatchObject({ strom: 0.5, haus: 0 }); expect(half.lit).toEqual({ kasten: 1 }); expect(ownLife(times(14, 1))[0].levels).toEqual(ALIVE);
    expect(stages).toEqual([0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2, 3, 3]);
  });
  it('never ends: after the last place the next round begins, and nothing goes out for it', () => {
    let light: Light = {}; const seen: string[] = [];
    for (let i = 0; i < 14 * 5; i++) {
      const [own] = ownLife(light), open = openSpots([own]), { round, n } = tally(D, own.lit); expect([round, n]).toEqual([1 + Math.floor(i / 14), i % 14]); expect(open).toHaveLength(14 - n); expect(open.every((o) => o.n === round - 1)).toBe(true);
      if (i >= 14) expect(own.levels).toEqual(ALIVE);
      const key = lightKey(D.id, open[0].spot.id); light = { ...light, [key]: (light[key] ?? 0) + 1 }; seen.push(open[0].spot.id);
    }
    expect(new Set(seen).size).toBe(14); expect(tally(D, ownLife(light)[0].lit)).toEqual({ round: 6, n: 0, of: 14, all: 70 }); expect(roundOf(D, { kasten: 9 })).toBe(0);
  });
  it('shows more with each round, and the new one waits until the finale is over', () => {
    const did: string[] = [], said: (Moment | null)[] = [], revival = new Proxy({}, { get: (_, k: string) => (...a: unknown[]) => did.push(`${k}${k === 'wake' ? a[2] : ''}`) }), s = { mover: { x: D.x, z: D.z }, camera: { yaw: 0, shake: 0 }, view: { revival, celebrate: () => did.push('sky') } } as unknown as WorldSession;
    const end = (rounds: number) => { did.length = said.length = 0; const run = new LightRun(s, (m) => said.push(m)), [a] = ownLife({ ...times(14, rounds), ...times(1, rounds - 1) }), [b] = ownLife(times(14, rounds)), m = run.lit(D, D.spots[0], a, b); for (let i = 0; i < 30 * 20; i++) run.update(0.05); return m; };
    const one = end(1); expect(one).toMatchObject({ all: true, n: 14, round: 1 }); expect(one.next).not.toBe(D.spots[0]); expect(said).toMatchObject([{ all: false, n: 0, round: 2, stage: null }]); const sky = did.filter((k) => k === 'sky').length; expect(did).toContain('wake1');
    expect(end(4)).toMatchObject({ all: true, round: 4 }); expect(did.filter((k) => k === 'sky').length).toBeGreaterThan(sky); expect(did[0]).toBe('wake4');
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
    for (const s of [...Object.values(CAT_NAMES), ...STAGES.flatMap((s) => [s.name, s.text]), ...DISTRICTS.flatMap((d) => [d.why, ...d.spots.flatMap((s) => [s.title, s.act, s.done]), ...d.shows.map((s) => s.title)]), ...AWAKENING.text]) expect(translate(s, 'en'), s).not.toBe(s);
    for (const n of [1, 2, 3]) expect(AWAKENING.text).toContain(awakening(n).text[0]);
  });
});

describe('what stands in the districts', () => {
  const DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }, ground = new Ground(), city = new Map<string, Chunk>();
  for (const D of DISTRICTS) for (let cx = chunkOf(D.x - D.r); cx <= chunkOf(D.x + D.r); cx++) for (let cz = chunkOf(D.z - D.r); cz <= chunkOf(D.z + D.r); cz++) { const k = keyOf(cx, cz); if (chunks[k]) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + chunks[k]))).buffer, placesIn); city.set(k, c); ground.add(c); } }
  const road = (x: number, z: number) => { const c = city.get(keyOf(chunkOf(x), chunkOf(z)))!; return c.city!.a.surf[Math.round((z - c.cz * CHUNK) * 2) * SURF + Math.round((x - c.cx * CHUNK) * 2)]; };
  /** the way from a place to somebody who comes from any of eight sides */
  const free = (x: number, z: number, r: number) => [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => { const a = (i * Math.PI) / 4; return ground.sweep(x, ground.height(x, z)! + 1, z, Math.sin(a), 0, Math.cos(a), r, 0.3) >= r; }).length;
  it.each(DISTRICTS.flatMap((D) => D.spots.map((s) => [s.id, s, D] as const)))('%s can be reached, belongs to the district and is nobody’s calm place', (_, s, D) => {
    expect(ground.height(s.x, s.z)).not.toBeNull(); expect(within(D, s.x, s.z)).toBeGreaterThan(0.9); expect(calm(s.x, s.z)).toBe(false); expect(free(s.x, s.z, 4), 'sides it can be reached from').toBeGreaterThanOrEqual(3);
  });
  it('stands in nobody’s way: not in the road, an arena, a stall or each other', () => {
    for (const s of SITES) {
      const [w, d] = SITE[s.kind], r = Math.hypot(w, d); expect(road(s.x, s.z), `${s.kind} ${s.x}`).toBeLessThan(128); expect(ground.height(s.x, s.z)!).toBeCloseTo(2.7, 0);
      for (const a of ARENAS) expect(Math.hypot(a.x - s.x, a.z - s.z)).toBeGreaterThan(13 + r); for (const o of [...STALLS, ...BOARDS]) expect(Math.hypot(o.x - s.x, o.z - s.z)).toBeGreaterThan(2.5 + r);
      for (const o of SITES) if (o !== s && o.kind !== 'valve' && s.kind !== 'valve') expect(Math.hypot(o.x - s.x, o.z - s.z), `${s.kind} ${o.kind}`).toBeGreaterThan(Math.max(...SITE[o.kind].slice(0, 2)) + Math.max(w, d));
    }
  });
  it('has a signal tower that nobody walks through, and it shows one colour after the other', () => {
    const { x, z } = SIGNAL_TOWER, y = ground.height(x - 6, z)! + 1; expect(ground.sweep(x - 6, y, z, 1, 0, 0, 12, 0.3)).toBeLessThan(6); expect(ground.sweep(x - 6, y, z + 5, 1, 0, 0, 12, 0.3)).toBe(12);
    expect([0, 4.9, 5, 6.9, 7, 12.9, 13, 18].map(signal)).toEqual([0, 0, 1, 1, 2, 2, 0, 1]);
  });
  it('has a monument to the unknown form that nobody walks through, with a field for each place', () => {
    const d = DISTRICTS.find((e) => e.heart === FORM)!, y = ground.height(FORM.x + 8, FORM.z)! + 1; expect(d.spots).toHaveLength(14); expect(d.spots[6].id).toBe('feld7');
    expect(ground.sweep(FORM.x + 8, y, FORM.z, -1, 0, 0, 16, 0.3)).toBeLessThan(8); expect(ground.sweep(FORM.x + 8, y, FORM.z - 10, -1, 0, 0, 16, 0.3)).toBe(16); // a mound lies on its other side
  });
  it('can be walked awake: nine tenths of each district lie close enough to where somebody can stand', () => {
    for (const d of DISTRICTS) { const near = TILES[d.id].filter((k) => { const [x, z] = middleOf(k); return [0, 1, 2, 3, 4, 5, 6, 7, 8].some((i) => ground.height(x + (i ? Math.sin(i) * 20 : 0), z + (i ? Math.cos(i) * 20 : 0)) !== null); }); expect(near.length / TILES[d.id].length, d.id).toBeGreaterThan(0.95); }
  });
  it('leaves the calm places alone', () => {
    for (let a = 0; a < 6.28; a += 0.2) expect(inDistrict(WAR_MEMORIAL.x + Math.sin(a) * WAR_PLAN.quiet, WAR_MEMORIAL.z + Math.cos(a) * WAR_PLAN.quiet)).toBe(false);
    // the memorial in the north of Potsdamer Platz and the church in its west
    for (const [x, z] of [[-65, 565], [-65, 645], [-200, 645], [70, 645], [-780, 1180]]) expect(inDistrict(x, z)).toBe(false);
    for (const d of DISTRICTS) for (const s of STILL) expect(within(d, s.x, s.z)).toBe(0);
  });
  it('is filmed from the height it has', () => expect(ground.height(AWAKENING_SPOT.x + 4, AWAKENING_SPOT.z + 4)).toBeCloseTo(AWAKENING_SPOT.y, 1));
});
