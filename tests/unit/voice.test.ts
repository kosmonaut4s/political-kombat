import { describe, expect, it } from 'vitest';
import { HEROES } from '@/game/characters/heroes';
import { ROSTER } from '@/game/characters/roster';
import { effortPitch, STREET, throat } from '@/game/audio/voice';

const heroes = HEROES.map((h) => ({ id: h.id, hz: h.voice })), all = [...ROSTER.map((c) => ({ id: c.id, hz: c.voice })), ...heroes, ...[...STREET.m, ...STREET.f].map((hz) => ({ id: `street ${hz}`, hz }))];

describe('the voices', () => {
  it('belong to one figure each: no two have the same pitch or the same throat', () => {
    expect(new Set(all.map((v) => effortPitch(v.hz))).size).toBe(all.length);
    expect(new Set(all.map((v) => JSON.stringify(throat(v.hz)))).size).toBe(all.length);
  });
  it('are smaller the smaller the throat: every man of the street is larger than every woman', () => {
    for (const m of STREET.m) for (const f of STREET.f) { expect(m).toBeLessThan(f); expect(throat(m).tract).toBeLessThan(throat(f).tract); }
  });
  it('stay within what a throat can be, also for a pitch nobody has', () => {
    for (let hz = 60; hz <= 400; hz++) { const { tract, age, rough } = throat(hz); expect(tract).toBeGreaterThanOrEqual(0.8); expect(tract).toBeLessThanOrEqual(1.3); for (const v of [age, rough]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1); } }
  });
});
