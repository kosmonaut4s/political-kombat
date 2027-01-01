import { expect, it } from 'vitest';
import { GLOW, SURF } from '@/world/city/format';
import { DISTRICTS, PREVIEW } from '@/world/city/life';
import { type Chunk, keyOf } from '@/world/core/chunk';
import { life } from '@/world/view/city/LifeField';
import { type Frame, GlowMap } from '@/world/view/city/shared';

it('gives a piece its light back when one two kilometres away, which had the same place in the picture, is gone', () => {
  const piece = (cx: number, v: number) => ({ cx, cz: 7, city: { a: { glow: new Uint8Array(GLOW * GLOW * 3).fill(v), surf: new Uint8Array(SURF * SURF * 4), lamps: [] } } }) as unknown as Chunk;
  const g = new GlowMap(), near = piece(1, 40), far = piece(9, 90), data = g.texture.image.data as Uint8Array, lit = () => data.reduce((n, v, i) => (i % 4 === 0 && v ? Math.max(n, v) : n), 0);
  g.add(near, keyOf(1, 7)); expect(lit()).toBe(40); g.add(far, keyOf(9, 7)); expect(lit()).toBe(90); g.remove(keyOf(9, 7)); expect(lit()).toBe(40);
});
it('gets the light of a lamp back where somebody walks by, and sends only the piece it stands in', () => {
  const { x, z } = DISTRICTS[0].heart, piece = (cx: number, cz: number) => ({ cx, cz, city: { a: { glow: new Uint8Array(GLOW * GLOW * 3).fill(80), surf: new Uint8Array(SURF * SURF * 4), lamps: [(x - cx * 250) * 100, 0, (z - cz * 250) * 100, 0, 0, 0] } } }) as unknown as Chunk;
  const cx = Math.floor(x / 250), cz = Math.floor(z / 250), g = new GlowMap(), t = g.texture, data = t.image.data as Uint8Array, side = Math.sqrt(data.length / 4), slot = (c: number, w: number) => ((((c % 8) + 8) % 8) * GLOW) + Math.round((w - c * 250) / 2), at = () => data[(slot(cz, z) * side + slot(cx, x)) * 4];
  life.set(DISTRICTS[0].id, PREVIEW[0], true, {}); g.add(piece(cx, cz), keyOf(cx, cz)); g.add(piece(cx - 1, cz), keyOf(cx - 1, cz)); const time = { value: 0 }, step = () => g.update({ time: (time.value += 5) } as Frame); for (let i = 0; i < 6; i++) step(); expect(at()).toBeLessThan(20);
  t.onUpdate!(t); t.clearUpdateRanges(); life.walk(x, z, 20, 17); for (let i = 0; i < 80; i++) life.update(0.05); step(); expect(at()).toBe(80); expect(t.updateRanges).toHaveLength(GLOW); step(); expect(t.updateRanges).toHaveLength(GLOW);
});
