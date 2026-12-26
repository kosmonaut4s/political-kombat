import { describe, expect, it, vi } from 'vitest';
import { throttledCheck, UPDATE_MIN_GAP } from '@/app/updateCheck';

describe('PWA update check', () => {
  it('checks immediately on the first call (opening the installed game)', () => {
    const run = vi.fn();
    const check = throttledCheck(run, UPDATE_MIN_GAP, () => 1_000_000);
    check();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('does not ask again within a minute, however often the game is focused or reopened', () => {
    const run = vi.fn();
    let t = 1_000_000;
    const check = throttledCheck(run, UPDATE_MIN_GAP, () => t);
    check();
    t += 5_000; check(); // focus
    t += 30_000; check(); // visibilitychange back
    t += UPDATE_MIN_GAP - 35_001; check(); // still inside the gap
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('checks again once the gap has passed', () => {
    const run = vi.fn();
    let t = 1_000_000;
    const check = throttledCheck(run, UPDATE_MIN_GAP, () => t);
    check();
    t += UPDATE_MIN_GAP;
    check();
    expect(run).toHaveBeenCalledTimes(2);
    t += UPDATE_MIN_GAP;
    check();
    expect(run).toHaveBeenCalledTimes(3);
  });
});
