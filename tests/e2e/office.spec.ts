import { expect, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

interface W { __world: { mover: { x: number; z: number; heading: number }; camera: { yaw: number }; ground: { height(x: number, z: number): number | null }; extras: { ready?: boolean; film?: unknown; at?: { x: number; z: number } }[] } }

test('Berlin: whoever has risen is taken to their appointment before the palace and back again, once for each office', async ({ page }) => {
  test.setTimeout(200_000 * SLOW);
  // two rivals are four per cent of the city, which is the first office; without films, as for whoever wants calm pictures
  await page.addInitScript(() => { if (!localStorage.getItem('political-kombat/scenes/1')) localStorage.setItem('political-kombat/scenes/1', JSON.stringify({ arrived: true, met: ['scholz', 'trump'], beaten: ['scholz', 'trump'] })); });
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), due = page.getByTestId('office-due'), world = page.getByTestId('world'), use = page.getByTestId('world-use'); await worldLive(page);
  const where = () => page.evaluate(() => { const { x, z } = (window as unknown as W).__world.mover; return { x, z }; }), from = await where();
  await expect(due).toContainText(/Befördert: Praktikum/i, { timeout: 60_000 * SLOW }); await page.keyboard.press('KeyU');
  await expect(world).toContainText(/Deine Aufgabe im Praktikum: Rette Berlin/i, { timeout: 90_000 * SLOW }); await expect(due).toHaveCount(0);
  const back = await where(); expect(Math.hypot(back.x - from.x, back.z - from.z)).toBeLessThan(3);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('political-kombat/scenes/1')!).films)).toContain('amt-1');
  // the certificate stays there, and can be looked at again
  await page.evaluate(() => { const w = (window as unknown as W).__world; Object.assign(w.mover, { x: -1717.5, z: 148.3, y: w.ground.height(-1717.5, 148.3) ?? 1, vx: 0, vy: 0, vz: 0, heading: -1.92 }); w.camera.yaw = -1.92; });
  await expect(use).toContainText(/Ernennung noch einmal ansehen/i, { timeout: 60_000 * SLOW }); expect(errors).toEqual([]);
});
