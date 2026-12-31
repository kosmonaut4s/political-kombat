import { BoxGeometry, BufferAttribute, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CUTS, folded, LATE, TAKES } from '@/world/view/city/CarsFold';

/** A box as big as the taxi, with what the paint asks for at every corner. */
const box = () => { const g = new BoxGeometry(2.2, 2.75, 3.7, 2, 3, 4).translate(0, 1.375, 0), n = g.attributes.position.count; g.setAttribute('aInfo', new BufferAttribute(Float32Array.from({ length: n * 4 }, (_, i) => (i % 4 ? g.attributes.uv.getX(i >> 2) : 21)), 4)); return g; };
const areaOf = (at: { getX(i: number): number; getY(i: number): number; getZ(i: number): number }, index: ArrayLike<number>) => { let all = 0; const [a, b, c] = [0, 1, 2].map(() => new Vector3()), v = (o: Vector3, i: number) => o.set(at.getX(index[i]), at.getY(index[i]), at.getZ(index[i])); for (let i = 0; i < index.length; i += 3) all += v(b, i + 1).sub(v(a, i)).cross(v(c, i + 2).sub(a)).length() / 2; return all; };

describe('the taxi in plates', () => {
  it('is cut without a gap: the same surface, and no triangle reaches over a joint', () => {
    const g = box(), f = folded(g), { position } = f.attributes; expect(areaOf(position, f.index!.array)).toBeCloseTo(areaOf(g.attributes.position, g.index!.array), 3);
    for (let i = 0; i < position.count; i += 3) CUTS.forEach((cuts, axis) => { const at = [0, 1, 2].map((k) => position.getComponent(i + k, axis)); for (const cut of cuts) expect(at.some((v) => v < cut - 1e-4) && at.some((v) => v > cut + 1e-4)).toBe(false); });
    for (let i = 0; i < position.count; i++) expect(f.attributes.aInfo.getX(i)).toBe(21);
  });
  it('sends every plate off as a whole, the floor first and the roof last, and all are there in the end', () => {
    const { aMid, position } = folded(box()).attributes, late = new Map<string, number>(), low: number[] = [], high: number[] = [];
    for (let i = 0; i < aMid.count; i++) { const key = [aMid.getX(i), aMid.getY(i), aMid.getZ(i)].join(), w = aMid.getW(i); expect(late.get(key) ?? w).toBe(w); late.set(key, w); expect(w).toBeGreaterThanOrEqual(0); expect(w * LATE + TAKES).toBeLessThan(1); if (position.getY(i) === 0) low.push(w); if (position.getY(i) === 2.75) high.push(w); }
    expect(late.size).toBeGreaterThan(40); expect(Math.max(...low)).toBeLessThan(Math.min(...high));
  });
});
