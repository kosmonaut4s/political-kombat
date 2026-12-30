import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { unpack } from '@/world/city/format';
import type { Plan } from '@/world/city/source';
import { NEWS } from '@/world/city/news';
import { MARKS } from '@/world/plan/marks';
import type { Ground } from '@/world/core/Ground';
import { Navi } from '@/world/view/Navi';
import { pointAt, spotOn, StreetNet } from '@/world/plan/route';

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
      const straight = Math.hypot(m.x + 23, m.z - 296), t = performance.now(), r = net.route(-23, 296, m.x, m.z); most = Math.max(most, performance.now() - t);
      expect(r.p.slice(-2), m.id).toEqual([m.x, m.z]); expect(r.p.every(Number.isFinite), m.id).toBe(true);
      if (straight < 200) continue;
      expect(r.length / straight, m.id).toBeLessThan(2); expect((r.ends[r.to] - r.ends[r.from]) / r.length, m.id).toBeGreaterThan(0.6);
      for (const u of r.turns) expect(u.at, m.id).toBeLessThan(r.length);
    }
    console.info(`slowest route ${most.toFixed(1)} ms`);
    // generous: the machine that runs this may be busy
    expect(most).toBeLessThan(60);
  });
});
