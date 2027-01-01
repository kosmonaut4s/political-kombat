import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { translate } from '@/i18n';
import { AREA, unpack } from '@/world/city/format';
import type { Plan } from '@/world/city/source';
import { CHUNK, chunkOf } from '@/world/core/chunk';
import type { Atlas } from '@/world/plan/Atlas';
import { LargeMap } from '@/world/plan/LargeMap';
import { MARKS } from '@/world/plan/marks';
import { type Block, join, type Label, place, readNames } from '@/world/plan/names';
import { approach, atRim, limit, roundLength, type Sight, toScreen, toWorld, zoomAt } from '@/world/plan/sight';
import { heaps, type Person, room, shares, spread } from '@/world/plan/spread';
import { Whereabouts } from '@/world/plan/Whereabouts';
import { RIVALS } from '@/world/fight/rivalList';
import { NEW_PLACES } from '@/world/city/news';
import { DISTRICTS } from '@/world/city/life';
import { BOARDS } from '@/world/city/places';

const DIR = 'public/assets/world/', { map, chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { map: string; chunks: Record<string, string> };
const whole = unpack(new Uint8Array(gunzipSync(readFileSync(DIR + map))).buffer), plan = { ...(whole.info as object), a: whole.arrays } as unknown as Plan, area = plan.area;

it('covers every piece of the city: whoever makes Berlin larger gets both maps larger as well', () => {
  const at = Object.keys(chunks).map((k) => k.split('_').map(Number)), xs = at.map((c) => c[0]), zs = at.map((c) => c[1]);
  expect({ x0: Math.min(...xs) * CHUNK, z0: Math.min(...zs) * CHUNK, x1: (Math.max(...xs) + 1) * CHUNK, z1: (Math.max(...zs) + 1) * CHUNK }).toEqual(area); expect(area).toEqual(AREA);
  // and it is drawn there, not only framed: every piece has something on the map
  const { pts, high } = plan.a, seen = new Set<string>(); for (let i = 0; i < pts.length; i += 2) seen.add(`${chunkOf(pts[i] / 10)}_${chunkOf(pts[i + 1] / 10)}`); expect(high.length).toBeGreaterThan(30_000);
  expect(Object.keys(chunks).filter((k) => !seen.has(k))).toEqual([]);
});

describe('the street somebody is in', () => {
  const cross = () => new Whereabouts({ Lang: [[-200, 0, 200, 0]], Quer: [[0, -200, 0, 200]] });
  it('keeps its name for whoever only crosses another one, and changes it for whoever turns', () => {
    const w = cross(), seen = new Set<string | null>();
    for (let x = -60; x <= 60; x += 0.5) seen.add(w.at(x, 6));
    expect([...seen]).toEqual(['Lang']);
    for (let z = 6; z <= 60; z += 0.5) w.at(0, z);
    expect(w.name).toBe('Quer');
  });
  it('does not flicker when somebody stands between two of them', () => {
    const w = cross(), first = w.at(10, 10.2);
    for (let i = 0; i < 40; i++) expect(w.at(10 + (i % 2) * 0.4, 10.2 - (i % 2) * 0.4)).toBe(first);
  });
  it('has no name far away from everything', () => { expect(cross().at(120, 120)).toBeNull(); });
  it('knows the real places', () => {
    const at = (x: number, z: number) => new Whereabouts(plan.streets).at(x, z);
    expect(at(-23, 296)).toBe('Pariser Platz'); expect(at(-190, 1000)).toBe('Potsdamer Platz'); expect(at(-420, 560)).toBe('Ahornsteig'); expect(at(-188.7, 1029.1)).toBe('Potsdamer Platz');
    // the stelae are no street
    expect(at(-17, 562)).toBeNull();
  });
});

describe('the view of the large map', () => {
  const size = { w: 1280, h: 720 }, s: Sight = { x: 40, z: 300, zoom: 1.2 };
  it('finds the same place on the screen and in the city', () => {
    expect(toScreen(s, size, 40, 300)).toEqual([640, 360]);
    const [x, z] = toWorld(s, size, 100, 650), [px, py] = toScreen(s, size, x, z);
    expect(px).toBeCloseTo(100); expect(py).toBeCloseTo(650);
  });
  it('comes closer to what lies under the pointer', () => {
    const [x, z] = toWorld(s, size, 900, 200), near = zoomAt(s, size, area, 2, 900, 200), half = approach(s, near, 0.4);
    expect(near.zoom).toBeCloseTo(2.4);
    for (const v of [near, half]) { const [px, py] = toScreen(v, size, x, z); expect(px).toBeCloseTo(900); expect(py).toBeCloseTo(200); }
  });
  it('ends at a limit on both sides and never loses the city, whatever the screen', () => {
    for (const screen of [size, { w: 375, h: 812 }, { w: 812, h: 375 }, { w: 5120, h: 1440 }]) {
      const all = limit({ x: 9e4, z: -9e4, zoom: 0 }, screen, area), close = limit({ x: 9e4, z: -9e4, zoom: 99 }, screen, area);
      expect((area.x1 - area.x0) * all.zoom).toBeLessThanOrEqual(screen.w); expect((area.z1 - area.z0) * all.zoom).toBeLessThanOrEqual(screen.h); expect(close.zoom).toBe(7);
      for (const v of [all, close]) for (const [x, z] of [[v.x, v.z]]) { expect(x).toBeGreaterThan(area.x0); expect(x).toBeLessThan(area.x1); expect(z).toBeGreaterThan(area.z0); expect(z).toBeLessThan(area.z1); }
    }
  });
  it('has a scale of a round length that fits', () => { expect(roundLength(1.15, 150)).toBe(100); expect(roundLength(7, 150)).toBe(20); expect(roundLength(0.2, 150)).toBe(500); });
});

it('has no two new places with the same name for the page', () => { const ids = NEW_PLACES.map((p) => p.id); expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]); });

