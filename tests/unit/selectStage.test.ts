import { describe, expect, it } from 'vitest';
import { ROSTER } from '@/game/characters/roster';
import { SETS } from '@/game/rendering/select/sets';

describe('the stage of the selection', () => {
  it('is another one for everybody', () => {
    expect(Object.keys(SETS).sort()).toEqual(ROSTER.map((c) => c.id).sort());
    expect(new Set(Object.values(SETS).map((s) => s.emblem)).size).toBe(ROSTER.length);
    for (const [id, s] of Object.entries(SETS)) expect(s.pieces.length, id).toBeGreaterThan(0);
  });
  it('leaves the figure free: nothing stands in front of it', () => {
    for (const [id, s] of Object.entries(SETS)) for (const p of s.pieces) if (p.move !== 'orbit') expect(p.z, `${id} ${p.prop}`).toBeLessThan(-1.5);
  });
});
