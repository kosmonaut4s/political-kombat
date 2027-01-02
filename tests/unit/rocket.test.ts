import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { SYSTEMS } from '@/components/world-guide/RocketCheck';
import { sanitizeRocket, useRocket } from '@/store/rocket';
import { loadLanguage, translate } from '@/i18n';
import { readCity } from '@/world/city/City';
import { CITY_START, placesIn } from '@/world/city/places';
import { calm } from '@/world/fight/passerby';
import { PLACES as FESTS } from '@/world/guide/fests';
import { findWay } from '@/world/guide/way';
import { Haunts } from '@/world/view/city/Life';
import { APRON, CENTRE, HALL, portBlocks, PROPS, PUMP, TEST } from '@/world/rocket/port';
import { ENDS, endOf, pixelMine } from '@/world/rocket/links';
import { COURSE, fly, type Flight, GATES, permits, type Stick, takeOff } from '@/world/rocket/flight';
import { ALL, arrive, AXIS, blocks, comeHome, condition, depart, DESK, FRESH, FUEL, GROWN, has, KIT, LIFT, lying, MISSIONS, next, PAD, PARTS, type Rocket, SIDES, TOWER, turnBack } from '@/world/rocket/plan';
// @ts-expect-error plain JavaScript of the server
import { PRICES } from '../../server/src/catalog.js';

