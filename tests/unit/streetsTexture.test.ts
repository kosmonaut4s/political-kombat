import { describe, expect, it } from 'vitest';
import { FINE, fineTexture } from '@/world/view/city/StreetsTexture';

const N = 128, px = fineTexture(N).image.data as Uint8Array, layer = (l: number, c: number) => Array.from({ length: N * N }, (_, k) => px[(l * N * N + k) * 4 + c]), mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe('the fine picture of the ground', () => {
  it('has as many layers as are named', () => expect(px.length).toBe(N * N * 4 * Object.keys(FINE).length));
  it('is flat and of middle grey on the whole, so that nothing gets lighter or tilts where the grain fades out', () => {
    for (const c of [0, 1]) for (const [l] of [FINE.grit, FINE.tar, FINE.slab, FINE.mosaic]) expect(Math.abs(mean(layer(l, c)) - 128)).toBeLessThan(3);
    expect(Math.abs(mean(layer(FINE.grit[0], 2)) - 128)).toBeLessThan(14);
  });
  it('has grains and no even plane', () => { for (const [l] of [FINE.grit, FINE.tar]) { const v = layer(l, 2), m = mean(v); expect(Math.sqrt(mean(v.map((x) => (x - m) ** 2)))).toBeGreaterThan(18); } });
});
