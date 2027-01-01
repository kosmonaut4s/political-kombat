import { beforeEach, expect, it } from 'vitest';
import { SURF } from '@/world/city/format';
import type { Chunk } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { glide, lifted, onLine } from '@/world/play/glide';
import { StreetNet } from '@/world/plan/route';
import { uFoe, uRide, uWay, WAY, WAY_GAP } from '@/world/view/city/StreetsLine';
import { KerbLine, type Wants } from '@/world/view/KerbLine';

// a street to the east, and one from its middle to the south
const net = new StreetNet({ 'Lange Straße': [[0, 0, 200, 0, 400, 0]], Querstraße: [[200, 0, 200, 300]] }); net.work(Infinity);
const wants = (w: Partial<Wants> = {}): Wants => ({ navi: { route: null, at: 0, walk: (x, z, to) => net.route(x, z, to.x, to.z) }, light: () => 0, goal: () => null, dark: () => [], foes: () => [], onFull: () => undefined, ...w });
const run = (l: KerbLine, seconds: number, at: (t: number) => [number, number]) => { for (let t = 0; t < seconds; t += 1 / 60) l.update(1 / 60, ...at(t)); };
beforeEach(() => new KerbLine(wants()).dispose());

it('the line leads around the corner to a goal, and its points stay where they are while somebody goes', () => {
  const l = new KerbLine(wants({ goal: () => ({ x: 200, z: 250 }) })); run(l, 1, () => [150, 2]);
  const way = uWay.value, before = way.map((p) => p.clone()); expect(way[0].w).toBe(1); expect(way).toHaveLength(WAY);
  for (let i = 1; i < WAY; i++) expect(way[i].z - way[i - 1].z).toBeCloseTo(WAY_GAP);
  expect(way[1].y).toBeCloseTo(0, 0); expect(way[WAY - 1].x).toBeCloseTo(200); expect(way[WAY - 1].y).toBeGreaterThan(40);
  run(l, 1, () => [152, 2]); way.forEach((p, i) => { expect(p.x).toBeCloseTo(before[i].x); expect(p.y).toBeCloseTo(before[i].y); expect(p.z).toBeCloseTo(before[i].z); });
});
it('without a goal it calls to the nearest dark place, says nothing far from one, and nothing at the goal', () => {
  const l = new KerbLine(wants({ dark: () => [{ x: 380, z: 5 }, { x: 200, z: 280 }] }));
  run(l, 1, () => [300, 0]); expect(uWay.value[0].w).toBe(1); expect(uWay.value[3].x).toBeGreaterThan(300);
  run(l, 1.5, () => [376, 0]); expect(uWay.value[0].w).toBe(0);
  run(l, 1.5, () => [-900, 0]); expect(uWay.value[0].w).toBe(0);
});
it('it fears whoever is near, and lets go again', () => {
  const l = new KerbLine(wants({ foes: () => [{ x: 20, z: 0 }, { x: 90, z: 0 }] })); run(l, 1.5, () => [0, 0]); expect(uFoe.value.toArray()).toEqual([20, 0, 1]);
  run(l, 1.5, () => [300, 0]); expect(uFoe.value.z).toBe(0);
});
it('somebody gathers light only on the line, is faster with it and is told so once', () => {
  expect([-0.15, 0.4, -0.7].map(onLine)).toEqual([true, true, true]); expect([1, -1.2, null].map(onLine)).toEqual([false, false, false]);
  let light = 0, told = 0; const l = new KerbLine(wants({ light: () => light, onFull: () => { told++; } }));
  for (let i = 0; i < 61; i++) { light = glide(light, true); l.update(1 / 60, 0, 0); } expect(light).toBe(1); expect(uRide.value).toBe(1); expect(lifted(light)).toBeCloseTo(1.45);
  for (let i = 0; i < 120; i++) { light = glide(light, false); l.update(1 / 60, 0, 0); } expect(light).toBe(0); expect(lifted(light)).toBe(1); expect(told).toBe(1);
  for (let i = 0; i < 61; i++) { light = glide(light, true); l.update(1 / 60, 0, 0); } expect(told).toBe(1);
});
it('the ground knows how far a kerb is, between its points as well, and nothing of it below the city', () => {
  const surf = new Uint8Array(SURF * SURF * 4), g = new Ground(); for (let j = 0; j < SURF; j++) for (let i = 0; i < SURF; i++) surf[j * SURF + i] = Math.max(0, Math.min(255, 128 + (i / 2 - 100) * 8));
  g.add({ cx: 0, cz: 0, heights: new Float32Array(51 * 51), solids: [], things: [], city: { a: { surf } } } as unknown as Chunk);
  expect(g.kerb(100, 40)).toBeCloseTo(0); expect(g.kerb(103.3, 77.7)).toBeCloseTo(3.3); expect(g.kerb(99.85, 249.9)).toBeCloseTo(-0.15); expect(g.kerb(-5, 0)).toBeNull();
  g.deep = new Ground(); expect(g.kerb(100, 40)).toBeNull();
});
