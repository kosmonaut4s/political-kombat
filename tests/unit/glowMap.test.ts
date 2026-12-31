import { expect, it } from 'vitest';
import { GLOW, SURF } from '@/world/city/format';
import { type Chunk, keyOf } from '@/world/core/chunk';
import { GlowMap } from '@/world/view/city/shared';

it('gives a piece its light back when one two kilometres away, which had the same place in the picture, is gone', () => {
  const piece = (cx: number, v: number) => ({ cx, cz: 7, city: { a: { glow: new Uint8Array(GLOW * GLOW * 3).fill(v), surf: new Uint8Array(SURF * SURF * 4), lamps: [] } } }) as unknown as Chunk;
  const g = new GlowMap(), near = piece(1, 40), far = piece(9, 90), data = g.texture.image.data as Uint8Array, lit = () => data.reduce((n, v, i) => (i % 4 === 0 && v ? Math.max(n, v) : n), 0);
  g.add(near, keyOf(1, 7)); expect(lit()).toBe(40); g.add(far, keyOf(9, 7)); expect(lit()).toBe(90); g.remove(keyOf(9, 7)); expect(lit()).toBe(40);
});
