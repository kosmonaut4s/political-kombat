import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unpack } from '@/world/city/format';
import type { Plan } from '@/world/city/source';
import { NEWS } from '@/world/city/news';
import { MARKS } from '@/world/plan/marks';
import type { Ground } from '@/world/core/Ground';
import { Navi } from '@/world/view/Navi';
import { type Roads, square } from '@/world/view/city/CarsRoads';
import { calm } from '@/world/fight/passerby';
import { pointAt, type Route, spotOn, StreetNet } from '@/world/plan/route';

const DIR = 'public/assets/world/', { map } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { map: string };
const plan = unpack(new Uint8Array(gunzipSync(readFileSync(DIR + map))).buffer).info as unknown as Omit<Plan, 'a'>;
/** Lang goes east, Quer leaves it to the south, and Oben passes over both on a bridge. */
const small = () => new StreetNet({ Lang: [[0, 0, 100, 0, 200, 0]], Quer: [[100, 0, 100, 200]], Oben: [[50, -50, 50, 50]], Insel: [[500, 500, 520, 500]] });

describe('the way over the streets', () => {
  it('follows them, turns where they meet and says into which street', () => {
    const r = small().route(10, 0, 100, 150);
    expect(r.length).toBeCloseTo(240, -1); expect(r.turns).toHaveLength(1);
    // to the east, then to the south: that is to the right
    expect(r.turns[0]).toMatchObject({ way: 'right', name: 'Quer' }); expect(r.turns[0].at).toBeCloseTo(90, -1);
    expect(small().route(100, 150, 10, 0).turns).toMatchObject([{ way: 'left', name: 'Lang' }]);
  });
  it('crosses open ground only before and after the streets, and only to those that lead somewhere', () => {
    const r = small().route(10, -20, 130, 190), at = (i: number) => [r.p[i * 2], r.p[i * 2 + 1]];
    expect(at(0)).toEqual([10, -20]); expect(at(r.from)).toEqual([10, 0]); expect(at(r.to)).toEqual([100, 190]); expect(r.ends[r.to]).toBeCloseTo(r.length - 30);
    const island = small().route(10, 0, 510, 500); expect(island.p.slice(-4)).toEqual([100, 200, 510, 500]);
  });
  it('takes a path that ends a few metres beside the street as one that leads there, and the street stays straight', () => {
    const net = new StreetNet({ Lang: [[0, 0, 200, 0]], Weg: [[100, 5, 100, 80]] });
    expect(net.route(10, 0, 100, 60).length).toBeCloseTo(150, 0); expect(net.route(10, 0, 190, 0).length).toBeCloseTo(180, 5);
  });
  it('drives from the palace over the street and not through its park', () => { const r = new StreetNet(plan.streets).route(-1720, 268, 300, 283); expect(r.length).toBeLessThan(2500); });
  it('does not change to a street that only passes over it', () => { expect(small().route(50, -49, 10, 0).p.slice(0, 2)).toEqual([50, -49]); expect(small().route(10, 0, 50, 40).p).not.toContain(-50); });
  it('goes straight on where that is shorter, along one street, and without any streets', () => {
    expect(small().route(20, 60, 24, 60).p).toEqual([20, 60, 24, 60]);
    expect(small().route(20, 0, 60, 0)).toMatchObject({ length: 40, turns: [] });
    expect(new StreetNet({}).route(0, 0, 3, 4)).toMatchObject({ length: 5, from: 0, to: 0 });
  });
  it('knows where somebody is on it and how far beside it', () => {
    const r = small().route(10, 0, 100, 150), s = spotOn(r, 60, 5, 0);
    expect(s.at).toBeCloseTo(50); expect(s.off).toBeCloseTo(5); expect(pointAt(r, 50)).toEqual([60, 0, Math.PI / 2]);
  });
});