describe('the map over the living city', () => {
  const pen = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 50 }) : () => undefined), set: () => true }), page = () => ({ width: 0, height: 0, getContext: () => pen }) as unknown as HTMLCanvasElement;
  function open(live = true, names: ReturnType<typeof readNames> = []) {
    vi.stubGlobal('devicePixelRatio', 1); vi.stubGlobal('document', { createElement: page });
    const m = new LargeMap(page(), { area, names, rough: { canvas: page(), x: 0, z: 0, zoom: 1, w: 10, h: 10 }, *paint() { yield; } } as unknown as Atlas, 100, 50, false, !live, 2); m.resize(1000, 600); let t = 0;
    return { m, run: (n = 60) => { for (let i = 0; i < n; i++) m.frame(t += 16); } };
  }
  afterEach(() => { vi.unstubAllGlobals(); });
  it('has the player exactly in the middle until somebody moves it, and again as soon as they set out', () => {
    const { m, run } = open(); expect(m.half).toBe(150);
    for (let i = 0; i < 20; i++) { m.follow(100 + i, 50, true); run(1); expect([m.now.x, m.now.z]).toEqual([100 + i, 50]); }
    m.follow(119, 50, false); m.drag(-200, 0); expect(m.now.x).toBe(219); m.follow(119.5, 50, false); run(); expect(m.now.x).toBe(219);
    m.follow(120, 50, true); run(); expect([m.now.x, m.now.z]).toEqual([120, 50]);
    // a wheel closes in on what is under it, and for whoever walks on the middle
    m.zoom(2, 900, 300); run(); expect(m.now).toMatchObject({ x: 120, zoom: 4 }); m.follow(120, 50, false); m.zoom(0.5, 900, 300); run(); expect(m.now.x).toBeCloseTo(20, 0); m.home(); run(); expect(m.now.x).toBe(120);
  });
  it('goes on when its signs change while the names are being placed, and then looks for the names anew', () => {
    const { m } = open(true, readNames(plan.streets, area)), inner = m as unknown as { paint(s: object): Iterator<void>; labels: { zoom: number } }, sheet = { canvas: page(), x: 100, z: 50, zoom: 2, w: 1000, h: 600, plan: false, dress: 1 };
    const rest = (job: Iterator<void>) => { let n = 0; while (!job.next().done) n++; return n; }; m.dress([], true, () => []);
    const job = inner.paint(sheet); job.next(); job.next(); m.dress([], true, () => []); expect(rest(job)).toBeGreaterThan(50); expect(inner.labels.zoom).toBe(0);
    rest(inner.paint(sheet)); expect(inner.labels.zoom).toBe(2);
  });
  it('stays with a player at the edge of the city, but nobody moves the map out of it', () => {
    const { m, run } = open(); m.follow(area.x1 - 5, 50, true); run(); expect(m.now.x).toBe(area.x1 - 5); m.follow(area.x1 - 5, 50, false); m.drag(-9e5, 0); run(); expect(m.now.x).toBeLessThanOrEqual(area.x1);
  });
  it('keeps its place when it becomes the plan and the city again', () => {
    const { m, run } = open(); m.fly(400, 300, 3); run(); m.look(true); run(); expect(m.now).toEqual({ x: 400, z: 300, zoom: 3 }); m.drag(300, 0); m.look(false); run(); expect(m.now).toEqual({ x: 300, z: 300, zoom: 3 });
    // the city can be seen from closer than its plan has anything to show
    m.zoom(9); run(); expect(m.now.zoom).toBe(14); m.look(true); run(); expect(m.now.zoom).toBe(7);
  });
});