const all = PARTS.length, finds = ALL.filter((p) => 'find' in p.how).map((p) => p.id);
describe('the rocket of Berlin', () => {
  it('is built from below, and nobody flies without all of it', () => {
    let r: Rocket = { ...FRESH, got: finds, jobs: 9, street: 9, arena: 9, lights: 9 };
    expect(next(r)).toEqual({ do: 'begin' }); expect(has(r, PARTS[0])).toBe(false); r = { ...r, begun: true };
    for (let n = 0; n < all; n++) { expect(next(r)).toEqual({ do: 'build', part: PARTS[n] }); r = { ...r, built: n + 1 }; }
    expect(next(r)).toEqual({ do: 'fuel' }); expect(next({ ...r, fuel: 99, checked: true })).toEqual({ do: 'fuel' }); r = { ...r, fuel: 100 }; expect(next(r)).toEqual({ do: 'check' }); r = { ...r, checked: true };
    expect(next(r)).toEqual({ do: 'suit' }); expect(next({ ...r, suited: true })).toEqual({ do: 'fly' });
    for (const p of KIT) expect(next({ ...r, suited: true, got: finds.filter((id) => id !== p.id) })).toEqual({ do: 'seek', part: p });
    expect(next({ ...r, built: 2, jobs: 2 })).toEqual({ do: 'seek', part: PARTS[2] }); expect(PARTS[SIDES - 1].id).toBe('booster');
    expect(GROWN).toHaveLength(all + 1); expect(GROWN.every((h, i) => !i || h >= GROWN[i - 1])).toBe(true);
  });
  it('counts only from the moment somebody takes it over', () => {
    const { count, mark, reset } = useRocket.getState(); reset(); count('jobs'); expect(useRocket.getState().jobs).toBe(0);
    mark({ begun: true }); count('jobs'); count('arena'); expect(useRocket.getState()).toMatchObject({ jobs: 1, arena: 1, street: 0 }); expect(lying(useRocket.getState()).map((p) => p.id)).toEqual(finds); reset(); expect(lying(useRocket.getState())).toEqual([]);
  });
  it('takes nothing from a broken save at its word', () => {
    expect(sanitizeRocket('x')).toEqual(FRESH); expect(sanitizeRocket({ begun: true, got: ['helm', 'tank', 'x'], built: 99, jobs: -1, suited: true, fuel: 900, checked: 'yes', aloft: 'https://x.example', been: ['lt', 'mond', 'lt'], starts: -4 })).toEqual({ ...FRESH, begun: true, got: [...finds.filter((id) => PARTS.some((p) => p.id === id)), 'helm'], built: all, fuel: 100, been: ['lt'] });
    expect(sanitizeRocket({ begun: true, got: 7, been: {}, aloft: 3, fuel: 5 })).toEqual({ ...FRESH, begun: true, fuel: 5 });
  });
  it('takes over what was built when a rocket had five parts', () => {
    expect([0, 1, 2, 3, 4, 5].map((built) => sanitizeRocket({ begun: true, built }).built)).toEqual([0, 2, 3, 4, 7, 10]); const old = sanitizeRocket({ begun: true, built: 2, got: ['triebwerk'], flights: 3 });
    expect(old.got).toEqual(['fahrwerk', 'triebwerk']); expect(sanitizeRocket(old)).toEqual(old); expect(next(sanitizeRocket({ begun: true, built: 5, got: ['anzug', 'helm', 'sauerstoff'] }))).toEqual({ do: 'fuel' });
  });
  it('takes off once with a full tank, and loses nothing when nobody answers', () => {
    const fit: Rocket = { ...FRESH, begun: true, built: all, got: finds, suited: true, fuel: 100, checked: true }, of = (r: Rocket, p: Partial<Rocket> | null): Rocket => ({ ...r, ...p });
    for (const lacks of [{ fuel: 75 }, { checked: false }, { suited: false }, { built: all - 1 }, { got: finds.slice(0, -1) }, { begun: false }]) expect(depart({ ...fit, ...lacks }, 'lt')).toBeNull();
    const up = of(fit, depart(fit, 'lt')); expect(up).toMatchObject({ aloft: 'lt', fuel: 0, checked: false, starts: 1, flights: 1, been: [] }); expect(depart(up, 'lobby')).toBeNull();
    expect(depart(of(up, turnBack()), 'lobby')).not.toBeNull(); const there = of(up, arrive(up, 'lt')), back = of(there, comeHome(there, 'lt')); expect(back).toMatchObject({ aloft: null, been: ['lt'], fuel: 0, flights: 2 }); expect(condition(back)).toBeLessThan(100); expect(condition({ ...back, checked: true })).toBe(100);
  });
  it('leads through ten missions, each of them once and in order', () => {
    expect(MISSIONS).toHaveLength(10); const open = (r: Rocket) => MISSIONS.findIndex((m) => !m.done(r)), seen: number[] = []; let r: Rocket = FRESH; const go = (p: Partial<Rocket>) => { r = { ...r, ...p }; seen.push(open(r)); };
    go({}); go({ begun: true }); go({ built: 1 }); go({ built: 4 }); go({ built: 8 }); go({ got: finds }); go({ built: all }); go({ fuel: 100 }); go({ checked: true }); go(depart({ ...r, suited: true }, 'lobby')!); go(arrive(r, 'lobby')); go(comeHome(r, 'lobby')); go(comeHome(r, 'lt'));
    expect(seen).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 9, 9, -1]);
  });
  it('costs what the server takes for it', () => { for (const p of PARTS) if ('find' in p.how && p.how.price) expect(PRICES[`rocket-${p.id}`]).toBe(p.how.price); expect(PRICES['rocket-fuel']).toBe(FUEL.price); });
  it('gets fuel for work once there is a tank for it', () => { const { mark, count, reset } = useRocket.getState(); reset(); mark({ begun: true }); count('jobs'); expect(useRocket.getState().fuel).toBe(0); mark({ built: all }); for (let i = 0; i < 5; i++) count('jobs'); expect(useRocket.getState().fuel).toBe(100); reset(); });
  it('stands away from memorials and from the event of the city, and can be walked up to', () => {
    for (let a = 0; a < 6.28; a += 0.3) for (const r of [0, 18]) expect(calm(AXIS.x + 4 + r * Math.cos(a), AXIS.z + r * Math.sin(a))).toBe(false);
    for (const f of FESTS) expect(Math.hypot(f.x - AXIS.x, f.z - AXIS.z)).toBeGreaterThan(f.r + 25);
    const steps = blocks().slice(0, 6).map((b) => b.top); for (let i = 1; i < 6; i++) expect(steps[i - 1] - steps[i]).toBeLessThan(0.4);
  });
  it('knows two ends and leads to no other address', () => {
    expect(Object.keys(ENDS).map(endOf)).toEqual(['lobby', 'lt']); for (const v of ['https://x.example', 'LOBBY', '', null, undefined]) expect(endOf(v)).toBeNull();
    expect(pixelMine('lt', { protocol: 'https:', hostname: 'pk.pixelmine.online' })).toBe('https://pixelmine.online/?berlin=lt'); expect(pixelMine('lobby', { protocol: 'http:', hostname: '100.64.0.7' })).toBe('http://100.64.0.7:8090/?berlin=lobby');
    expect(pixelMine('lobby', { protocol: 'https:', hostname: '100.evil.example' })).toMatch(/^https:\/\/pixelmine\.online\//);
  });
  it('leaves the ways at the port open, and everything stands on the apron', () => {
    const inside = (c: [number, number][], x: number, z: number) => { let side = 0; return c.every(([ax, az], i) => { const [bx, bz] = c[(i + 1) % 4], s = Math.sign((bx - ax) * (z - az) - (bz - az) * (x - ax)); side ||= s; return s === side; }); }, all = portBlocks();
    // somebody 1.8 high, who climbs a third of a metre
    const free = (x: number, z: number, floor: number, name: string) => expect(all.filter((b) => b.top > floor + 0.34 && b.base < floor + 1.8 && inside(b.corners, x, z)), name).toEqual([]);
    for (let x = 22; x < 34; x += 0.25) free(x, CENTRE.z + 3.4, APRON.top, `door of the centre ${x}`); for (let x = 40; x < 50; x += 0.25) free(x, HALL.z, APRON.top, `gate of the workshop ${x}`); for (let z = 46; z > 31; z -= 0.25) free(31.6, z, APRON.top, `way in from the south ${z}`);
    free(PUMP.x, PUMP.z, APRON.top, 'pump'); free(TEST.x, TEST.z, APRON.top + 0.16, 'test'); free(LIFT.deck.x, LIFT.deck.z, PAD.top + TOWER.deck, 'lift');
    for (const [name, at] of Object.entries(PROPS)) for (const [x, z] of at) { expect(x > APRON.x0 && x < APRON.x1 && z > APRON.z0 && z < APRON.z1, `${name} ${x} ${z}`).toBe(true); }
  });
  it('says all of it in every language', async () => { await loadLanguage('lt'); await loadLanguage('ru'); for (const text of [...ALL.flatMap((p) => [p.name, p.use, p.hint, p.text]), ...MISSIONS.flatMap((m) => [m.name, m.text]), ...SYSTEMS.flatMap((s) => [s.name, s.good, s.bad])]) for (const l of ['en', 'lt', 'ru'] as const) if (l !== 'en' || !['Cockpit', 'Navigation'].includes(text)) expect(translate(text, l), `${l}: ${text}`).not.toBe(text); });
});

