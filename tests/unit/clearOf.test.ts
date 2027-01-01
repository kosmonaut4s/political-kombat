import { expect, it } from 'vitest';
import { clearOf, glide, type Part } from '@/world/view/clearOf';

const part = (left: number, top: number, wide: number, high: number): Part => ({ left, top, right: left + wide, bottom: top + high }), moved = (p: Part, { x, y }: { x: number; y: number }) => part(p.left + x, p.top + y, p.right - p.left, p.bottom - p.top);
const on = (a: Part, b: Part) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
/** The signs at the top left and the mini map, as on a desktop and on a phone that lies on its side. */
const PC = [part(0.01, 0.02, 0.5, 0.05), part(0.01, 0.09, 0.2, 0.07), part(0.01, 0.18, 0.16, 0.05), part(0.84, 0.66, 0.15, 0.32)], PHONE = [part(0.02, 0.03, 0.66, 0.11), part(0.02, 0.16, 0.3, 0.14), part(0.34, 0.16, 0.2, 0.14), part(0.8, 0.03, 0.18, 0.36)];

it('words stay where they are as long as nothing lies over them', () => { expect(clearOf(part(0.4, 0.4, 0.2, 0.1), PC, 16 / 9)).toEqual({ x: 0, y: 0 }); });
it.each([['a desktop', PC, 16 / 9], ['a phone on its side', PHONE, 19.5 / 9]] as const)('wherever somebody speaks on %s, their words are seen as a whole', (_, over, shape) => {
  for (let x = 0; x <= 1; x += 0.05) for (let y = 0; y <= 1; y += 0.05) { const at = part(x - 0.12, y - 0.07, 0.24, 0.14), to = moved(at, clearOf(at, over, shape)); expect(over.some((o) => on(to, o)), `${x} ${y}`).toBe(false); expect(Math.min(to.left, to.top, 1 - to.right, 1 - to.bottom), `${x} ${y}`).toBeGreaterThan(-1e-9); }
});
it('of two ways that are as long it keeps to the one it is on, and where no room is left it goes where least lies over it', () => {
  const wall = [part(0.4, 0, 0.2, 1)], at = part(0.45, 0.45, 0.1, 0.1); for (const x of [-0.15, 0.15]) expect(Math.sign(clearOf(at, wall, 1, { x, y: 0 }).x)).toBe(Math.sign(x));
  expect(moved(at, clearOf(at, [part(0, 0, 1, 0.95)], 1)).bottom).toBeCloseTo(1);
});
it('it goes the shortest way, and words wider than the picture lie in its middle', () => {
  expect(clearOf(part(0.19, 0.1, 0.2, 0.05), PC, 16 / 9).x).toBeGreaterThan(0); expect(clearOf(part(0.19, 0.1, 0.2, 0.05), PC, 16 / 9).y).toBe(0); const wide = clearOf(part(0.3, 0.5, 1.2, 0.1), [], 1); expect(wide.x).toBeCloseTo(-0.4);
});
it.each([30, 180])('pushed by an edge it keeps up with the camera, and a leap to the other side is a short glide, at %i pictures a second', (rate) => {
  const late = { x: 0, y: 0 }, dt = 1 / rate; for (let x = 0; x < 0.3; x += 0.6 * dt) { glide(late, { x, y: 0 }, { x: x + 0.6 * dt, y: 0 }, dt); expect(late.x).toBe(0); }
  const to = { x: -0.3, y: 0 }; glide(late, { x: 0.3, y: 0 }, to, dt); /* not there at once */ expect(late.x).toBeGreaterThan(0.2); for (let t = dt; t < 0.2; t += dt) glide(late, to, to, dt); expect(late.x).toBeLessThan(0.02);
});
