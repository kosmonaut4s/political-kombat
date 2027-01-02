import { expect, test } from '@playwright/test';
import { open, SLOW, undrawn, worldLive } from './helpers';

interface Avenue { promised?: number; ready: boolean; all: { at: number }[] }
interface W { __world: { ground: { height(x: number, z: number): number | null }; mover: object; camera: { yaw: number }; extras: Avenue[] } }
const go = ([x, z, h]: number[]) => { const w = (window as unknown as W).__world; Object.assign(w.mover, { x, z, y: w.ground.height(x, z) ?? 1, vx: 0, vy: 0, vz: 0, heading: h }); w.camera.yaw = h; };
const look = () => { const a = (window as unknown as W).__world.extras.find((e) => e.promised !== undefined)!; return { n: a.promised!, ready: a.ready, at: a.all[0].at }; };

test('Berlin: a poster of light promises something else once nobody looks, and asked again only the small print is left', async ({ page }) => {
  test.setTimeout(240_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), use = page.getByTestId('world-use'), now = () => page.evaluate(look); await worldLive(page);
  // in front of the first of them, looking at it
  const there = [-1302.2, 447.5, -0.93]; await page.evaluate(go, there); await expect.poll(async () => (await now()).ready, { timeout: 120_000 * SLOW }).toBe(true);
  await page.evaluate(go, there); await expect.poll(async () => (await now()).n, { timeout: 60_000 * SLOW }).toBeGreaterThan(0); const first = (await now()).at;
  // as long as it is in the picture it stays as it is
  await page.waitForTimeout(1500); expect((await now()).at).toBe(first);
  await page.evaluate(go, [there[0], there[1], there[2] + Math.PI]); await expect.poll(async () => (await now()).at, { timeout: 60_000 * SLOW }).not.toBe(first); const second = (await now()).at;
  await page.evaluate(go, there); await expect(use).toContainText(/Nachhaken: Amt für Zuversicht/i, { timeout: 60_000 * SLOW }); await expect.poll(async () => (await now()).n, { timeout: 60_000 * SLOW }).toBeGreaterThan(1);
  await undrawn(page); await page.keyboard.press('KeyE'); await expect.poll(async () => (await now()).at, { timeout: 60_000 * SLOW }).not.toBe(second);
  await expect(use).toContainText(/Nachhaken/i, { timeout: 60_000 * SLOW }); expect(errors).toEqual([]);
});
