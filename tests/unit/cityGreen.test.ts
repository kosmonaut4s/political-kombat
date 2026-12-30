import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { beforeAll, describe, expect, it } from 'vitest';
import { ARENAS } from '@/world/city/arenas';
import { readCity } from '@/world/city/City';
import { SURF } from '@/world/city/format';
import { placesIn } from '@/world/city/places';
import { CHUNK, type Chunk, keyOf, type Solid } from '@/world/core/chunk';
import { Ground } from '@/world/core/Ground';
import { createMover, move } from '@/world/core/mover';
import { RIVALS } from '@/world/fight/rivalList';
import { toMemorial } from '@/world/view/city/BuildingsShape';
import { patchesOf } from '@/world/view/city/PropsGrass';
import { lawnOf, tubsNear } from '@/world/view/city/PropsGreen';
import { EACH, type Things, thingsOf } from '@/world/view/city/PropsNear';
import { FRAMES, frameOf, leaves, season, skeleton } from '@/world/view/city/PropsTreesShape';

const DIR = 'public/assets/world/', chunks = new Map<string, Chunk>(), things = new Map<string, Things>();
const list = JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as { chunks: Record<string, string> };
beforeAll(() => { for (const [key, file] of Object.entries(list.chunks)) { const c = readCity(new Uint8Array(gunzipSync(readFileSync(DIR + file))).buffer, placesIn); chunks.set(key, c); things.set(key, thingsOf(c)); } });
const each = (kind: 'bush' | 'planter' | 'tree', f: (at: Float32Array, c: Chunk) => void) => { for (const [key, t] of things) for (let i = 0; i < t[kind].length; i += EACH) f(t[kind].subarray(i, i + EACH), chunks.get(key)!); };
const ground = (c: Chunk, plane: number, x: number, z: number) => c.city!.a.surf[(plane * SURF + Math.round((z - c.cz * CHUNK) * 2)) * SURF + Math.round((x - c.cx * CHUNK) * 2)];

describe('crowns', () => {
  it('stay within the ball that cars fly around, and no two kinds are alike', () => {
    const seen = new Set<string>();
    for (const id of FRAMES) { const { bunches, limbs } = skeleton(id); expect(bunches.length).toBeGreaterThan(10); for (const { at } of bunches) expect(at.length(), id).toBeLessThan(1); for (const line of limbs) for (const [p] of line) expect(Math.hypot(p.x, p.z), id).toBeLessThan(1); seen.add(JSON.stringify(bunches)); }
    expect(seen.size).toBe(FRAMES.length);
  });
  it('keep leaves on every side with a third of them', () => {
    const s = skeleton('broad'), at = leaves(s, 640, 230).attributes.position, sides = new Set<number>();
    for (let i = 0; i < at.count; i += 4) sides.add(Math.floor(((Math.atan2(at.getZ(i), at.getX(i)) + Math.PI) / 6.2832) * 8) * 2 + (at.getY(i) > 0.5 ? 1 : 0));
    expect(sides.size).toBeGreaterThanOrEqual(16);
  });
  it('are chosen by the shape and the kind; those with a chain of lamps have the one it is made for', () => {
    expect([0, 0.25, 1, 1.25, 2, 2.25, 3, 3.25, 4, 4.25, 5, 5.25].map(frameOf)).toEqual(['broad', 'gnarled', 'broad', 'gnarled', 'broad', 'airy', 'needle', 'needle', 'mound', 'spray', 'spray', 'mound']);
    const kinds = new Set<string>(); each('tree', (t) => { kinds.add(frameOf(t[6])); if (t[7] === 1 || t[7] === 2) expect(frameOf(t[6]) === 'broad' || frameOf(t[6]) === 'needle').toBe(true); }); expect(kinds.size).toBe(4);
  });
  it('know every month', () => { for (let m = 0; m < 12; m++) { const s = season(m); expect(s.autumn).toBeGreaterThanOrEqual(0); expect(s.fresh).toBeLessThanOrEqual(1); } });
});

describe('bushes', () => {
  it('grow on lawns and in tubs, never on a road, in water, on a stage or in front of an opponent', () => {
    let n = 0, wrong = 0;
    each('bush', ([x, y, z, , h, r], c) => {
      n++; if (![x, y, z, h, r].every(Number.isFinite) || ground(c, 0, x, z) > 123 || ground(c, 2, x, z) > 117 || ARENAS.some((a) => Math.hypot(a.x - x, a.z - z) < 12) || RIVALS.some((a) => Math.hypot(a.x - x, a.z - z) < 2.4)) wrong++;
    });
    expect(wrong).toBe(0); expect(n).toBeGreaterThan(300);
  });
  it('leave the memorial alone, and nothing shines near it', () => { each('bush', ([x, , z]) => { expect(toMemorial(x, z)).toBeGreaterThan(6); }); each('planter', ([x, , z]) => { expect(toMemorial(x, z)).toBeGreaterThan(75); }); });
  it('do not stand in the trunk of a tree', () => { let within = 0; for (const t of things.values()) for (let i = 0; i < t.bush.length; i += EACH) for (let k = 0; k < t.tree.length; k += EACH) if (Math.hypot(t.bush[i] - t.tree[k], t.bush[i + 2] - t.tree[k + 2]) < 0.6) within++; expect(within).toBe(0); });
});

describe('grass', () => {
  it('has blades only where a lawn is, and stands on the ground', () => {
    let wrong = 0; for (const c of chunks.values()) {
      const lawn = lawnOf(c), { surf } = c.city!.a, n = SURF * SURF; for (let k = 0; k < n; k += 7) if (lawn[k * 2] > 128 && !(surf[k] < 128 && surf[n + k] > 128 && surf[2 * n + k] < 128)) wrong++;
      const p = patchesOf(c, lawn); for (let i = 0; i < p.length; i += 6) if (keyOf(Math.floor(p[i] / CHUNK), Math.floor(p[i + 1] / CHUNK)) !== keyOf(c.cx, c.cz) || Math.abs(p[i + 2] - c.heights[((p[i + 1] - c.cz * CHUNK) / 5) * 51 + (p[i] - c.cx * CHUNK) / 5]) > 0.001) wrong++;
    }
    expect(wrong).toBe(0);
  });
});

it('nobody walks through a tub with plants, from whatever side', () => {
  let n = 0;
  each('planter', (t, c) => {
    if (n++ % 40) return; const g = new Ground(), out: Solid[] = []; g.add(c); tubsNear(t, t[0], t[2], 1, out); expect(out).toHaveLength(1); g.moving = out;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 6.283, x = t[0] + Math.sin(a) * 1.4, z = t[2] + Math.cos(a) * 1.4, m = createMover(x, g.height(x, z)!, z); let least = Infinity;
      for (let i = 0; i < 90; i++) { move(m, { x: -Math.sin(a), z: -Math.cos(a), run: true, jump: false }, g); least = Math.min(least, Math.hypot(m.x - t[0], m.z - t[2])); }
      expect(least, `${t[0]} ${t[2]} ${k}`).toBeGreaterThan(0.5);
    }
  });
  expect(n).toBeGreaterThan(500);
});
