import { describe, expect, it } from 'vitest';
import { CELLS, CHUNK, type Chunk, fromGrid, type Solid } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { BODY, createMover, move, type Mover, SPEED, type Wish } from '@/world/core/mover';
import { TEST_START, testChunk, testHeight } from '@/world/stream/testArea';

const STILL: Wish = { x: 0, z: 0, run: false, jump: false }, go = (x: number, z: number, run = false): Wish => ({ x, z, run, jump: false }), JUMP: Wish = { ...STILL, jump: true };
const box = (x: number, z: number, w: number, d: number, top: number, base = 0): Solid => ({ ring: [x - w / 2, z - d / 2, x + w / 2, z - d / 2, x + w / 2, z + d / 2, x - w / 2, z + d / 2], base, top });
/** One chunk of the world with these things on it; beyond it there is nothing. */
function place(solids: Solid[] = [], height: (x: number, z: number) => number = () => 0): Ground {
  const n = CELLS + 1, side = CHUNK / CELLS, chunk: Chunk = { cx: 0, cz: 0, solids, things: [], heights: Float32Array.from({ length: n * n }, (_, i) => height((i % n) * side, Math.floor(i / n) * side)) }, g = new Ground();
  g.add(chunk); return g;
}
function run(g: Ground, m: Mover, w: Wish, seconds: number, each?: (m: Mover) => void): Mover { for (let i = 0; i < seconds * 60; i++) { move(m, w, g); each?.(m); } return m; }
async function area(): Promise<Ground> { const g = new Ground(); for (let x = -1; x <= 1; x++) for (let z = -1; z <= 1; z++) g.add((await testChunk(x, z))!); return g; }

describe('coordinates', () => {
  it('put a surveyed point where the plan has it: the Brandenburg Gate', () => { expect(fromGrid(389_918, 5_819_699)).toEqual({ x: -82, z: 301 }); });
});

describe('ground', () => {
  it('is as high at a point as in the data, and flat in between', () => {
    const g = place([], (x, z) => x * 0.1 + z * 0.2);
    expect(g.height(50, 100)).toBeCloseTo(25); expect(g.height(51.7, 103.1)).toBeCloseTo(25.79); expect(g.height(-1, 5)).toBeNull();
  });
  it('has no gap between two chunks', async () => {
    const g = await area();
    for (let v = -240; v < 490; v += 7.3) for (const at of [0, CHUNK]) { expect(Math.abs(g.height(at - 1e-6, v)! - g.height(at + 1e-6, v)!)).toBeLessThan(1e-3); expect(Math.abs(g.height(v, at - 1e-6)! - g.height(v, at + 1e-6)!)).toBeLessThan(1e-3); }
  });
});

