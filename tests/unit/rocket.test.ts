import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { sanitizeRocket, useRocket } from '@/store/rocket';
import { translate } from '@/i18n';
import { readCity } from '@/world/city/City';
import { CITY_START, placesIn } from '@/world/city/places';
import { calm } from '@/world/fight/passerby';
import { PLACES as FESTS } from '@/world/guide/fests';
import { findWay } from '@/world/guide/way';
import { Haunts } from '@/world/view/city/Life';
import { ENDS, endOf, pixelMine } from '@/world/rocket/links';
import { ALL, AXIS, blocks, DESK, FRESH, GROWN, has, KIT, lying, next, PAD, PARTS, type Rocket } from '@/world/rocket/plan';

const all = PARTS.length, finds = ALL.filter((p) => 'find' in p.how).map((p) => p.id);
describe('the rocket of Berlin', () => {
  it('is built from below, and nobody flies without all of it', () => {
    let r: Rocket = { ...FRESH, got: finds, jobs: 9, street: 9, arena: 9 };
    expect(next(r)).toEqual({ do: 'begin' }); expect(has(r, PARTS[0])).toBe(false); r = { ...r, begun: true };
    for (let n = 0; n < all; n++) { expect(next(r)).toEqual({ do: 'build', part: PARTS[n] }); r = { ...r, built: n + 1 }; }
    expect(next(r)).toEqual({ do: 'suit' }); expect(next({ ...r, suited: true })).toEqual({ do: 'fly' });
    for (const p of KIT) expect(next({ ...r, suited: true, got: finds.filter((id) => id !== p.id) })).toEqual({ do: 'seek', part: p });
    expect(next({ ...r, built: 1, jobs: 2 })).toEqual({ do: 'seek', part: PARTS[1] });
    expect(GROWN).toHaveLength(all + 1); expect(GROWN.every((h, i) => !i || h >= GROWN[i - 1])).toBe(true);
  });
  it('counts only from the moment somebody takes it over', () => {
    const { count, mark, reset } = useRocket.getState(); reset(); count('jobs'); expect(useRocket.getState().jobs).toBe(0);
    mark({ begun: true }); count('jobs'); count('arena'); expect(useRocket.getState()).toMatchObject({ jobs: 1, arena: 1, street: 0 }); expect(lying(useRocket.getState()).map((p) => p.id)).toEqual(finds); reset(); expect(lying(useRocket.getState())).toEqual([]);
  });
  it('takes nothing from a broken save at its word', () => {
    expect(sanitizeRocket('x')).toEqual(FRESH); expect(sanitizeRocket({ begun: true, got: ['helm', 'tank', 'x'], built: 99, jobs: -1, suited: true })).toEqual({ ...FRESH, begun: true, got: ['helm'], built: all });
  });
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
  it('says all of it in every language', () => { for (const text of ALL.flatMap((p) => [p.name, p.hint, p.text])) for (const l of ['en', 'lt', 'ru'] as const) expect(translate(text, l), `${l}: ${text}`).not.toBe(text); });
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
