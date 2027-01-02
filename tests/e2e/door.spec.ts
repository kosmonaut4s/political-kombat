import { expect, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

interface Door { carry?: unknown; ready: boolean; inside: boolean }
interface W { __world: { ground: { height(x: number, z: number): number | null }; mover: { x: number; z: number }; camera: { yaw: number }; extras: Door[] } }
const go = ([x, z, h]: number[]) => { const w = (window as unknown as W).__world; Object.assign(w.mover, { x, z, y: (w.ground.height(x, z) ?? 1) + 0.3, vx: 0, vy: 0, vz: 0, heading: h }); w.camera.yaw = h; };
const look = () => { const w = (window as unknown as W).__world, d = w.extras.find((e) => e.carry)!; return { ready: d.ready, inside: d.inside, x: w.mover.x, far: Math.hypot(w.mover.x + 20, w.mover.z - 279.5) }; };

test('Berlin: the revolving door takes along whoever stands in it, and on the other side they are somebody else', async ({ page }) => {
  test.setTimeout(240_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), now = () => page.evaluate(look); await worldLive(page);
  await page.evaluate(go, [-29, 279.5, Math.PI / 2]); await expect.poll(async () => (await now()).ready, { timeout: 120_000 * SLOW }).toBe(true); expect((await now()).inside).toBe(false);
  // they stand still in it, and a quarter of a turn later they are somewhere else, but never out through the glass
  await page.evaluate(go, [-22, 279.5, Math.PI / 2]); await expect.poll(async () => (await now()).inside, { timeout: 60_000 * SLOW }).toBe(true); const from = await now(); expect(from.x).toBeLessThan(-20);
  await expect.poll(async () => (await now()).x, { timeout: 60_000 * SLOW }).toBeGreaterThan(-19); const there = await now(); expect(there.inside).toBe(true); expect(there.far).toBeLessThan(3.5);
  // and out on the side of those who advise
  await page.evaluate(go, [-14.5, 279.5, Math.PI / 2]); await expect(page.getByText(/Du berätst jetzt zu genau dem/i)).toBeVisible({ timeout: 60_000 * SLOW }); expect((await now()).inside).toBe(false); expect(errors).toEqual([]);
});