describe('somebody who walks', () => {
  it('goes as fast as they should in every direction, and stands still again', () => {
    for (const w of [go(1, 0), go(1, 1), go(-3, 0.5)]) { const m = run(place(), createMover(120, 0, 120), w, 1); expect(Math.hypot(m.vx, m.vz)).toBeCloseTo(SPEED.walk); }
    const m = run(place(), createMover(50, 0, 120), go(1, 0, true), 2);
    expect(m.vx).toBeCloseTo(SPEED.run); expect(m.heading).toBeCloseTo(Math.PI / 2);
    run(place(), m, STILL, 0.5); expect(m.vx).toBe(0);
  });

  it('stops at a wall and slides along it', () => {
    const g = place([box(130, 120, 2, 40, 3)]), m = run(g, createMover(125, 0, 110), go(1, 0, true), 3);
    expect(m.x).toBeCloseTo(129 - BODY.radius, 2);
    const z = m.z; run(g, m, go(1, 1), 1); expect(m.x).toBeCloseTo(129 - BODY.radius, 2); expect(m.z - z).toBeGreaterThan(1.2);
  });

  it('gets into no wall from any side, not at a run, not in a corner, not in a yard', async () => {
    const g = await area(), bad: string[] = [];
    for (let i = 0; i < 40; i++) {
      const a = i * 2.399, m = createMover(TEST_START.x, 0, TEST_START.z);
      for (let n = 0; n < 900; n++) {
        // zigzag through everything that stands there
        const turn = a + Math.sin(n / 50 + i) * 1.6;
        move(m, { x: Math.sin(turn), z: Math.cos(turn), run: true, jump: n % 97 === i }, g);
        g.near(m.x, m.z, BODY.radius - 0.01, (s) => { if (s.top > m.y + BODY.step && s.base < m.y + BODY.height - 0.01) bad.push(`${i}/${n}: ${m.x.toFixed(2)} ${m.y.toFixed(2)} ${m.z.toFixed(2)}`); });
        if (m.y < g.height(m.x, m.z)! - 1e-3) bad.push(`${i}/${n}: below the ground`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('gets out when a wall has appeared around them', () => {
    const m = run(place([box(120, 120, 6, 6, 3)]), createMover(121, 0, 120), STILL, 0.1);
    expect(m.x).toBeCloseTo(123 + BODY.radius, 2);
  });

  it('fits through a gap that is wide enough, and not through one that is not', () => {
    const gap = (w: number) => place([box(110, 120, 10, 4, 3), box(120 + w, 120, 10, 4, 3)]), at = (w: number) => run(gap(w), createMover(115 + w / 2, 0, 125), go(0, -1), 5).z;
    expect(at(0.7)).toBeLessThan(117); expect(at(0.5)).toBeGreaterThan(122);
  });

  it('ends where the world does', async () => {
    const m = run(await area(), createMover(125, 0, 150), go(0, 1, true), 90);
    expect(m.z).toBeLessThan(500); expect(Number.isFinite(m.y)).toBe(true);
    const alone = run(place(), createMover(245, 0, 120), go(1, 1, true), 4);
    expect(alone.x).toBeLessThan(CHUNK); expect(alone.z).toBeGreaterThan(130);
  });
});

describe('up and down', () => {
  it('a jump is a metre high and ends on the ground', () => {
    let top = 0; const g = place(), m = createMover(120, 0, 120);
    move(m, JUMP, g); run(g, m, STILL, 1, (a) => { top = Math.max(top, a.y); });
    expect(top).toBeGreaterThan(0.9); expect(top).toBeLessThan(1.05); expect(m.y).toBe(0); expect(m.grounded).toBe(true);
  });
  it('steps are climbed on foot, a box is not, but with a jump', () => {
    const steps = place(Array.from({ length: 6 }, (_, i) => box(120, 118 - i * 0.6, 4, 0.6, 0.3 * (i + 1))));
    let most = 0; run(steps, createMover(120, 0, 121), go(0, -1), 3, (m) => { most = Math.max(most, m.y); }); expect(most).toBeCloseTo(1.8);
    const g = place([box(120, 116, 4, 4, 0.9)]), m = run(g, createMover(120, 0, 121), go(0, -1), 3);
    expect(m.z).toBeCloseTo(118 + BODY.radius, 2);
    move(m, { ...go(0, -1), jump: true }, g); run(g, m, go(0, -1), 0.9); expect(m.y).toBeCloseTo(0.9); expect(m.grounded).toBe(true);
  });
  it('whoever walks over an edge falls and does not hover', () => {
    const g = place([box(120, 120, 6, 6, 5)]), m = createMover(120, 5, 120);
    let y = 5, drop = 0, air = 0;
    run(g, m, go(1, 0), 4, (a) => { drop = Math.max(drop, y - a.y); y = a.y; if (!a.grounded) air++; });
    expect(m.y).toBe(0); expect(m.x).toBeGreaterThan(123);
    // five metres take three quarters of a second
    expect(drop).toBeLessThan(0.25); expect(air / 60).toBeCloseTo(0.75, 1);
  });
  it('a roof stops a jump, and nothing pushes aside whoever is below it', () => {
    const g = place([box(120, 120, 6, 6, 4, 2.1)]), m = createMover(120, 0, 120); let top = 0;
    move(m, JUMP, g); run(g, m, STILL, 1, (a) => { top = Math.max(top, a.y); });
    expect(top).toBeCloseTo(2.1 - BODY.height, 2); expect([m.x, m.y, m.z]).toEqual([120, 0, 120]);
  });
  it('a hill is climbed, a steep one is not, not even at an angle', async () => {
    const mild = run(place([], (x) => x * 0.5), createMover(100, 50, 120), go(1, 0), 3); expect(mild.y).toBeGreaterThan(52);
    const g = await area(); let top = 0;
    for (const z of [-1, -0.3, 0, 0.3, 1]) run(g, createMover(322, testHeight(322, 125), 125), { x: 1, z, run: true, jump: false }, 12, (m) => { if (Math.abs(m.z - 125) < 50) top = Math.max(top, m.y); });
    expect(top).toBeLessThan(14);
  });
  it('the same wishes lead to the same place', async () => {
    const g = await area(), way = () => { const m = createMover(125, 0, 150); for (let i = 0; i < 1200; i++) move(m, { x: Math.sin(i / 40), z: Math.cos(i / 70), run: i % 300 > 150, jump: i % 90 === 0 }, g); return m; };
    expect(way()).toEqual(way());
  });
});

describe('room for the camera', () => {
  it('ends in front of a wall and is never inside one', async () => {
    const g = place([box(120, 110, 10, 1, 4)]);
    expect(g.sweep(120, 1.5, 115, 0, 0, -1, 10, 0.25)).toBeCloseTo(115 - 110.5 - 0.25, 1);
    expect(g.sweep(120, 1.5, 115, 0, 0, 1, 4, 0.25)).toBe(4); expect(g.sweep(120, 1.5, 115, 0, -1, 0, 4, 0.25)).toBeCloseTo(1.25, 1);
    const a = await area();
    for (let i = 0; i < 4000; i++) {
      const x = 80 + (i * 7.31) % 115, z = 95 + (i * 3.77) % 105, y = a.height(x, z)! + 1.5, t = i * 2.4, dy = Math.sin(i) * 0.6, c = Math.sqrt(1 - dy * dy);
      if (!a.clear(x, y, z, 0.25)) continue;
      const d = a.sweep(x, y, z, Math.sin(t) * c, dy, Math.cos(t) * c, 4, 0.25);
      expect(a.clear(x + Math.sin(t) * c * d, y + dy * d, z + Math.cos(t) * c * d, 0.24), `${x} ${z} ${t}`).toBe(true);
    }
  });
});

describe('things', () => {
  it('are found in front of somebody, not behind their back and not from afar', async () => {
    const g = await area();
    expect(g.thing(128, 0, 143.2, Math.PI, 2)?.id).toBe('test-start'); expect(g.thing(128, 0, 143.2, 0, 2)).toBeNull(); expect(g.thing(128, 0, 147, Math.PI, 2)).toBeNull();
  });
});
