import { describe, expect, it } from 'vitest';
// @ts-expect-error -- the server has no types
import { QUARTERS as SERVER, quarterAt as serverAt } from '../../server/src/tally.js';
import { ARENAS } from '@/world/city/arenas';
import { berlin, cast, EACH, ELECTION, hourOf, QUARTERS, quarterAt, ranked, resultOf, shares, type Tally, toneOf, turned } from '@/world/guide/quarters';

/** noon in Berlin on a day in winter */
const NOON = Date.UTC(2027, 0, 4, 11) / 3_600_000, NONE = QUARTERS.map(() => 0), votes = (o: Record<number, number>) => NONE.map((_, i) => o[i] ?? 0);

describe('the projection of the districts', () => {
  it('knows the same districts as the server', () => {
    expect(SERVER).toEqual(ARENAS.map((a) => [a.x, a.z])); expect(QUARTERS).toHaveLength(ARENAS.length); for (let i = 0; i < 300; i++) { const x = -2200 + ((i * 977) % 5000), z = -900 + ((i * 613) % 3400); expect(quarterAt(x, z)).toBe(serverAt(x, z)); }
  });
  it('goes by the clocks of Berlin, in winter and in summer', () => { expect(berlin(NOON)).toBe(12); expect(berlin(Date.UTC(2027, 6, 4, 16) / 3_600_000)).toBe(18); expect(berlin(Date.UTC(2027, 0, 4, 23) / 3_600_000)).toBe(0); expect(hourOf(NOON * 3600 + 3599)).toBe(NOON); });
  it('the colour is that of whoever had the most votes in the hour before', () => {
    let t = turned(null, NOON); expect(resultOf(t)).toBeNull(); t = cast(cast(cast(t, 5), 5), 2); expect(resultOf(t)).toBeNull(); const next = turned(t, NOON + 1); expect(resultOf(next)).toBe(5); expect(next.votes).toEqual(NONE);
    expect(turned(next, NOON + 1)).toBe(next); expect(resultOf(turned(next, NOON + 2))).toBeNull(); expect(resultOf(turned(t, NOON + 3))).toBeNull();
    expect(resultOf({ hour: NOON, votes: NONE, last: votes({ 7: 3, 4: 3 }) })).toBe(4);
  });
  it('at six everybody has won, with votes and without', () => { const six: Tally = { hour: NOON + ELECTION - 12, votes: NONE, last: votes({ 1: 9 }) }; expect(resultOf(six)).toBe('all'); expect(resultOf({ ...six, last: NONE })).toBe('all'); expect(resultOf({ ...six, hour: six.hour + 1 })).toBe(1); });
  it('ranks them, and says how much of a hundred each has', () => { expect(ranked(votes({ 3: 2, 6: 5 })).slice(0, 3)).toEqual([6, 3, 0]); expect(shares(votes({ 0: 1, 1: 2 })).slice(0, 3)).toEqual([33, 67, 0]); expect(shares(NONE)).toEqual(NONE); });
  it('has a colour for each that nobody mistakes for another, and runs through all of them when all have won', () => {
    for (const [i, a] of QUARTERS.entries()) for (const b of QUARTERS.slice(i + 1)) expect(Math.hypot(a.rgb[0] - b.rgb[0], a.rgb[1] - b.rgb[1], a.rgb[2] - b.rgb[2]), `${a.hue} ${b.hue}`).toBeGreaterThan(0.28);
    expect(toneOf(null, 5).much).toBe(0); expect(toneOf(3, 5)).toEqual({ rgb: QUARTERS[3].rgb, much: 1 }); QUARTERS.forEach((q, i) => toneOf('all', (i + 0.9) * EACH).rgb.forEach((v, k) => expect(v).toBeCloseTo(q.rgb[k])));
    // no jump from one to the next
    for (let s = 0; s < EACH * 10; s += 0.05) { const a = toneOf('all', s).rgb, b = toneOf('all', s + 0.05).rgb; expect(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])).toBeLessThan(0.05); }
  });
});
