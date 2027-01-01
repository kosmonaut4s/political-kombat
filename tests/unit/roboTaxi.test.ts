import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { Matrix4, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { lightsOf } from '@/world/view/city/RoboTaxi';
import { KIND, partsOf, shapeTaxi, unpackTaxi, WHEELS } from '@/world/view/city/RoboTaxiModel';
import { PART, rigOf, type Stand } from '@/world/view/city/RoboTaxiMoves';

const read = (name: string) => unpackTaxi(new Uint8Array(gunzipSync(readFileSync(`public/assets/taxi/${name}.bin`))).buffer), mid = read('taxi'), near = read('taxi-near'), { info } = mid, parts = partsOf(info);
const rig = rigOf(parts, (n) => info.boxes[info.plates.indexOf(n)], info.axles), still: Stand = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, bank: 0, morph: 1, lift: 0, doors: [0, 0], spin: 0, way: 1 };
const pose = (s: Partial<Stand>) => { const out = new Float32Array(parts.length * PART); rig.pose({ ...still, ...s }, out, 0); return out; };
const matrix = (out: Float32Array, i: number) => { const [a, b, c] = [0, 4, 8].map((r) => [...out.subarray(i * PART + r, i * PART + r + 4)]); return new Matrix4().set(a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3], c[0], c[1], c[2], c[3], 0, 0, 0, 1); };
/** the corners of the box of a plate where that plate is now */
const corners = (out: Float32Array, name: string) => { const [low, high] = info.boxes[info.plates.indexOf(name)], m = matrix(out, parts.indexOf(name)); return Array.from({ length: 8 }, (_, i) => new Vector3(i & 1 ? high[0] : low[0], i & 2 ? high[1] : low[1], i & 4 ? high[2] : low[2]).applyMatrix4(m)); };

describe('the robot taxi', () => {
  it('has all its corners, and every triangle lies in one plate', () => {
    for (const p of [mid, near]) for (const { rows, index, solid } of p.levels) {
      expect(index.length % 3).toBe(0); expect(solid).toBeLessThan(index.length); const n = rows.length / 11; let seen = 0;
      for (let t = 0; t < index.length; t += 3) { const [a, b, c] = index.subarray(t, t + 3); seen = Math.max(seen, a, b, c); expect(rows[a * 11 + 3] === rows[b * 11 + 3] && rows[b * 11 + 3] === rows[c * 11 + 3] && (rows[a * 11 + 4] === KIND.glass) === t >= solid).toBe(true); }
      expect(seen).toBe(n - 1);
    }
    expect(near.levels[0].index.length / 3).toBeLessThan(92000); expect(mid.levels[0].index.length / 3).toBeLessThan(33000);
  });
  it('stands on four wheels, and their outer side looks out on both sides', () => {
    const { solid } = shapeTaxi(mid, mid.levels[0], 1), { position, aWhat, aLie } = solid.attributes, out = pose({}), low = new Map<string, number>(), outer = new Map<string, number>();
    for (let i = 0; i < position.count; i++) {
      const name = parts[aWhat.getX(i)]; if (!name.startsWith('wheel')) continue; const p = new Vector3(position.getX(i), position.getY(i), position.getZ(i)).multiplyScalar(1e-4); p.applyMatrix4(matrix(out, aWhat.getX(i))); low.set(name, Math.min(low.get(name) ?? 9, p.y));
      if (aWhat.getY(i) === KIND.line) outer.set(name, (outer.get(name) ?? 0) + Math.sign(aLie.getX(i)) * (name.endsWith('L') ? 1 : -1));
    }
    for (const w of WHEELS) { expect(Math.abs(low.get(w)!)).toBeLessThan(0.03); expect(outer.get(w)).toBeGreaterThan(0); }
  });
  it('is whole in the end: no plate is off by a hair, and nothing flashes any more', () => {
    const out = pose({}); for (const [i, name] of parts.entries()) { if (!name.startsWith('wheel')) for (const [k, v] of new Matrix4().elements.entries()) expect(matrix(out, i).elements[k]).toBeCloseTo(v, 6); expect([...out.subarray(i * PART + 12, i * PART + 16)]).toEqual([1, 0, 1, -1]); }
  });
  it('comes out of the robot plate by plate: nothing jumps, nothing digs deep into the ground, and all are home before the end', () => {
    const plates = info.plates.filter((p) => p !== 'wheel'); let was: Map<string, Vector3[]> | null = null, home = 0;
    for (let m = 0; m <= 1.0001; m += 1 / 256) {
      const out = pose({ morph: Math.min(m, 1) }), now = new Map(plates.map((p) => [p, corners(out, p)]));
      for (const p of plates) { const i = parts.indexOf(p) * PART; if (out[i + 12] > 0) for (const c of now.get(p)!) { expect(c.y).toBeGreaterThan(-0.12); if (was && out[i + 12] > 0.05) { const k = now.get(p)!.indexOf(c); expect(c.distanceTo(was.get(p)![k])).toBeLessThan(0.2); } } }
      const done = plates.filter((p) => out[parts.indexOf(p) * PART + 14] >= 1).length; expect(done).toBeGreaterThanOrEqual(home); home = done; if (m < 0.1) expect(done).toBe(0); if (m > 0.97) expect(done).toBe(plates.length); was = now;
    }
  });
  it('lays its wheels flat to fly, and opens one door upwards', () => {
    const fly = matrix(pose({ lift: 1 }), parts.indexOf('wheelFL')), down = new Vector3(1, 0, 0).transformDirection(fly); expect(down.y).toBeCloseTo(-1); const right = new Vector3(-1, 0, 0).transformDirection(matrix(pose({ lift: 1 }), parts.indexOf('wheelBR'))); expect(right.y).toBeCloseTo(-1);
    const shut = corners(pose({}), 'doorL'), open = corners(pose({ doors: [1, 0] }), 'doorL'); expect(Math.max(...open.map((c) => c.y))).toBeGreaterThan(Math.max(...shut.map((c) => c.y)) + 0.6); expect(corners(pose({ doors: [1, 0] }), 'doorR').map((c) => c.y)).toEqual(corners(pose({}), 'doorR').map((c) => c.y));
  });
  it('keeps its sparks apart from the light that is always there', () => {
    const { geometry: g, calm } = lightsOf(parts, info), { aWhat } = g.attributes; for (let i = 0; i < g.index!.count; i++) expect(aWhat.getY(g.index!.getX(i)) === 7).toBe(i >= calm);
  });
});
