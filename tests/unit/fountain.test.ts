import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { readCity } from '@/world/city/City';
import { BASIN, blocks, FLOWERS, FOUNTAIN_Y, rim, SHELLS } from '@/world/city/fountain';
import { FOUNTAIN } from '@/world/city/life';
import { placesIn } from '@/world/city/places';
import { keyOf } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { createMover, floor, move } from '@/world/core/mover';
import { Routes } from '@/world/people/routes';
import { landing, streams } from '@/world/view/city/FountainWater';

const DIR = 'public/assets/world/', { chunks } = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> }, ground = new Ground(), routes = new Routes(), { x: X, z: Z } = FOUNTAIN;
for (const cx of [8, 9, 10]) for (const cz of [-3, -2, -1]) { const k = keyOf(cx, cz); if (chunks[k]) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + chunks[k]))).buffer, placesIn); ground.add(c); routes.add(c); } }

describe('the fountain on Alexanderplatz', () => {
  it('has seventeen shells in a spiral, each below the one before', () => {
    expect(SHELLS).toHaveLength(17); expect(FLOWERS).toHaveLength(6); expect(SHELLS[0][3]).toBe(6.2);
    SHELLS.forEach(([form, r, , y, size], i) => { if (i) expect(y).toBeLessThan(SHELLS[i - 1][3]); expect(y - 0.5 * size).toBeGreaterThan(BASIN.wInner); for (const p of rim(form, size)) expect(r + Math.hypot(p.x, p.z), `shell ${i}`).toBeLessThan(BASIN.inner + 0.3); });
  });
  it('lets all its water come down in water', () => {
    const all = streams(); expect(all.length).toBeGreaterThan(250); expect(all.length).toBeLessThan(600);
    for (const s of all) {
      const [x, y, z] = landing(s), r = Math.hypot(x, z); expect(y).toBeLessThan(s.y + 0.4);
      if (s.into === 'inner') { expect(r).toBeLessThan(BASIN.inner - 0.24); expect(y).toBeCloseTo(BASIN.wInner, 0); } else if (s.into === 'outer') { expect(r).toBeGreaterThan(BASIN.inner); expect(r).toBeLessThan(BASIN.pool); expect(y).toBeCloseTo(BASIN.wPool, 0); }
    }
    expect(all.filter((s) => s.kind === 'flower')).toHaveLength(18); expect(all.filter((s) => s.into === 'shell').length).toBeGreaterThan(60);
    // the water of every shell reaches something, and each of them spills
    for (const [, r, a, y] of SHELLS) { const t = (a * Math.PI) / 180; expect(all.filter((s) => Math.abs(s.y - y) < 0.05 && Math.hypot(s.x - r * Math.cos(t), s.z - r * Math.sin(t)) < 1.8).length).toBeGreaterThan(9); }
  });
  it('stands on the square as high as it is drawn, with its floor above the paving everywhere', () => {
    expect(Math.abs(ground.height(X, Z)! - FOUNTAIN_Y)).toBeLessThan(0.1);
    for (let i = 0; i < 64; i++) for (const r of [2, 5, 7, 9, BASIN.pool]) expect(ground.height(X + r * Math.cos(i / 10), Z + r * Math.sin(i / 10))!).toBeLessThan(FOUNTAIN_Y + BASIN.yPool);
    expect(blocks()).toHaveLength(5 + 6 + 2 * 17);
  });
  it('can be sat on, waded in and climbed from shell to shell up to the star', () => {
    const at = (r: number, a: number, y: number) => floor(ground, X + r * Math.cos(a), FOUNTAIN_Y + y, Z + r * Math.sin(a))! - FOUNTAIN_Y;
    for (let a = 0.1; a < 6.2; a += 0.35) { expect(at(10.35, a, 0.5)).toBeCloseTo(BASIN.ySeat); expect(at(8, a, 0.7)).toBeCloseTo(BASIN.yPool); expect(at(5.4, a, 1.8)).toBeCloseTo(BASIN.yInner); }
    const m = createMover(X, FOUNTAIN_Y + 1.8, Z + 8, Math.PI); for (let i = 0; i < 60; i++) move(m, { x: 0, z: 0, run: false, jump: false }, ground); expect(m.y).toBeCloseTo(FOUNTAIN_Y + BASIN.yPool);
    for (let i = 0; i < 120; i++) move(m, { x: 0, z: -1, run: true, jump: false }, ground); expect(Math.hypot(m.x - X, m.z - Z)).toBeGreaterThan(BASIN.inner); // the band is a wall for whoever does not jump
    const steps = [BASIN.yRim, ...[...SHELLS].reverse().map((s) => s[3])]; steps.forEach((y, i) => { if (i) expect(y - steps[i - 1]).toBeLessThan(0.95); });
  });
  it('is climbed by somebody who runs and jumps, from the paving to the star', () => {
    // the inner shells have others above their middle: there one keeps to the outside
    const spots: [number, number, number][] = [[10.35, 100, BASIN.ySeat], [8, 100, BASIN.yPool], [BASIN.inner + 0.35, FLOWERS[0], 0.95], [BASIN.inner - 0.1, FLOWERS[0], BASIN.yRim], [BASIN.inner - 0.1, 150, BASIN.yRim], [BASIN.inner - 0.1, 197, BASIN.yRim], ...[...SHELLS].reverse().map(([, r, a, y]): [number, number, number] => [r < 2 && y < 6 ? r + 0.45 : r, a, y])], m = createMover(X - 4, FOUNTAIN_Y, Z + 13, Math.PI), got: string[] = [];
    for (const [r, a, y] of spots) {
      const t = (a * Math.PI) / 180, tx = X + r * Math.cos(t), tz = Z + r * Math.sin(t); let there = false;
      for (let i = 0; i < 900 && !there; i++) {
        // runs at it, and jumps at the edge or where it is stopped
        const dx = tx - m.x, dz = tz - m.z, d = Math.hypot(dx, dz), u = dx / (d || 1), v = dz / (d || 1), low = m.y < FOUNTAIN_Y + y - 0.05, edge = floor(ground, m.x + u * 0.3, m.y, m.z + v * 0.3)! < m.y - 0.5;
        there = m.grounded && d < 0.5 && !low; move(m, { x: d > 0.15 ? u : 0, z: d > 0.15 ? v : 0, run: d > 1.2, jump: m.grounded && low && (edge || i % 40 === 39) }, ground);
      }
      if (!there) { got.push(`${r} ${a}: ${(m.y - FOUNTAIN_Y).toFixed(2)} instead of ${y}`); break; }
    }
    expect(got).toEqual([]); expect(m.y - FOUNTAIN_Y).toBeCloseTo(SHELLS[0][3], 1);
  });
  it('is walked around by everybody', () => {
    routes.spare = 99;
    for (let a = 0; a < 6.28; a += 0.2) for (const r of [0, 3, 7, 9.5, 11]) expect(routes.read('hard', X + r * Math.cos(a), Z + r * Math.sin(a)), `${r} ${a}`).toBeLessThan(0.45);
    expect(routes.read('hard', X + 14, Z)).toBeGreaterThan(1);
  });
  it('is as large in the model from Blender as in this plan', () => {
    const b = readFileSync('public/assets/fountain/fountain.glb'), doc = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { translation: number[]; scale: number[] }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[]; accessors: { min: number[]; max: number[] }[] };
    const [{ translation: t, scale: k }] = doc.nodes, a = doc.meshes[0].primitives[0].attributes, { min, max } = doc.accessors[a.POSITION], real = (v: number[], i: number) => t[i] + (k[i] * v[i]) / 32767;
    expect(Object.keys(a).sort()).toEqual(['COLOR_0', 'NORMAL', 'POSITION', 'TEXCOORD_0', 'TEXCOORD_1']); expect(real(max, 0)).toBeCloseTo(BASIN.step, 2); expect(real(min, 2)).toBeCloseTo(-BASIN.step, 2); expect(real(max, 1)).toBeCloseTo(SHELLS[0][3], 2);
  });
});
