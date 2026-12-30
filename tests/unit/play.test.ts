import { describe, expect, it } from 'vitest';
import { STALLS } from '@/world/city/stalls';
import { counter, DISHES, FOOD } from '@/world/play/food';
import { nearestOf, TAKEN } from '@/world/view/city/PropsNear';
import { PRICE } from '@/world/guide/guide';

describe('what can be used in the street', () => {
  it('finds what is nearest, and not what somebody has taken', () => {
    const list = new Float32Array([1, 0, 0, 0, 1, 1, 0, 0, 3, 0, 0, 2, 1, 1, 0, 0]), find = () => nearestOf([{ bike: list }], ['bike'], 0, 0, 5)?.i;
    expect(find()).toBe(0); list[1] += TAKEN; expect(find()).toBe(8); list[9] += TAKEN; expect(find()).toBeUndefined();
  });
  it('sells something at every counter, for about what a robot asks for', () => {
    for (const s of STALLS) { expect(counter(s.x + Math.sin(s.turn) * 2.1, s.z + Math.cos(s.turn) * 2.1)).toBe(s); expect(DISHES[s.kind]).toBeTruthy(); }
    expect(counter(1000, 1000)).toBeNull(); for (const { price, energy } of Object.values(FOOD)) { expect(price).toBeGreaterThan(0); expect(price / energy).toBeGreaterThan(PRICE.energy / 120); expect(price).toBeLessThan(PRICE.energy); }
  });
});
