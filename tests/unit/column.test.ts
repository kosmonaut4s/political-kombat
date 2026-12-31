import { DataTexture, Vector4 } from 'three';
import { describe, expect, it } from 'vitest';
import { COLUMN_PLAN } from '@/world/city/places';
import { HIGH, victoryColumn, WALL } from '@/world/view/city/LandmarksColumn';
import { changeArt, type ColumnArt, FRIEZE, frieze, GLASS, relief } from '@/world/view/city/LandmarksColumnArt';
import { acts, ROUND } from '@/world/view/city/LandmarksColumnLook';

describe('the Victory Column', () => {
  it.each([[true, 60000], [false, 15000]])('stays within its size and its triangles (fine: %s)', (fine, most) => {
    const g = victoryColumn(fine), { position, normal, uv } = g.attributes, [[a], [b, c]] = COLUMN_PLAN.base; let top = 0, out = -9;
    expect(g.index!.count / 3).toBeLessThan(most);
    for (const l of [position, normal, uv]) expect((l.array as Float32Array).every(Number.isFinite)).toBe(true);
    for (let i = 0; i < position.count; i++) {
      const x = Math.abs(position.getX(i)), y = position.getY(i), z = Math.abs(position.getZ(i)); top = Math.max(top, y);
      // whoever walks against it stops at the plan, so no stone may stand further out than a hand
      if (y < 9) out = Math.max(out, Math.min(...[[a, a], [b, c], [c, b]].map(([w, d]) => Math.max(x - w, z - d))));
    }
    expect(out).toBeLessThan(0.3); expect(top).toBeGreaterThan(66); expect(top).toBeLessThan(68.5);
    expect(WALL.foot + GLASS.high).toBeLessThan(HIGH.ceiling); expect(HIGH.drum + 4 * HIGH.each).toBeCloseTo(HIGH.crown, 5);
  });

  it('plays its show without a jump, also where the round begins anew, and every part has its turn', () => {
    const now = new Vector4(), last = acts(0, new Vector4()), seen = new Vector4(); let most = 0;
    for (let t = 0; t <= ROUND * 2; t += 0.1) { acts(t % ROUND, now); most = Math.max(most, last.sub(now).manhattanLength()); seen.max(now); last.copy(now); }
    expect(most).toBeLessThan(0.1); expect(seen.toArray()).toEqual([1, 1, 1, 1]);
  });

  it('paints a procession that stands out of its ground', () => {
    const e = frieze(768), px = relief(e, 0.24), raised = e.high.filter((v) => v > 0.3).length / e.high.length;
    expect(e.w / e.h).toBeCloseTo(FRIEZE.long / FRIEZE.high, 0); expect(raised).toBeGreaterThan(0.4); expect(raised).toBeLessThan(0.95);
    for (let k = 0; k < px.length; k += 4) if (Math.hypot(px[k] / 127.5 - 1, px[k + 1] / 127.5 - 1) > 1.02) throw new Error(`the ground leans too far at ${k}`);
  });

  it('gets its large pictures as soon as the graphics level goes up, in the places the shader reads', () => {
    const make = (w: number) => { const value = new DataTexture(null, w, w); value.needsUpdate = true; return { tFrieze: { value } } as unknown as ColumnArt; }, art = make(4), place = art.tFrieze, small = place.value; let freed = 0; small.addEventListener('dispose', () => freed++);
    changeArt(art, 8, make(8)); expect(art.tFrieze).toBe(place); expect(place.value.image.width).toBe(8); expect(freed).toBe(1);
    const { value } = place, { version } = value; changeArt(art, 16); expect(place.value).toBe(value); expect(value.anisotropy).toBe(16); expect(value.version).toBe(version + 1);
    changeArt(art, 16); expect(value.version).toBe(version + 1);
  });
});
