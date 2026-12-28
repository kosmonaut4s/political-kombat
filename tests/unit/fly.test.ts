import { describe, expect, it } from 'vitest';
import { CELLS, CHUNK, type Solid } from '@/world/core/chunk';
import { fly, land, standing } from '@/world/core/fly';
import { Ground } from '@/world/core/Ground';
import { BODY, createMover, move, type Mover, SPEED, type Wish } from '@/world/core/mover';

const box = (x: number, z: number, w: number, d: number, top: number, base = 0): Solid => ({ ring: [x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2], base, top });
/** One flat piece of the world, 2 m high; beyond it there is nothing. */
function place(solids: Solid[] = []): Ground { const g = new Ground(); g.add({ cx: 0, cz: 0, solids, things: [], heights: new Float32Array((CELLS + 1) ** 2).fill(2) }); return g; }
const want = (w: Partial<Wish & { up: number }>): Wish & { up: number } => ({ x: 0, z: 0, up: 0, run: false, jump: false, ...w });
const run = (g: Ground, m: Mover, w: Partial<Wish & { up: number }>, seconds: number, step: typeof fly | typeof move = fly) => { for (let i = 0; i < seconds * 60; i++) step(m, want(w), g); return m; };

describe('flying', () => {
  it('goes through a house, up and down, and hangs in the air when nothing is wanted', () => {
    const g = place([box(125, 125, 20, 20, 30)]), m = run(g, createMover(100, 2, 125), { x: 1 }, 5);
    expect(m.x).toBeGreaterThan(140); expect(m.y).toBeCloseTo(2);
    run(g, m, { up: 1 }, 3); run(g, m, {}, 1); const { y } = m; expect(y).toBeGreaterThan(25);
    run(g, m, {}, 5); expect(m.y).toBeCloseTo(y, 2);
  });
  it('ends at the ground, below the clouds and at the edge of what is loaded, however fast', () => {
    const g = place();
    expect(run(g, createMover(125, 40, 125), { up: -1, run: true, speed: 10 }, 3).y).toBe(2);
    expect(run(g, createMover(125, 40, 125), { up: 1, run: true, speed: 10 }, 5).y).toBeLessThan(500);
    for (const [x, z] of [[1, 0], [-1, 0], [0.7, 0.7], [0, -1]]) { const m = run(g, createMover(125, 40, 125), { x, z, run: true, speed: 10 }, 5); expect(g.height(m.x, m.z)).not.toBeNull(); expect(Math.min(m.x, m.z)).toBeGreaterThanOrEqual(0); expect(Math.max(m.x, m.z)).toBeLessThan(CHUNK); }
  });
  it('is over when it is switched off: onto a roof, or out of the house', () => {
    const g = place([box(125, 125, 20, 20, 30)]);
    const m = run(g, createMover(125, 60, 125), {}, 1); run(g, m, {}, 4, move); expect(m).toMatchObject({ y: 30, grounded: true });
    const n = run(g, createMover(120, 10, 125), {}, 1); run(g, n, {}, 4, move);
    expect(n).toMatchObject({ y: 2, grounded: true }); expect(n.x).toBeCloseTo(115 - BODY.radius, 1);
  });
});

describe('landing', () => {
  it('puts whoever is inside a house of several bodies on its roof, and leaves everybody else where they are', () => {
    const g = place([box(120, 125, 10, 20, 12), box(130, 125, 10, 20, 12), box(125, 125, 6, 6, 18, 11)]);
    for (const x of [116, 124.9, 125.1, 134]) { const m = createMover(x, 4, 125); land(m, g); run(g, m, {}, 1, move); expect(m.y, String(x)).toBe(x > 121 && x < 129 ? 18 : 12); }
    for (const [x, y] of [[60, 2], [60, 40], [125, 30]]) { const m = createMover(x, y, 125); land(m, g); expect(m.y).toBe(y); }
  });
});

describe('walking with cheats', () => {
  it('is so many times as fast and still stops at a house', () => {
    const g = place([box(200, 125, 40, 40, 30)]);
    expect(run(g, createMover(20, 2, 125), { x: 1, run: true, speed: 3 }, 1, move).vx).toBeCloseTo(SPEED.run * 3);
    expect(run(g, createMover(20, 2, 125), { x: 1, run: true, speed: 10 }, 6, move).x).toBeCloseTo(180 - BODY.radius, 1);
  });
  it('leaps onto a high roof', () => {
    const m = createMover(125, 2, 125), g = place(); let top = 0;
    move(m, want({ jump: true, leap: 5 }), g); for (let i = 0; i < 300; i++) { move(m, want({}), g); top = Math.max(top, m.y); }
    expect(top).toBeGreaterThan(24); expect(m).toMatchObject({ y: 2, grounded: true });
  });
});

describe('a place to stand', () => {
  it('is the wanted one, or the nearest beside what stands there', () => {
    const g = place([box(125, 125, 20, 20, 30), box(60, 60, 20, 20, 9, 6)]);
    expect(standing(g, 50, 200)).toEqual({ x: 50, y: 2, z: 200 }); expect(standing(g, 60, 60)).toEqual({ x: 60, y: 2, z: 60 });
    const at = standing(g, 132, 125)!; expect(at.x).toBeGreaterThan(135 + BODY.radius - 0.01); expect(at.x).toBeLessThan(136);
    expect(standing(g, 900, 900)).toBeNull();
  });
});
