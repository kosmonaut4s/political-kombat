import { describe, expect, it } from 'vitest';
import { opposite } from '@/world/view/city/BuildingsMirror';

const box = (x0: number, z0: number, x1: number, z1: number, base = 0, top = 20) => ({ ring: [x0, z0, x1, z0, x1, z1, x0, z1], base, top });

describe('the walls around the place where the picture for the glass is taken', () => {
  // a street from west to east with houses 12 m to the north and 18 m to the south; its corner is that of the piece
  const street = { cx: 0, cz: 0, solids: [box(0, 0, 250, 38), box(0, 68, 250, 90)] };
  it('are found on both sides of a street, and it is open along it', () => {
    expect(opposite([street], 125, 6, 50)).toEqual([90, 90, 18, 12]);
  });
  it('are the same in a piece further away', () => {
    expect(opposite([{ ...street, cx: -3, cz: 2 }], 125 - 750, 6, 50 + 500)).toEqual([90, 90, 18, 12]);
  });
  it('do not count what is too low, stands on posts above, or is only as wide as a kiosk', () => {
    const more = [box(120, 55, 130, 57, 0, 3), box(100, 55, 150, 57, 9), box(123, 54, 127, 56)];
    expect(opposite([{ ...street, solids: [...street.solids, ...more] }], 125, 6, 50)).toEqual([90, 90, 18, 12]);
  });
  it('are never so close that a window lies outside of them', () => {
    expect(opposite([{ cx: 0, cz: 0, solids: [box(0, 0, 250, 48), box(0, 52, 250, 90)] }], 125, 6, 50)).toEqual([90, 90, 7, 7]);
  });
});
