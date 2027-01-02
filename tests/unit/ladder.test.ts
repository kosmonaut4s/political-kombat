import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useCheats } from '@/store/cheats';
import { sanitizeGuide, useGuide } from '@/store/guide';
import { sanitizeView, useMapView } from '@/store/mapView';
import { discover, jobsNow, lockNow, reachNow } from '@/store/reach';
import { useScenes } from '@/store/scenes';
import { translate } from '@/i18n';
import { ARENAS } from '@/world/city/arenas';
import { readCity } from '@/world/city/City';
import { STATIONS } from '@/world/city/hochbahn';
import { DISTRICTS } from '@/world/city/life';
import { BOARDS, CITY_START, placesIn } from '@/world/city/places';
import { ROOFS } from '@/world/city/roofs';
import { STALLS } from '@/world/city/stalls';
import { RIVALS } from '@/world/fight/rivalList';
import { EGGS } from '@/world/guide/eggs';
import { FILES } from '@/world/guide/guide';
import { JOB_KINDS, plan } from '@/world/guide/jobs';
import { type Done, DESKS, lockOf, PARTS, percentOf, RADARS, signsOf, STEPS, stepOf, TITLES } from '@/world/guide/ladder';
import { LAYERS, MARKS, STATION_MARKS } from '@/world/plan/marks';
import { quiet } from '@/world/people/routes';
import { Haunts } from '@/world/view/city/Life';

const NOBODY: Done = { beaten: [], arenas: {}, seen: [], found: [], done: [] }, five = { wins: 5 };
const ALL: Done = { beaten: RIVALS.map((r) => r.id), arenas: Object.fromEntries(ARENAS.map((a) => [a.id, five])), seen: [...BOARDS.map((b) => b.id), ...ROOFS.map((r) => `dach-${r.id}`)], found: [...FILES, ...EGGS].map((e) => e.id), done: [...JOB_KINDS] };

describe('how far somebody is in the city', () => {
  it('goes from nothing to a hundred, and every part adds what it is worth', () => {
    expect(PARTS.reduce((s, p) => s + p.share, 0)).toBe(100); expect(percentOf(NOBODY)).toBe(0); expect(percentOf(ALL)).toBe(100);
    for (const p of PARTS) { expect(p.n(NOBODY), p.layer).toBe(0); expect(p.n(ALL), p.layer).toBe(p.all); }
    expect(percentOf({ ...NOBODY, beaten: ALL.beaten })).toBe(30); expect(percentOf({ ...NOBODY, seen: BOARDS.filter((b) => b.calm).map((b) => b.id) })).toBe(0);
  });
  it('opens everything once, never a memorial, and names it in both languages', () => {
    const ids = STEPS.flatMap((s) => s.opens), all = [...BOARDS.filter((b) => !b.calm).map((b) => b.id), ...ARENAS.map((a) => `arena-${a.id}`), ...ROOFS.map((r) => `dach-${r.id}`), ...JOB_KINDS.map((k) => `auftrag-${k}`), ...Object.keys(RADARS)];
    expect(ids.slice().sort()).toEqual(all.sort()); for (const id of ids) expect(TITLES.get(id), id).toBeTruthy();
    expect(STEPS[0].at).toBe(0); STEPS.slice(1).forEach((s, i) => expect(s.at).toBeGreaterThan(STEPS[i].at));
    for (const s of [...STEPS.map((e) => e.name), ...Object.values(RADARS)]) expect(translate(s, 'en'), s).not.toBe(s);
    for (const b of BOARDS.filter((e) => e.calm)) expect(lockOf(NOBODY, 0, b.id)).toBeUndefined();
  });
  it('nobody gets stuck: with nothing but what is open the next step can always be reached, without a single fight against the fifteen', () => {
    let d = NOBODY, percent = 0;
    for (let i = 0; i < 40; i++) {
      const open = (id: string) => lockOf(d, percent, id) === undefined;
      d = { ...d, arenas: Object.fromEntries(ARENAS.filter((a) => open(`arena-${a.id}`)).map((a) => [a.id, five])), seen: [...BOARDS.filter((b) => !b.calm && open(b.id)).map((b) => b.id), ...ROOFS.map((r) => `dach-${r.id}`).filter(open)], done: JOB_KINDS.filter((k) => open(`auftrag-${k}`)), found: ALL.found.filter((_, n) => n < i) };
      percent = percentOf(d);
    }
    expect(percent).toBe(70); expect(STEPS.at(-2)!.at).toBeLessThan(70); expect(percentOf({ ...d, beaten: ALL.beaten })).toBe(100);
  });
  it('leaves the stairs to the underground open for everybody', () => {
    const rails = signsOf(NOBODY, 0).filter((s) => s.mark.layer === 'stations'); expect(rails).toHaveLength(STATION_MARKS.length); expect(rails.every((s) => s.lock === undefined && !s.done)).toBe(true);
  });
  it('keeps open what somebody has had before there were any steps', () => {
    const old: Done = { ...NOBODY, arenas: { umspannwerk: { wins: 1 } }, seen: ['oranienplatz', 'dach-bauamt'], done: ['drone'] };
    for (const id of ['arena-umspannwerk', 'oranienplatz', 'dach-bauamt', 'auftrag-drone']) { expect(lockOf(NOBODY, 0, id), id).toBe(46); expect(lockOf(old, 0, id), id).toBeUndefined(); }
    expect([0, 2, 3, 99, 100].map(stepOf)).toEqual([0, 0, 1, STEPS.length - 2, STEPS.length - 1]);
  });
  it('shows files and roughly the secrets only once they are open, and never tells where a secret is', () => {
    const of = (d: Done, percent: number, layer: string) => signsOf(d, percent).filter((s) => s.mark.layer === layer);
    expect([of(NOBODY, 0, 'files'), of(NOBODY, 0, 'secrets')]).toEqual([[], []]); expect(of(NOBODY, 25, 'files')).toHaveLength(FILES.length); expect(of(NOBODY, 55, 'secrets')).toHaveLength(EGGS.length);
    for (const { mark } of of(NOBODY, 55, 'secrets')) { const egg = EGGS.find((e) => mark.id === `geheim-${e.id}`)!, far = Math.hypot(mark.x - egg.x, mark.z - egg.z); expect(far, egg.id).toBeLessThan(29); expect([mark.x % 40, mark.z % 40].map(Math.abs)).toEqual([0, 0]); expect(mark.title).not.toBe(egg.title); expect(mark.text).toBe(egg.riddle); }
    // what has been found is off the map
    expect(of({ ...NOBODY, found: [EGGS[0].id, FILES[0].id] }, 55, 'secrets')).toHaveLength(EGGS.length - 1); expect(of({ ...NOBODY, found: [FILES[0].id] }, 55, 'files')).toHaveLength(FILES.length - 1);
    const ids = signsOf(NOBODY, 100).map((s) => s.mark.id); expect(new Set(ids).size).toBe(ids.length); expect(signsOf(NOBODY, 100).every((s) => s.lock === undefined && LAYERS.includes(s.mark.layer))).toBe(true);
  });
});

