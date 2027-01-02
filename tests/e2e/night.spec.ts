import { expect, test } from '@playwright/test';
import { open, SLOW, undrawn, worldLive } from './helpers';

/** Calm pictures, and films even without a graphics chip, where AUTO shows none. */
const FILMS = { graphics: { quality: 'LOW', reducedMotion: true, liveMenu: 'ON' } };
interface W { __world: { ground: { height(x: number, z: number): number | null }; mover: object; camera: { yaw: number } } }

test('Berlin: whoever waits before the chancellery sees the night session', async ({ page }) => {
  test.setTimeout(200_000 * SLOW);
  const errors = await open(page, FILMS, { path: '#/berlin', shows: 'world' }), use = page.getByTestId('world-use'), film = page.getByTestId('cutscene'); await worldLive(page);
  await page.evaluate(() => { const w = (window as unknown as W).__world, [x, z, h] = [-601.1, -144.6, -1.6]; Object.assign(w.mover, { x, z, y: w.ground.height(x, z) ?? 1, vx: 0, vy: 0, vz: 0, heading: h }); w.camera.yaw = h; });
  // the light comes with whoever walks up to the house, and until it is there they are told so
  await expect(use).toContainText(/Auf die Einigung warten/i, { timeout: 60_000 * SLOW }); await expect(async () => { await page.keyboard.press('KeyE'); await expect(film).toBeVisible({ timeout: 3_000 }); }).toPass({ timeout: 60_000 * SLOW });
  // whoever wants calm pictures sees it too, from places that stand still
  await expect(film).toHaveAttribute('data-state', 'playing', { timeout: 60_000 * SLOW }); await expect(film).toContainText('Zwanzig Uhr.', { timeout: 30_000 * SLOW });
  await page.getByTestId('scene-next').click(); await expect(film).toContainText('Nur der Kaffee ist schon weg.', { timeout: 30_000 * SLOW }); await page.getByTestId('scene-skip').click(); await expect(film).toHaveCount(0, { timeout: 30_000 * SLOW });
  await expect(use).toContainText(/Noch einmal auf die Einigung warten/i, { timeout: 30_000 * SLOW }); await undrawn(page);
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('political-kombat/scenes/1') ?? '{}') as { films?: string[] }).films)).toContain('night'); expect(errors).toEqual([]);
});
