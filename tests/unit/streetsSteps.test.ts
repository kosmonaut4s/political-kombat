import type { PerspectiveCamera } from 'three';
import { expect, it } from 'vitest';
import { STEPS, Wake } from '@/world/view/city/StreetsSteps';

/** Goes straight on at a speed and says which steps the ground has felt since then: where, and how strong. */
function walk(w: Wake, at: { x: number; t: number }, speed: number, seconds: number, y = (_t: number) => 0) {
  const from = at.t, dt = 1 / 60;
  for (let i = 0; i < seconds * 60; i++) { at.x += speed * dt; at.t += dt; w.update({ x: at.x, y: y(at.t - from), z: 0, floor: 0, time: at.t, dt, lens: null as unknown as PerspectiveCamera }); }
  return w.steps.filter((s) => s.z > from).map((s) => ({ x: s.x, power: s.w }));
}

it('the ground feels steps, stronger ones of somebody who runs, and a landing most of all', () => {
  const w = new Wake(), at = { x: 0, t: 5 };
  const slow = walk(w, at, 1.9, 1.6); expect(slow).toHaveLength(4); for (const s of slow) expect(s.power).toBeCloseTo(1, 1);
  const fast = walk(w, at, 5, 1.1); expect(fast.length).toBeGreaterThan(2); expect(Math.max(...fast.map((s) => s.power))).toBeGreaterThan(1.5);
  // a metre into the air and down again: nothing on the way, one great ring where the feet come down
  const jump = walk(w, at, 0, 0.8, (t) => Math.max(0, 6 * t - 9 * t * t)); expect(jump.map((s) => s.power)).toEqual([2.3]);
  expect(walk(w, at, 0, 2)).toEqual([]);
});
it('a leap over the map is no step, and no more than the last ones are kept', () => {
  const w = new Wake(), at = { x: 0, t: 5 };
  walk(w, at, 0, 0.1); at.x += 400; expect(walk(w, at, 0, 0.5)).toEqual([]);
  walk(w, at, 1.9, 20); expect(w.steps).toHaveLength(STEPS); for (const s of w.steps) expect(at.x - s.x).toBeLessThan(STEPS * 0.8);
});
it('whoever stops in the middle of a run leaves no step without a place', () => {
  // a stride of a run is longer than one of a walk, so a hard stop came with a way that was long enough for a step and with no direction
  for (let ran = 0.5; ran < 0.76; ran += 0.01) { const w = new Wake(), at = { x: 0, t: 5 }; walk(w, at, 5, ran); walk(w, at, 0, 0.2); for (const s of w.steps) expect(Number.isNaN(s.x + s.y)).toBe(false); }
});