describe('the way to the parts', () => {
  const haunts = new Haunts(), roll = (x: number, z: number) => haunts.roll(x, z), DIR = 'public/assets/world/';
  beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(`${DIR}${f}`))).buffer, placesIn)); }, 60_000);
  it.each([...PARTS, ...KIT].flatMap((p) => ('find' in p.how ? [{ id: p.id, at: p.how.find }] : [])).concat({ id: 'the steps of the pad', at: [DESK.x, AXIS.z + PAD.r + PAD.steps * PAD.tread + 1] as const }))('$id can be walked to from the start', ({ at: [tx, tz] }) => {
    let x = CITY_START.x, z = CITY_START.z + 5;
    for (let i = 0; i < 80; i++) { const all = findWay(roll, x, z, tx, tz); let s = all.next(); while (!s.done) s = all.next(); if (!s.value || s.value.length < 2) break; const nx = s.value.at(-2)!, nz = s.value.at(-1)!; if (Math.hypot(nx - x, nz - z) < 0.1) break; x = nx; z = nz; }
    expect(Math.hypot(x - tx, z - tz)).toBeLessThan(3.4);
  });
});

describe('the flight between the games', () => {
  const run = (stick: (f: Flight) => Stick, dt = 1 / 60) => { const f = takeOff(); let seconds = 0; while (f.at < COURSE.length && seconds < 200) { fly(f, dt, stick(f)); seconds += dt; expect(Math.abs(f.side)).toBeLessThanOrEqual(COURSE.wide); for (const v of [f.fuel, f.air, f.power]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(100); } } return { f, seconds }; };
  const ACE = (f: Flight): Stick => { const g = GATES.find((_, i) => f.gates[i] === null), d = g ? g[1] - f.side - f.drift * 0.15 : 0; return { side: Math.abs(d) < 0.6 ? 0 : Math.sign(d), push: 0 }; };
  it('arrives whatever somebody does', () => {
    for (const s of [{ side: 0, push: 0 }, { side: 1, push: 1 }, { side: -1, push: -1 }, { side: NaN, push: NaN }, { side: 99, push: -99 }]) { const { f, seconds } = run(() => s); expect(f.at).toBe(COURSE.length); expect(seconds).toBeGreaterThan(15); expect(seconds).toBeLessThan(65); expect(f.gates).not.toContain(null); }
  });
  it('lets a good pilot through every gate, at any picture rate', () => { for (const dt of [1 / 144, 1 / 60, 1 / 20]) { const { f } = run(ACE, dt); expect(permits(f)).toBe(GATES.length); expect(f.fuel).toBeGreaterThan(0); } });
  it('does not give them away', () => { expect(permits(run(() => ({ side: 0, push: 0 })).f)).toBeLessThan(6); });
  it('takes a stopped clock and a page that slept', () => { const f = takeOff(); expect(fly(f, 0, { side: 0, push: 0 })).toBeNull(); expect(f.at).toBe(0); fly(f, 3600, { side: 1, push: 1 }); expect(f.at).toBeLessThan(0.2); });
});
