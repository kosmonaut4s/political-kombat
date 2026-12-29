import { describe, expect, it } from 'vitest';
import { keepsArrow, lineNext } from '@/app/menuNav';
import { DEFAULT_TOUCH, freeCorner, spotAt, TOUCH_IDS, TOUCH_SIZE, touchGap, touchHeight, touchScale, touchWidth, type TouchId, type TouchSpot } from '@/game/input/touchLayout';

describe('menu bar line navigation', () => {
  it('walks left/right inside the bar and wraps at both ends', () => {
    expect(lineNext(8, 0, 1)).toBe(1);
    expect(lineNext(8, 7, 1)).toBe(0);
    expect(lineNext(8, 0, -1)).toBe(7);
    expect(lineNext(8, 3, -1)).toBe(2);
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
  it('is there on every phone held upright, whatever size the player has chosen: the buttons become smaller before they lie on the cross', () => {
    for (const scale of [0.7, 1, 1.4]) for (const width of [320, 360, 375, 390, 412, 430, 844]) {
      const s = touchScale({ scale, spots: DEFAULT_TOUCH }, width), { pad } = DEFAULT_TOUCH;
      expect(s).toBeLessThanOrEqual(scale);
      for (const id of TOUCH_IDS) if (id !== 'pad') expect(Math.hypot(width - (DEFAULT_TOUCH[id].x + pad.x) * s, (DEFAULT_TOUCH[id].y - pad.y) * s) - ((TOUCH_SIZE.pad + TOUCH_SIZE[id]) / 2) * s, `${id}, ${width} px, ${scale}`).toBeGreaterThan(0);
    }
    // where there is room everything keeps the size that was chosen
    expect(touchScale({ scale: 1.4, spots: DEFAULT_TOUCH }, 844)).toBe(1.4);
    // what lies above the cross needs no room beside it
    expect(touchWidth({ ...DEFAULT_TOUCH, special: { x: 600, y: 400 } })).toBe(touchWidth(DEFAULT_TOUCH));
  });
  it('is not taken by what the player has put on the other side of the cross, and nothing they do makes the buttons too small to hit', () => {
    const corner = { ...DEFAULT_TOUCH, dodge: spotAt(26, 26, 390, touchScale({ scale: 1, spots: DEFAULT_TOUCH }, 390)) };
    expect(corner.dodge).toEqual({ x: 28, y: 28, left: true });
    for (const width of [320, 390, 844]) expect(touchScale({ scale: 1, spots: corner }, width)).toBe(touchScale({ scale: 1, spots: DEFAULT_TOUCH }, width));
    for (let x = 20; x < 3000; x += 40) for (const scale of [0.7, 1, 1.4]) expect(touchScale({ scale, spots: { ...DEFAULT_TOUCH, pad: { x, y: 96 }, block: { x, y: 78 } } }, 390)).toBeGreaterThanOrEqual(2 / 3);
  });
  it('leaves the pause the upper corner that the buttons do not reach: the one above the cross, whichever hand it is for', () => {
    const mirrored = Object.fromEntries(TOUCH_IDS.map((id) => [id, { ...DEFAULT_TOUCH[id], left: id !== 'pad' }])) as Record<TouchId, TouchSpot>;
    for (const scale of [0.7, 1, 1.4]) { expect(freeCorner(DEFAULT_TOUCH, 64 / scale), `${scale}`).toBe('left'); expect(freeCorner(mirrored, 64 / scale), `${scale}`).toBe('right'); }
    // somebody has put a button there
    expect(freeCorner({ ...DEFAULT_TOUCH, grab: { x: 60, y: 260, left: true } }, 64)).toBe('right');
    // what is high up but far from the edge does not matter
    expect(freeCorner({ ...DEFAULT_TOUCH, grab: { x: 300, y: 330, left: true } }, 64)).toBe('left');
  });
  it('is the same for the left hand: everything mirrored', () => {
    const mirrored = Object.fromEntries(TOUCH_IDS.map((id) => [id, { ...DEFAULT_TOUCH[id], left: id !== 'pad' }])) as Record<TouchId, TouchSpot>, gap = touchGap(DEFAULT_TOUCH, 34);
    expect(touchWidth(mirrored)).toBe(touchWidth(DEFAULT_TOUCH));
    expect(touchGap(mirrored, 34)).toEqual({ left: gap.right, right: gap.left });
    for (const width of [390, 844]) for (const id of TOUCH_IDS) { const { x, y } = DEFAULT_TOUCH[id]; expect(spotAt(id === 'pad' ? width - x : x, y, width, 1).left, `${id}, ${width}`).toBe(width === 844 ? id !== 'pad' : id !== 'pad' && x < 195); }
  });
});