describe('the navigation', () => {
  it('counts down, finds a new way for whoever leaves it, and says when one is there', () => {
    const far = 5000, n = new Navi({ Lang: [[far, far, far + 200, far]], Quer: [[far + 100, far, far + 100, far + 200]] }, { height: () => 0 } as unknown as Ground), there: string[] = [];
    n.onArrive = (g) => there.push(g.name); n.start({ x: far + 100, z: far + 150, name: 'Ziel' }, far, far);
    const stand = (x: number, z: number, s = 0.2) => { for (let t = 0; t < s; t += 0.05) n.update(0.05, far + x, far + z); };
    stand(60, 3); expect(n.hint(Math.PI / 2)).toMatchObject({ turn: { way: 'right', name: 'Quer' } }); expect(n.hint(Math.PI / 2)!.left).toBeCloseTo(190, 0); expect(n.hint(Math.PI / 2)!.ahead).toBeCloseTo(40, 0); expect(n.group.visible).toBe(true);
    const old = n.route; stand(190, 60, 1); expect(n.route).toBe(old); stand(190, 60, 1.5); expect(n.route).not.toBe(old); expect(n.route!.p.slice(0, 2)).toEqual([far + 190, far + 60]);
    stand(100, 145); expect(there).toEqual(['Ziel']); expect(n.goal).toBeNull(); expect(n.group.visible).toBe(false); expect(n.hint(0)).toBeNull(); n.dispose();
  });
});

describe('the way through the real city', () => {
  const net = new StreetNet(plan.streets), all = [...MARKS, ...NEWS.flatMap((n) => n.places)];
  it('is tied in small pieces', () => {
    let steps = 1, longest = 0; for (let done = false; !done; steps++) { const t = performance.now(); done = net.work(1); longest = Math.max(longest, performance.now() - t); }
    console.info(`net: ${steps} pieces, the longest ${longest.toFixed(1)} ms`); expect(steps).toBeGreaterThan(2); expect(longest).toBeLessThan(60);
  });
  it('leads from the gate to every place, over streets for most of it, and never by a wild detour', () => {
    let most = 0;
    for (const m of all) {
      const straight = Math.hypot(m.x + 23, m.z - 296), t = performance.now(), r = net.route(-23, 296, m.x, m.z); let ms = performance.now() - t;
      // something else may have had the processor for a moment: a slow one is measured again, and its best time counts
      for (let i = 0; i < 5 && ms >= 60; i++) { const again = performance.now(); net.route(-23, 296, m.x, m.z); ms = Math.min(ms, performance.now() - again); } most = Math.max(most, ms);
      expect(r.p.slice(-2), m.id).toEqual([m.x, m.z]); expect(r.p.every(Number.isFinite), m.id).toBe(true);
      if (straight < 200) continue;
      expect(r.length / straight, m.id).toBeLessThan(2); expect((r.ends[r.to] - r.ends[r.from]) / r.length, m.id).toBeGreaterThan(0.6);
      for (const u of r.turns) expect(u.at, m.id).toBeLessThan(r.length);
    }
    console.info(`slowest route ${most.toFixed(1)} ms`);
    expect(most).toBeLessThan(60);
  });
});

