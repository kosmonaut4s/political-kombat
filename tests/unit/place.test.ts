import { describe, expect, it } from 'vitest';
import { sanitizePlace } from '@/store/place';

describe('the last place in Berlin', () => {
  it('is only believed when it is one', () => {
    expect(sanitizePlace({ x: 10, z: -20, heading: 1 })).toEqual({ x: 10, z: -20, heading: 1 });
    expect(sanitizePlace({ x: 10, z: 20, heading: 'x' })).toEqual({ x: 10, z: 20, heading: 0 });
    for (const bad of [null, [], 'x', {}, { x: 1 }, { x: null, z: 1 }, { x: '1', z: 1 }]) expect(sanitizePlace(bad)).toBeNull();
  });
});
