import { describe, expect, it } from 'vitest';
import { MOODS } from '@/services/places';
import { leads, wordsOf } from '@/world/view/Moods';
import { MOOD_LIGHTS, moodShape } from '@/world/view/MoodShapes';

describe('reactions in the city', () => {
  it('what most have given leads, and nothing leads where nobody has said anything', () => {
    const m = { place: 'a', x: 0, z: 0, faces: [['👍', 2], ['🔥', 5], ['😂', 0]] as const };
    expect(leads(m)).toBe('🔥'); expect(wordsOf(m)).toBe('🔥 5  👍 2'); expect(leads({ ...m, faces: [['👍', 0]] })).toBeUndefined();
  });
  it('has a figure and lights for every reaction, all about as large', () => {
    for (const [, face] of MOODS) {
      const g = moodShape(face)!; expect(MOOD_LIGHTS[face]).toHaveLength(2); g.computeBoundingSphere(); g.computeBoundingBox();
      const { min, max } = g.boundingBox!; expect(max.y - min.y).toBeGreaterThan(0.85); expect(max.y - min.y).toBeLessThan(1.15); expect(g.boundingSphere!.radius).toBeLessThan(0.75);
    }
    expect(moodShape('🦄')).toBeNull();
  });
});
