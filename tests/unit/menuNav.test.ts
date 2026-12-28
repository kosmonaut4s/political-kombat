import { describe, expect, it } from 'vitest';
import { keepsArrow, lineNext } from '@/app/menuNav';
import { DEFAULT_TOUCH, touchGap, touchHeight } from '@/game/input/touchLayout';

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

describe('arrow keys in fields', () => {
  it('belong to the text, the slider and the date, and lead on everywhere else', () => {
    expect(keepsArrow({ tagName: 'TEXTAREA' }, true)).toBe(true);
    expect(keepsArrow({ tagName: 'TEXTAREA' }, false)).toBe(true);
    expect(keepsArrow({ tagName: 'INPUT', type: 'text' }, true)).toBe(true);
    expect(keepsArrow({ tagName: 'INPUT', type: 'text' }, false)).toBe(false);
    expect(keepsArrow({ tagName: 'INPUT', type: 'range' }, true)).toBe(true);
    expect(keepsArrow({ tagName: 'INPUT', type: 'range' }, false)).toBe(false);
    expect(keepsArrow({ tagName: 'INPUT', type: 'datetime-local' }, false)).toBe(true);
    expect(keepsArrow({ tagName: 'INPUT', type: 'checkbox' }, true)).toBe(false);
    expect(keepsArrow({ tagName: 'BUTTON', type: 'button' }, true)).toBe(false);
  });
});

describe('room between the touch controls', () => {
  it('only counts what reaches down to the line', () => {
    const gap = touchGap(DEFAULT_TOUCH, 34);
    expect(gap.left).toBe(DEFAULT_TOUCH.pad.x + 74);
    expect(gap.right).toBe(DEFAULT_TOUCH.dodge.x + 25);
    // the smallest phone held sideways leaves room for keys and name
    expect(640 - gap.left - gap.right).toBeGreaterThan(200);
    const high = structuredClone(DEFAULT_TOUCH); for (const s of Object.values(high)) s.y += 200;
    expect(touchGap(high, 34)).toEqual({ left: 0, right: 0 });
    expect(touchHeight(high)).toBe(touchHeight(DEFAULT_TOUCH) + 200);
  });
});