describe('where somebody has been', () => {
  beforeEach(() => { useGuide.setState(sanitizeGuide(null)); useScenes.setState({ beaten: [] }); useCheats.setState({ reach: null }); });
  it('is found once by whoever comes there, not by whoever flies over it, and memorials are not collected', () => {
    const b = MARKS.find((m) => m.id === 'potsdamer')!, m = MARKS.find((e) => e.calm)!, roof = ROOFS[0];
    discover({ x: b.x, y: 90, z: b.z }, 1); discover({ x: m.x, y: 1, z: m.z }, 1); expect(useGuide.getState().seen).toEqual([]);
    discover({ x: b.x, y: 1, z: b.z }, 1); discover({ x: b.x + 1, y: 1, z: b.z }, 1); expect(useGuide.getState().seen).toEqual(['potsdamer']);
    discover({ x: roof.x, y: 1, z: roof.z }, 1); expect(useGuide.getState().seen).toHaveLength(1); discover({ x: roof.x, y: roof.y, z: roof.z }, 1); expect(useGuide.getState().seen).toContain(`dach-${roof.id}`);
  });
  it('opens jobs and arenas on the way, and the admin only looks', () => {
    expect(jobsNow()).toEqual(['parcel', 'race', 'sign', 'deal', 'speech', 'hours']); expect(lockNow('arena-gegenwind')).toBe(31);
    useScenes.setState({ beaten: RIVALS.map((r) => r.id) }); expect(reachNow().percent).toBe(30); expect(jobsNow()).toContain('rally');
    useCheats.setState({ reach: 0 }); expect(jobsNow()).toHaveLength(6); useCheats.setState({ reach: 100 }); expect(lockNow('arena-gegenwind')).toBeUndefined(); expect(useGuide.getState().seen).toEqual([]);
  });
  it('is read from the save, an old one too, and checked', () => {
    expect(sanitizeGuide({ seen: ['potsdamer', 'x', 'potsdamer', 'memorial', 'dach-zwanglos', 7], shown: ['gate'], done: ['race', 'x'] })).toMatchObject({ seen: expect.arrayContaining(['potsdamer', 'dach-zwanglos', 'gate']) as string[], done: ['race'] });
    expect(sanitizeGuide({ seen: ['potsdamer', 'memorial', 'x'] }).seen).toEqual(['potsdamer']);
  });
});

it('the filter remembers what is hidden, in one order and without anything unknown', () => {
  expect(sanitizeView({ off: ['robots', 'x', 'places', 'places'] })).toEqual({ off: ['places', 'robots'] }); expect(sanitizeView('x')).toEqual({ off: [] });
  const { show } = useMapView.getState(); show(LAYERS, false); expect(useMapView.getState().off).toEqual(LAYERS); show(['arenas'], true); expect(useMapView.getState().off).not.toContain('arenas'); show(LAYERS, true); expect(useMapView.getState().off).toEqual([]);
});

describe('the places where jobs can be had', () => {
  const DIR = 'public/assets/world/', haunts = new Haunts(), roll = (x: number, z: number) => haunts.roll(x, z), dice = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  beforeAll(() => { const { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }; for (const f of Object.values(chunks)) haunts.add(readCity(new Uint8Array(gunzipSync(readFileSync(DIR + f))).buffer, placesIn)); });
  it.each(JOB_KINDS)('%s: is on the pavement, away from memorials and from every other button, and there is room for the job around it', (kind) => {
    const { x, z } = DESKS[kind], others = [...BOARDS, ...ROOFS.map((r) => r.foot), ...STALLS, ...STATIONS.map((s) => s.door), ...DISTRICTS.flatMap((d) => d.spots), ...EGGS, ...FILES, ...RIVALS, CITY_START];
    /* the lecterns stand on the lawn */ expect(roll(x, z)).toBe(kind === 'speech' ? 1.3 : 1); expect(quiet(x, z, 9)).toBe(false); for (const o of others) expect(Math.hypot(o.x - x, o.z - z), JSON.stringify(o).slice(0, 60)).toBeGreaterThan(5);
    if (kind !== 'speech' && kind !== 'hours') for (let i = 1; i <= 5; i++) expect(plan(kind, roll, x, z, dice(i * 7919)), String(i)).not.toBeNull();
  });
});
