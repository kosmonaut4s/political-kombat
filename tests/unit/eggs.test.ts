import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Object3D } from 'three';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
// @ts-expect-error -- the server has no types
import { EGGS as KNOWN, ONCE } from '../../server/src/catalog.js';
import { sanitizeGuide } from '@/store/guide';
import { translate } from '@/i18n';
import { SIGNS } from '@/i18n.signs';
import { readCity } from '@/world/city/City';
import { DISTRICTS, lightPrize } from '@/world/city/life';
import { CITY_START, placesIn } from '@/world/city/places';
import { calm } from '@/world/fight/passerby';
import { EGG_REACH, EGG_SETS, EGGS, eggAt, EXCUSES, prizeOf, SETS, whole } from '@/world/guide/eggs';
import { FILES } from '@/world/guide/guide';
import { PARTY } from '@/world/under/club';
import { findWay } from '@/world/guide/way';
import { audio } from '@/game/audio/AudioManager';
import type { Ground } from '@/world/core/Ground';
import { Eggs } from '@/world/view/Eggs';
import { Haunts } from '@/world/view/city/Life';

// no pictures here for the last part: what counts there is who sees what when
const { acts } = vi.hoisted(() => ({ acts: [] as { t: number; n: number }[] }));
vi.mock('@/world/view/EggShapes', () => ({ SHAPES: new Proxy({}, { get: () => () => (a: { t: number; n: number }) => { acts.push(a); } }) }));
vi.mock('@/world/view/EggKit', async () => { const { Object3D } = await import('three'); return { Kit: class { group = new Object3D(); time = { value: 0 }; dispose() { /* nothing */ } } }; });

const DIR = 'public/assets/world/', haunts = new Haunts(), roll = (x: number, z: number) => haunts.roll(x, z);
beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });
/** How near somebody gets who follows the way stretch by stretch. */
function walk(x: number, z: number, tx: number, tz: number): number {
  for (let i = 0; i < 80; i++) { const all = findWay(roll, x, z, tx, tz); let s = all.next(); while (!s.done) s = all.next(); if (!s.value || s.value.length < 2) break; const nx = s.value.at(-2)!, nz = s.value.at(-1)!; if (Math.hypot(nx - x, nz - z) < 1) break; x = nx; z = nz; if (Math.hypot(x - tx, z - tz) < 1.6) break; }
  return Math.hypot(x - tx, z - tz);
}

