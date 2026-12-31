import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

interface World { mover: { x: number; y: number; z: number }; camera: { yaw: number }; under: { on: boolean; light: number }; jumpTo(x: number, z: number, h: number): Promise<boolean> }
const me = (page: Page) => page.evaluate(() => { const { mover: { y }, under } = (window as unknown as { __world: World }).__world; return { y, on: under.on }; });

test('the stairs of a station lead from the street down to the platform and up again', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await worldLive(page);
  // three metres before the stairs of Friedrichstraße, looking down them
  await page.evaluate(() => (window as unknown as { __world: World }).__world.jumpTo(661.9, -74, 3.272));
  await page.keyboard.down('KeyW'); await expect.poll(async () => (await me(page)).on, { timeout: 60_000 * SLOW }).toBe(true);
  // the platform lies almost a metre above the floor of the hall, which is that of the U6
  await expect.poll(async () => (await me(page)).y, { timeout: 60_000 * SLOW }).toBeLessThan(-13.9); await page.keyboard.up('KeyW');
  await expect(page.getByTestId('world-where')).toHaveText('U Friedrichstraße', { timeout: 20_000 * SLOW });
  // the same way back, and out into the street
  await page.evaluate(() => { (window as unknown as { __world: World }).__world.camera.yaw += Math.PI; });
  await page.keyboard.down('KeyW'); await expect.poll(async () => { const m = await me(page); return !m.on && m.y > -1; }, { timeout: 90_000 * SLOW }).toBe(true); await page.keyboard.up('KeyW');
  await expect(page.getByTestId('world-where')).not.toHaveText('U Friedrichstraße', { timeout: 20_000 * SLOW });
  expect(errors).toEqual([]);
});
