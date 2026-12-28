import { describe, expect, it } from 'vitest';
import { LOGO_TAPS_NEEDED, LOGO_TAP_WINDOW_MS, nextLogoTapCount } from '@/app/logoTap';

describe('hidden admin logo taps', () => {
  it('counts five quick taps up to the threshold', () => {
    let count = 0, last = 0;
    for (let i = 1; i <= LOGO_TAPS_NEEDED; i++) {
      const now = 1000 + i * 300;
      count = nextLogoTapCount(count, last, now);
      last = now;
      expect(count).toBe(i);
    }
  });

  it('restarts the count after a pause longer than the window', () => {
    expect(nextLogoTapCount(4, 1000, 1000 + LOGO_TAP_WINDOW_MS + 1)).toBe(1);
    expect(nextLogoTapCount(4, 1000, 1000 + LOGO_TAP_WINDOW_MS)).toBe(5);
    expect(nextLogoTapCount(0, 0, 5000)).toBe(1);
  });
});
