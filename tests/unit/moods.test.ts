import { describe, expect, it } from 'vitest';
import { MOODS } from '@/services/places';
import { Ground } from '@/world/core/Ground';
import { CELLS } from '@/world/core/chunk';
import { front, locate } from '@/world/plan/locate';
import { leads, wordsOf } from '@/world/view/Moods';
import { MOOD_LIGHTS, moodShape } from '@/world/view/MoodShapes';

describe('reactions in the city', () => {
  it('what most have given leads, and nothing leads where nobody has said anything', () => {
    const m = { place: 'a', x: 0, z: 0, faces: [['👍', 2], ['🔥', 5], ['😂', 0]] as const };
    expect(leads(m)).toBe('🔥'); expect(wordsOf(m)).toBe('🔥 5  👍 2'); expect(leads({ ...m, faces: [['👍', 0]] })).toBeUndefined();
  });
  it('stands before the wall of the building that was rated, and nowhere else', () => {
    const ground = new Ground(), house = (x: number) => ({ ring: [x, 50, x + 20, 50, x + 20, 70, x, 70], base: 0, top: 15, kind: 0 }), far = 3000;
    ground.add({ cx: 12, cz: 12, heights: new Float32Array((CELLS + 1) ** 2), solids: [house(20), house(41)], things: [], low: [] } as never);
    const x = far + 30, z = far + 40, at = locate(ground, x, z, 0, null); expect(at.key).toMatch(/^b:/);
    expect(front(ground, at.key, x, z, 3)).toEqual({ x, z: far + 47 }); expect(front(ground, 'b:1:1', x, z, 3)).toBeNull(); expect(front(ground, 'p:30:30', x, z, 3)).toBeNull();
  });
  it('has a figure and lights for every reaction, all about as large', () => {
    for (const [, face] of MOODS) {
      const g = moodShape(face)!; expect(MOOD_LIGHTS[face]).toHaveLength(2); g.computeBoundingSphere(); g.computeBoundingBox();
      const { min, max } = g.boundingBox!; expect(max.y - min.y).toBeGreaterThan(0.85); expect(max.y - min.y).toBeLessThan(1.15); expect(g.boundingSphere!.radius).toBeLessThan(0.75);
    }
    expect(moodShape('🦄')).toBeNull();
  });
});
