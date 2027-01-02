import { describe, expect, it } from 'vitest';
import { Institute, NOTICED, regardOf, START, SURVEY, SUNDAY, TIERS, tierOf } from '@/world/guide/poll';

const MONDAY = new Date(2027, 0, 4, 12), A_SUNDAY = new Date(2027, 0, 3, 12);

describe('the poll', () => {
  it('rises for whoever helps and falls for whoever hits somebody', () => {
    const i = new Institute(); expect(i.hear('job', START)).toMatchObject({ from: 50, to: 53 }); expect(i.hear('struck', 53)).toMatchObject({ to: 48 }); expect(i.hear('struck', 48)).toMatchObject({ to: 43 });
    expect(i.hear('bench', START)).toBeNull();
  });
  it('counts a wave once in a while and not at every wave', () => {
    const i = new Institute(); expect(i.hear('wave', 50)?.to).toBe(51); expect(i.hear('wave', 51)).toBeNull(); i.update(91, 51, MONDAY, 0); expect(i.hear('wave', 51)?.to).toBe(52);
  });
  it('never leaves 1 to 99, and says nothing when nothing changes', () => {
    const i = new Institute(); expect(i.hear('job', 98)?.to).toBe(99); expect(i.hear('job', 99)).toBeNull(); expect(i.hear('struck', 3)?.to).toBe(1); expect(i.hear('struck', 1)).toBeNull();
  });
  it('takes two points on a Sunday, once', () => {
    const i = new Institute(); expect(i.update(NOTICED - 1, 60, A_SUNDAY, 0)).toBeNull(); const c = i.update(2, 60, A_SUNDAY, 0)!; expect(c).toMatchObject({ from: 60, to: 58, why: SUNDAY, sunday: true });
    expect(i.update(1, 58, A_SUNDAY, c.day!)).toBeNull(); expect(i.update(1, 58, new Date(2027, 0, 10, 0, 30), c.day!)?.to).toBe(56); expect(i.update(1, 58, MONDAY, 0)).toBeNull();
    // whoever has nothing to lose still hears of it
    expect(i.update(1, 1, A_SUNDAY, 0)).toMatchObject({ to: 1, sunday: true });
  });
  it('goes back to the middle by itself, a point at a time', () => {
    const i = new Institute(); let n = 80; for (let k = 0; k < 60; k++) n = i.update(SURVEY + 1, n, MONDAY, 0)?.to ?? n; expect(Math.abs(n - START)).toBeLessThanOrEqual(1);
    n = 20; for (let k = 0; k < 60; k++) n = i.update(SURVEY + 1, n, MONDAY, 0)?.to ?? n; expect(Math.abs(n - START)).toBeLessThanOrEqual(1);
  });
  it('has a name for every value, and around the middle nobody takes notice', () => {
    expect([1, 19, 20, 39, 40, 59, 60, 79, 80, 99].map(tierOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]); expect(TIERS).toHaveLength(5);
    expect([40, 50, 59].map(regardOf)).toEqual([0, 0, 0]); expect(regardOf(39)).toBeLessThan(0); expect(regardOf(60)).toBe(0.25); expect(regardOf(99)).toBe(1); expect(regardOf(1)).toBe(-1);
  });
});