it('shows on the mini map what is near where it is, and the rest at the rim in its direction', () => {
  const rim = { side: 20, up: 15, down: 5 };
  expect(atRim(3, 4, rim)).toEqual({ x: 3, y: 4, far: false });
  // it leaves over the lower edge, over a side, and far more of what lies ahead is on it than of what lies behind
  const p = atRim(-30, 40, rim); expect(p.far).toBe(true); expect(p.x).toBeCloseTo(-3.75); expect(p.y).toBeCloseTo(5);
  const q = atRim(400, -100, rim); expect(q).toEqual({ x: 20, y: -5, far: true });
  expect(atRim(0, -14, rim).far).toBe(false); expect(atRim(0, 14, rim).far).toBe(true);
});

describe('names on the large map', () => {
  it('puts the pieces of a street together, whichever way they run', () => {
    expect(join([[0, 0, 10, 0], [30, 0, 20, 0], [10, 0, 20, 0]]).map((l) => l.length / 2)).toEqual([4]);
  });
  it('can be read, do not lie over each other, and there are more of them close by', () => {
    const names = readNames(plan.streets, area), counts: number[] = [];
    for (const zoom of [0.5, 1.15, 3]) {
      const steps = place(names, area, zoom, ({ text }) => [...text].map((_, i) => (i + 1) * 0.46), []); let r = steps.next();
      while (!r.done) r = steps.next();
      const list: Label[] = r.value, dots = list.flatMap((l, who) => l.at.flatMap((_, i) => (i % 3 ? [] : [{ who, x: l.at[i] * zoom, y: l.at[i + 1] * zoom, r: l.size / 2 }])));
      for (const { text, at } of list) expect(at[at.length - 3] - at[0] - (at[at.length - 2] - at[1]) * 0.08, text).toBeGreaterThan(-1);
      expect(dots.filter((a, i) => dots.some((b, k) => k > i && a.who !== b.who && Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r))).toEqual([]);
      counts.push(new Set(list.map((l) => l.text)).size);
    }
    expect(counts[0]).toBeGreaterThan(8); expect(counts[1]).toBeGreaterThan(counts[0]); expect(counts[2]).toBeGreaterThan(counts[1]);
  });
});

it('has every famous place inside the plan, in English too, and the memorials without any show', () => {
  for (const m of MARKS) {
    expect(m.x > area.x0 && m.x < area.x1 && m.z > area.z0 && m.z < area.z1, m.id).toBe(true);
    expect(translate(m.text, 'en'), m.id).not.toBe(m.text); expect(m.icon).toMatch(/^M/);
  }
  expect(MARKS.filter((m) => m.calm).map((m) => m.id)).toEqual(['memorial', 'bebelplatz', 'wache', 'topographie', 'anhalter', 'juedisches-museum', 'synagoge', 'grosse-hamburger', 'widerstand']);
});