const EAST = Math.PI / 2, all = <T>(g: Generator<void, T>): T => { for (;;) { const r = g.next(); if (r.done) return r.value; } };
describe('the way for whoever drives', () => {
  // a block of four streets; the upper one only leads east, and a path cuts through the middle of it
  const block = { Oben: [[0, 0, 200, 0]], Rechts: [[200, 0, 200, 100]], Unten: [[200, 100, 0, 100]], Links: [[0, 100, 0, 0]], Weg: [[100, 0, 100, 100]] }, net = (rules = 'RBBBF') => new StreetNet(block, rules);
  const way = (n: StreetNet, x: number, z: number, tx: number, tz: number, heading = EAST) => all(n.drive(x, z, tx, tz, heading));
  it('follows a one-way street and goes round the block against it; whoever walks does not', () => {
    expect(way(net(), 20, 0, 180, 0).length).toBeCloseTo(160); expect(way(net(), 180, 0, 20, 0).length).toBeCloseTo(20 + 100 + 200 + 100 + 20);
    expect(way(net('GBBBF'), 20, 0, 180, 0, -EAST).length).toBeCloseTo(440); expect(net().route(180, 0, 20, 0).length).toBeCloseTo(160);
  });
  it('leaves the paths and places of silence to those who walk', () => {
    expect(way(net('BBBBF'), 90, 0, 100, 90).p.slice(-4)).toEqual([100, 100, 100, 90]); expect(net().route(90, 0, 100, 80).length).toBeCloseTo(90);
    expect(way(new StreetNet(block, 'BBBBF', (x, z) => x > 190 && z > 40 && z < 60), 180, 0, 180, 100, -EAST).length).toBeCloseTo(180 + 100 + 180);
  });
  it('does not turn round in the middle of a street, but at the next junction', () => {
    const cross = new StreetNet({ Lang: [[0, 0, 300, 0]], Quer: [[200, 0, 200, 100]] }), r = way(cross, 100, 0, 20, 0);
    expect(r.length).toBeCloseTo(100 + 180); expect(r.turns).toMatchObject([{ way: 'back', name: 'Lang' }]); expect(way(cross, 100, 0, 20, 0, -EAST).length).toBeCloseTo(80);
  });
  it('breaks a rule rather than to know no way', () => {
    // a dead end, the wrong end of a one-way street, and a goal behind a path
    expect(way(new StreetNet({ Lang: [[0, 0, 300, 0]] }), 100, 0, 20, 0).length).toBeCloseTo(80); expect(way(new StreetNet({ Lang: [[0, 0, 300, 0]] }, 'R'), 100, 0, 20, 0, -EAST).length).toBeCloseTo(80);
    expect(way(new StreetNet({ A: [[0, 0, 100, 0]], Weg: [[100, 0, 100, 80]], B: [[100, 80, 200, 80]] }, 'BFB'), 10, 0, 190, 80).length).toBeCloseTo(90 + 80 + 90);
  });
  it('changes when somebody gets in or out, and for whoever drives back on it', () => {
    const o = 5000, far = Object.fromEntries(Object.entries(block).map(([k, l]) => [k, l.map((p) => p.map((v) => v + o))])); let heading: number | null = null;
    const n = new Navi(far, { height: () => 0 } as unknown as Ground, 'RBBBF', { heading: () => heading, roads: () => null }), stand = (x: number, z: number, s = 0.2) => { for (let t = 0; t < s; t += 0.05) n.update(0.05, o + x, o + z); };
    n.start({ x: o + 20, z: o, name: 'Ziel' }, o + 180, o); expect(n.route!.length).toBeCloseTo(160);
    heading = EAST; stand(180, 0); expect(n.route!.length).toBeCloseTo(440); expect(n.hint(EAST)!.left).toBeCloseTo(440);
    stand(200, 60); const old = n.route; stand(200, 20, 1); expect(n.route).toBe(old); heading = Math.PI; stand(200, 20, 1.5); expect(n.route).not.toBe(old);
    heading = null; stand(180, 0); expect(n.route!.length).toBeCloseTo(160);
    // begun at the wheel it is there with the next picture
    heading = EAST; n.start({ x: o + 20, z: o, name: 'Ziel' }, o + 180, o); stand(180, 0, 0.05); expect(n.route!.length).toBeCloseTo(440); n.dispose();
  });
  it('lays its signs into the lane that leads there, and to the right of the middle where none is known', () => {
    const o = 5000, line = (z: number, from: number, to: number) => { const p: number[] = []; for (let x = from; x !== to; x += Math.sign(to - from) * 2) p.push(o + x, o + z); return Float32Array.from(p); }, tracks = [{ p: line(9, 0, 200) }, { p: line(-3, 200, 0) }], net = new Map<number, number[]>();
    tracks.forEach(({ p }, i) => { for (let k = 0; k < p.length; k += 2) { const c = square(p[k], p[k + 1]); net.set(c, [...net.get(c) ?? [], i * 4096 + k / 2]); } });
    let roads: Roads | null = null; const n = new Navi({ Lang: [[o, o, o + 200, o]] }, { height: () => 0 } as unknown as Ground, 'B', { heading: () => EAST, roads: () => roads }), signs = () => { n.update(0.05, o + 20, o + 2); return Array.from({ length: 10 }, (_, i) => n.group.instanceMatrix.array[i * 16 + 14] - o); };
    n.start({ x: o + 180, z: o, name: 'Ziel' }, o + 20, o + 2); for (const z of signs()) expect(z).toBeCloseTo(1.95, 1);
    roads = { tracks, net } as unknown as Roads; for (const z of signs()) expect(z).toBeCloseTo(9, 1); n.dispose();
  });
});

