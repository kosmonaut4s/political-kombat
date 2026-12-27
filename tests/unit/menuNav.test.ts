import { describe, expect, it } from 'vitest';
import { lineNext } from '@/app/menuNav';

describe('menu bar line navigation', () => {
  it('walks left/right inside the bar and wraps at both ends', () => {
    expect(lineNext(7, 0, 1)).toBe(1);
    expect(lineNext(7, 6, 1)).toBe(0);
    expect(lineNext(7, 0, -1)).toBe(6);
    expect(lineNext(7, 3, -1)).toBe(2);
  });
  it('a lone footer control never moves sideways', () => {
    expect(lineNext(1, 0, 1)).toBe(-1);
    expect(lineNext(1, 0, -1)).toBe(-1);
  });
});