describe('the signs on the large map', () => {
  const tags = MARKS.map((m) => ({ x: m.x, z: m.z, w: 90, h: 17 })), ZOOMS = [0.22, 0.4, 0.7, 1.15, 2, 4, 7];
  it('do not lie on each other, no name covers a name or a foreign sign, and the most important ones are always there', () => {
    let was = 0;
    for (const zoom of ZOOMS) {
      const is = room(tags, zoom), box = (i: number) => ({ x: tags[i].x * zoom, y: tags[i].z * zoom }), all = tags.map((_, i) => i), signs = all.filter((i) => is[i]), named = all.filter((i) => is[i] === 2);
      expect(is[0], `${zoom}`).toBe(2);
      signs.forEach((i, n) => { for (const k of signs.slice(0, n)) { const dx = Math.abs(box(i).x - box(k).x), dy = Math.abs(box(i).y - box(k).y); expect(Math.max(dx, dy), `${zoom}`).toBeGreaterThanOrEqual(30); expect(dx + dy, `${zoom}`).toBeGreaterThanOrEqual(41); } });
      named.forEach((i, n) => { for (const k of named.slice(0, n)) expect(Math.abs(box(i).x - box(k).x) >= 90 || Math.abs(box(i).y - box(k).y) >= 17, `${zoom}: ${MARKS[i].id} ${MARKS[k].id}`).toBe(true); for (const k of signs) if (k !== i) expect(Math.abs(box(i).x - box(k).x) >= 60 || box(k).y - box(i).y >= 54 || box(k).y - box(i).y <= 7, `${zoom}: ${MARKS[i].id} ${MARKS[k].id}`).toBe(true); });
      expect(named.length).toBeGreaterThanOrEqual(was); was = named.length;
    }
    expect(was).toBe(tags.length);
  });
  it('leave room for the districts and for what happens now, and a district goes below its heart where somebody stands above it', () => {
    const hearts = DISTRICTS.map((d) => ({ ...d.heart, h: 80 })), [first] = hearts, over = (a: Block, b: Block, zoom: number) => Math.abs((a.x - b.x) * zoom + (a.right - a.left - b.right + b.left) / 2) < (a.left + a.right + b.left + b.right) / 2 - 0.1 && Math.abs((a.z - b.z) * zoom + (a.down - a.up - b.down + b.up) / 2) < (a.up + a.down + b.up + b.down) / 2 - 0.1;
    for (const zoom of ZOOMS) {
      const me = { x: first.x, z: first.z - 60 / zoom, left: 16, right: 16, up: 16, down: 16 }; expect(shares(hearts, [], zoom)[0].below).toBe(false);
      const all = shares(hearts, [me], zoom), is = room(tags, zoom, all); expect(all[0].below).toBe(true); expect(over(all[0], me, zoom)).toBe(false);
      tags.forEach((g, i) => { for (const b of all) { if (is[i]) expect(over({ ...g, left: 15, right: 15, up: 15, down: 15 }, b, zoom), `${zoom}: ${MARKS[i].id}`).toBe(false); if (is[i] === 2) expect(over({ ...g, left: 45, right: 45, up: -22, down: 39 }, b, zoom), `${zoom}: ${MARKS[i].id}`).toBe(false); } });
    }
  });
  it('are one heap where many new things lie together, and each of them is in one', () => {
    for (const zoom of ZOOMS) { const all = heaps(NEW_PLACES, zoom); expect(all.flat().sort((a, b) => a - b)).toEqual(NEW_PLACES.map((_, i) => i)); all.forEach(([a], n) => { for (const [b] of all.slice(0, n)) expect(Math.hypot(NEW_PLACES[a].x - NEW_PLACES[b].x, NEW_PLACES[a].z - NEW_PLACES[b].z) * zoom).toBeGreaterThanOrEqual(64); }); }
    expect(heaps(NEW_PLACES, 0.4).length).toBeLessThan(NEW_PLACES.length / 2);
  });
});

describe('the opponents on the large map', () => {
  const people: Person[] = RIVALS.map((r) => ({ x: r.x, z: r.z, wide: 56 })), blocks = [{ x: -22, z: 296, left: 16, right: 16, up: 16, down: 16 }, ...BOARDS.map((b) => ({ x: b.x, z: b.z, left: 45, right: 45, up: 21, down: 45 }))];
  it('do not lie on each other, on a place or on the own arrow, and their names cover nothing', () => {
    for (const zoom of [0.22, 0.3, 0.4, 0.5, 0.7, 0.9, 1.15, 2, 4, 7]) {
      const at = spread(people, blocks, zoom).map((s, i) => ({ ...s, x: people[i].x * zoom + s.dx, y: people[i].z * zoom + s.dy }));
      const faces = at.map((a) => ({ x0: a.x - 17, x1: a.x + 17, y0: a.y - 17, y1: a.y + 17 })), names = at.flatMap((a) => (a.side ? [{ x0: a.side === 'right' ? a.x + 22 : a.x - 78, x1: a.side === 'right' ? a.x + 78 : a.x - 22, y0: a.y - 9, y1: a.y + 9 }] : [])), fixed = blocks.map((b) => ({ x0: b.x * zoom - b.left, x1: b.x * zoom + b.right, y0: b.z * zoom - b.up, y1: b.z * zoom + b.down }));
      const over = (a: typeof faces[number], b: typeof faces[number]) => a.x0 < b.x1 - 0.1 && a.x1 > b.x0 + 0.1 && a.y0 < b.y1 - 0.1 && a.y1 > b.y0 + 0.1;
      at.forEach((a, i) => { for (const b of at.slice(0, i)) expect(Math.hypot(a.x - b.x, a.y - b.y), `${zoom}`).toBeGreaterThan(34); });
      for (const f of faces) for (const b of fixed) expect(over(f, b), `${zoom}`).toBe(false);
      names.forEach((n, i) => { for (const b of [...faces, ...fixed, ...names.slice(0, i)]) expect(over(n, b), `${zoom}`).toBe(false); });
    }
  });
  it('are where they really stand as soon as there is room', () => { for (const s of spread(people, [], 7)) expect(Math.hypot(s.dx, s.dy)).toBeLessThan(1); });
});