describe('driving through the real city', () => {
  const net = new StreetNet(plan.streets, plan.rules, calm), { x0, z0, x1, z1 } = plan.area; net.work(Infinity);
  /** every piece of a street as the plan has it, with its rule, by the square of 50 metres that its middle lies in */
  const near = new Map<string, { a: number[]; b: number[]; rule: string }[]>(); let piece = 0;
  for (const l of Object.values(plan.streets).flat()) { const rule = plan.rules[piece++]; for (let i = 2; i < l.length; i += 2) { const a = l.slice(i - 2, i), b = l.slice(i, i + 2), n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 40); for (let k = 0; k <= n; k++) { const q = `${Math.floor((a[0] + ((b[0] - a[0]) * k) / n) / 50)},${Math.floor((a[1] + ((b[1] - a[1]) * k) / n) / 50)}`; near.set(q, [...near.get(q) ?? [], { a, b, rule }]); } } }
  /** metres of a route that nobody may drive, asked of the plan itself and not of the net */
  const wrong = (r: Route, log?: string[]) => {
    let sum = 0;
    for (let i = r.from + 1; i <= r.to; i++) {
      const ax = r.p[i * 2 - 2], az = r.p[i * 2 - 1], bx = r.p[i * 2], bz = r.p[i * 2 + 1], x = (ax + bx) / 2, z = (az + bz) / 2, long = Math.hypot(bx - ax, bz - az); if (long < 3) continue;
      const on = [-1, 0, 1].flatMap((u) => [-1, 0, 1].flatMap((v) => near.get(`${Math.floor(x / 50) + u},${Math.floor(z / 50) + v}`) ?? [])).filter(({ a, b }) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), u = ((x - a[0]) * dx + (z - a[1]) * dz) / l; return u > -0.1 && u < l + 0.1 && Math.abs((x - a[0]) * dz - (z - a[1]) * dx) / l < 0.05 && Math.abs((bx - ax) * dx + (bz - az) * dz) / l / long > 0.999; });
      const bad = on.length && !on.some(({ a, b, rule }) => { const d = (bx - ax) * (b[0] - a[0]) + (bz - az) * (b[1] - a[1]); return rule === 'B' || rule === 'R' && d > 0 || rule === 'G' && d < 0; });
      if (bad || calm(x, z)) { sum += long; log?.push(`${on.map((o) => o.rule).join('')} ${long.toFixed(0)} m at ${x.toFixed(0)},${z.toFixed(0)}`); }
    }
    return sum;
  };
  /** whether the goal can be reached at all without breaking a rule, asked without any thought of the shortest way; turning round is not looked at */
  const legal = (x: number, z: number, tx: number, tz: number, heading: number) => {
    interface Foot { a: number; b: number; d: number }
    const { next, nearest, feet, driven, around } = net as unknown as { next: { to: number; no: boolean }[][]; nearest(x: number, z: number, only: boolean, h?: number): Foot; feet(l: Iterable<number>, x: number, z: number): Foot[]; driven(l: Iterable<number>, only: boolean): Iterable<number>; around(x: number, z: number, r: number): Set<number> };
    const s = nearest.call(net, x, z, true, heading), t = nearest.call(net, tx, tz, true), doors = t.d > 25 ? feet.call(net, driven.call(net, around.call(net, tx, tz, t.d * 1.6), true), tx, tz).filter((f) => f.d <= t.d * 1.6) : [t], may = (a: number, b: number) => next[a].some((e) => e.to === b && !e.no);
    const seen = new Set<number>(), todo = [...(may(s.a, s.b) ? [s.b] : []), ...(may(s.b, s.a) ? [s.a] : [])]; while (todo.length) { const n = todo.pop()!; if (seen.has(n)) continue; seen.add(n); for (const e of next[n]) if (!e.no) todo.push(e.to); }
    return doors.some((f) => (seen.has(f.a) && may(f.a, f.b)) || (seen.has(f.b) && may(f.b, f.a)));
  };
  it('knows a rule for every piece of a street', () => { expect(plan.rules).toMatch(/^[BRGF]+$/); expect(plan.rules).toHaveLength(Object.values(plan.streets).flat().length); });
  it('drives the way of the traffic at the Victory Column: round it with the column on the left', () => { const r = all(net.drive(-1770, 540, -1650, 600, 0)); expect(r.length).toBeGreaterThan(0); expect(wrong(r)).toBe(0); });
  it('leads from anywhere to anywhere, keeps the rules wherever that is possible, and in small pieces', () => {
    let seed = 7; const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647, N = 400;
    let broken = 0, unlike = 0, most = 0, whole = 0, walked = 0, spins = 0; const why: string[] = [];
    for (let i = 0; i < N; i++) {
      const [x, z, tx, tz] = [x0 + (x1 - x0) * random(), z0 + (z1 - z0) * random(), x0 + (x1 - x0) * random(), z0 + (z1 - z0) * random()], heading = random() * 2 * Math.PI, job = net.drive(x, z, tx, tz, heading); let r: Route, sum = 0;
      for (;;) { const t = performance.now(), s = job.next(), took = performance.now() - t; sum += took; most = Math.max(most, took); if (s.done) { r = s.value; break; } }
      whole = Math.max(whole, sum); const t = performance.now(), foot = net.route(x, z, tx, tz); walked = Math.max(walked, performance.now() - t);
      expect(r.p.slice(0, 2)).toEqual([x, z]); expect(r.p.slice(-2)).toEqual([tx, tz]); expect(r.p.every(Number.isFinite)).toBe(true); expect(r.length).toBeGreaterThanOrEqual(Math.hypot(tx - x, tz - z) - 0.01); expect(r.length).toBeCloseTo(r.ends[r.ends.length - 1]);
      const log: string[] = [], w = wrong(r, log); if (w > 0) { broken++; expect(legal(x, z, tx, tz, heading), log.join()).toBe(false); why.push(`${w.toFixed(0)} m: ${x.toFixed(0)},${z.toFixed(0)} -> ${tx.toFixed(0)},${tz.toFixed(0)}: ${log.join('; ')}`); } if (wrong(foot) > 0) unlike++;
      const q = r.ends.flatMap((e, k) => (k && e - r.ends[k - 1] < 0.01 ? [] : [`${r.p[k * 2]},${r.p[k * 2 + 1]}`])); if (q.some((c, k) => k > 1 && c === q[k - 2])) spins++;
    }
    // most of the shortest ways on foot are forbidden for a car somewhere, and only a place that is cut off for cars makes one break a rule
    expect(unlike).toBeGreaterThan(N / 2); expect(broken).toBeLessThan(N * 0.05);
    console.info(`${N} ways: ${broken} by car break a rule (on foot ${unlike}), ${spins} turn round; the longest piece ${most.toFixed(1)} ms, the longest search ${whole.toFixed(1)} ms, on foot ${walked.toFixed(1)} ms\n${why.join('\n')}`);
  });
});
