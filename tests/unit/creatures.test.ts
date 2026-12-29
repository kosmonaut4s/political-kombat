import { describe, expect, it } from 'vitest';
import { Ghosts, packRows, PIGEON, ROBOT, type Row, unpackRows } from '@/world/online/creatures';
import { readCity } from '@/world/online/cityNet';
import { Fox } from '@/world/view/city/LifeFox';
import { Flocks } from '@/world/view/city/LifePigeons';
import { Robots } from '@/world/view/city/LifeRobots';

const flat = { height: () => 1, free: () => true, green: () => true };
const row = (r: Partial<Row>): Row => ({ kind: PIGEON, id: 1, turn: 0, busy: false, up: false, x: 0, y: 1, z: 0, yaw: 0, a: 0, b: 0, c: 0, ...r });
describe('creatures of the other players', () => {
  it('fit into messages the server takes', () => {
    const r = row({ kind: ROBOT, id: 54321, turn: 9, busy: true, x: 12.5, z: -7.25, y: 2.5, yaw: 1, a: 1, b: 0.3 }), [p] = unpackRows(packRows([r], 10, 0)[0], 10, 0);
    expect(p).toMatchObject({ kind: ROBOT, id: 54321, turn: 9, busy: true, x: 12.5, z: -7.25, y: 2.5, a: 1 }); expect(p.yaw).toBeCloseTo(1, 1); expect(p.b).toBeCloseTo(0.3, 1);
    const all = packRows(Array.from({ length: 60 }, () => r), 0, 0); expect(all).toHaveLength(2); for (const a of all) expect(a.length).toBeLessThanOrEqual(900);
    for (const bad of ['', '%', 'AAAA', 'x']) expect(unpackRows(bad, 0, 0)).toEqual([]);
  });
  it('glide to where they were heard, and go when nobody speaks of them any more', () => {
    const g = new Ghosts(); let most = 0; for (let i = 0; i < 60; i++) { if (i % 6 === 0) g.hear(2, [row({ x: i / 30 })]); const was = [...g.all.values()][0].x; g.update(1 / 30); most = Math.max(most, Math.abs([...g.all.values()][0].x - was)); }
    expect(most).toBeLessThan(0.07); expect([...g.all.values()][0].x).toBeGreaterThan(1.5); for (let i = 0; i < 60; i++) g.update(1 / 30); expect(g.all.size).toBe(0);
  });
  it('a robot goes over to the player who speaks to it, and is nowhere twice', () => {
    const a = new Robots(1, 1), b = new Robots(1, 2), ga = new Ghosts(), gb = new Ghosts(), rows = (r: Robots) => r.all.filter((o) => o.there).map((o) => row({ kind: ROBOT, id: o.id, turn: o.turn, busy: r.busy(o), x: o.x, y: o.y, z: o.z, yaw: o.yaw }));
    a.others = b.others = [{ x: 0, z: 0 }];
    const go = (n: number) => { for (let i = 0; i < n; i++) { if (i % 6 === 0) { gb.hear(1, rows(a)); ga.hear(2, rows(b)); } ga.update(1 / 30); gb.update(1 / 30); a.hear(ga.all.values()); b.hear(gb.all.values()); a.update(1 / 30, flat, 0, 0); b.update(1 / 30, flat, 1, 0); } };
    a.update(1 / 30, flat, 0, 0); const [robot] = a.all; go(30); expect(b.seen.map((r) => r.id)).toContain(robot.id); const total = b.seen.filter((r) => r.there).length; expect(a.seen.filter((r) => r.there)).toHaveLength(total);
    const far = [...b.far.values()].find((r) => r.id === robot.id)!; b.talk(far); go(30);
    expect(b.all.some((r) => r.id === robot.id)).toBe(true); expect(a.all.some((r) => r.id === robot.id)).toBe(false); expect(a.far.get(robot.id)!.stare).toBe(Infinity); expect(new Set(a.seen.map((r) => r.id)).size).toBe(a.seen.length); expect(a.nearest(far.x, far.z, 3)?.id).not.toBe(robot.id);
  });
  it('make room: whoever sees those of somebody else needs none of their own', () => {
    const f = new Flocks(2, 10); f.theirs = 2; f.update(0.1, flat, 0, 0); expect(f.flocks.some((o) => o.there)).toBe(false); f.theirs = 0; f.update(0.1, flat, 0, 0); expect(f.flocks.every((o) => o.there)).toBe(true);
    // somebody else can frighten them as well
    const [o] = f.flocks; f.others = [{ x: o.x, z: o.z }]; f.update(0.1, flat, 0, 0); expect(o.air).toBeGreaterThanOrEqual(0);
    const fox = new Fox(); fox.theirs = true; for (let i = 0; i < 100; i++) fox.update(0.1, flat, 0, 0); expect(fox.seen).toBe(0);
  });
  it('messages about vehicles are only believed when they are right', () => {
    expect(readCity('{"t":"kerb","all":[[1,2,3],[3,1,2,4,5,6,1]]}')).toMatchObject({ t: 'kerb', all: [{ kind: 'scooter', x: 2, z: 3, at: null }, { kind: 'moto', x: 1, z: 2 }] });
    for (const bad of ['[[9,1,2]]', '[[1,2]]', '[["a",1,2]]', '7']) expect(readCity(`{"t":"kerb","all":${bad}}`)).toBeNull();
  });
});