describe('odd things in the street', () => {
  it('has twenty in five districts, each with a name of its own, and the server knows all of them', () => {
    expect(EGGS).toHaveLength(20); expect(new Set([...EGGS, ...FILES].map((e) => e.id)).size).toBe(EGGS.length + FILES.length);
    for (const s of EGG_SETS) expect(EGGS.filter((e) => e.set === s).length, s).toBeGreaterThan(2);
    expect([...ONCE.file].sort()).toEqual([...FILES, ...EGGS, PARTY].map((e) => e.id).sort()); expect([...ONCE.set].sort()).toEqual([...EGG_SETS.map(prizeOf), ...DISTRICTS.map((d) => lightPrize(d.id))].sort());
    expect(KNOWN).toEqual(Object.fromEntries(EGGS.map((e) => [e.id, [e.set, e.x, e.z, e.long]])));
  });
  it.each(EGGS)('$id: stands in a quiet corner away from memorials, and somebody can walk up to its front from the start', ({ x, z, turn, body, at, long, cues }) => {
    for (const [a, b] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8]]) expect(calm(x + a, z + b)).toBe(false);
    const d = (body?.[1] ?? 0) + 1.2, fx = x + Math.sin(turn) * d, fz = z + Math.cos(turn) * d; expect(d).toBeLessThan(EGG_REACH); expect(roll(fx, fz)).not.toBeNull(); expect(eggAt(fx, fz)?.x).toBe(x);
    expect(walk(CITY_START.x, CITY_START.z + 5, fx, fz)).toBeLessThan(3.01); // as near as the way leads
    expect(at).toBeLessThan(long); expect(Math.max(...cues.map((c) => c[0]))).toBeLessThan(long);
  });
  it('remembers what was found, and a set is whole with all of its things', () => {
    const north = EGGS.filter((e) => e.set === 'nord').map((e) => e.id); expect(whole(north, 'nord')).toBe(true); expect(whole(north.slice(1), 'nord')).toBe(false);
    expect(sanitizeGuide({ found: [...north, 'nothing', prizeOf('nord'), north[0]] }).found).toEqual([...north, prizeOf('nord')]);
  });
  it('says all of it in English, on paper and on the signs', () => {
    const shapes = ['EggShapes', 'EggKit'].map((f) => readFileSync(`src/world/view/${f}.ts`, 'utf8')).join('\n'), signs = [...shapes.matchAll(/(?:write\(c, |, w, h, |\? |: )'([^'#+=]*[A-Za-zÄÖÜäöü]{3,}[^'#]*)'(?=[,) ])/g)].map((m) => m[1]).filter((t) => /[A-ZÄÖÜ]{3}|^[A-Z(]/.test(t));
    expect(signs.length).toBeGreaterThan(40); for (const s of signs) if (s !== 'TAXI!') expect(SIGNS[s] ?? translate(s, 'en'), s).not.toBe(s);
    for (const text of [...Object.values(SETS), ...EXCUSES, ...EGGS.flatMap((e) => [e.title, e.riddle, e.act, e.text])]) { expect(translate(text, 'en'), text).not.toBe(text); expect(translate(text, 'en')).not.toMatch(/[äöüÄÖÜ]/); }
  });
});

describe('odd things for everybody', () => {
  let now = 0; const egg = EGGS.find((e) => e.id === 'telefon')!;
  const one = () => {
    vi.spyOn(performance, 'now').mockImplementation(() => now); const play = vi.spyOn(audio, 'play').mockImplementation(() => undefined as never), done: string[] = [], told: string[] = [];
    const eggs = new Eggs(new Object3D(), { height: () => 0 } as unknown as Ground, () => 0, () => true, () => now / 1000, () => []); eggs.onDone = (e) => done.push(e.id); eggs.onStart = (id) => told.push(id);
    return { eggs, play, done, told, go: (ms: number, away = 2) => { now += ms; eggs.update(ms / 1000, egg.x + away, egg.z); return acts.at(-1)!; } };
  };
  afterEach(() => { vi.restoreAllMocks(); acts.length = 0; });
  it('whoever has set it off finds it, and the answer of the server does not begin it anew', () => {
    const { eggs, done, told, go } = one(); go(16); eggs.start(); eggs.start(); expect(told).toEqual(['telefon']); go(100); eggs.hear('telefon', 0, 7); expect(go(16)).toMatchObject({ n: 7 }); expect(acts.at(-1)!.t).toBeCloseTo(0.116); expect(eggs.nearest(egg.x + 2, egg.z)).toBeNull();
    go(egg.at * 1000); expect(done).toEqual(['telefon']); go(egg.long * 1000); expect(go(16).t).toBe(-1); expect(done).toHaveLength(1); expect(eggs.nearest(egg.x + 2, egg.z)?.id).toBe('telefon');
  });
  it('whoever comes later is in the middle of it, without all the sounds before, and finds nothing', () => {
    const { eggs, play, done, go } = one(); eggs.hear('telefon', 0, 1); now += 4200; expect(go(0).t).toBeCloseTo(4.2); expect(play.mock.calls.length).toBeLessThan(4); expect(eggs.nearest(egg.x + 2, egg.z)).toBeNull();
    eggs.start(); go(egg.long * 1000); expect(go(16).t).toBe(-1); expect(done).toEqual([]); eggs.start(); go(egg.at * 1000 + 10); expect(done).toEqual(['telefon']);
  });
  it('two at the same moment both find it, at the time of the first one', () => {
    const { eggs, done, go } = one(); go(16); eggs.start(); go(50); eggs.hear('telefon', 900, 3); expect(go(0).t).toBeCloseTo(0.9); go(egg.at * 1000); expect(done).toEqual(['telefon']);
  });
  it('from further away it is seen but not heard, and what is over leaves nothing behind', () => {
    const { eggs, play, go } = one(); eggs.hear('telefon', 0, 1); expect(go(1000, 60).t).toBeCloseTo(1); expect(play).not.toHaveBeenCalled(); eggs.hear('nope', 0, 1); eggs.hear('telefon', egg.long * 1000 + 5, 1);
    const later = one(); later.eggs.hear('telefon', 0, 1); now += 60_000; later.go(0); expect(later.play).not.toHaveBeenCalled(); expect(later.go(0).t).toBe(-1);
  });
});
