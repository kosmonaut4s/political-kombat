import { expect, test } from '@playwright/test';
import { open } from './helpers';
import { files, sound } from './sound.kit';

// a phone as Chrome imitates it: its screen, its touches and its name, but the processor and the loudspeaker of this computer
test('phone, imitated: nothing sounds before the first touch, then the menu does, and saving sound can be switched on', async ({ page }) => {
  const heard = files(page), errors = await open(page, { audio: { master: 0.2, lean: 'ON' } });
  await page.getByTestId('title').tap(); await expect(page.getByTestId('menu')).toBeVisible();
  await expect.poll(async () => (await sound(page)).ready).toBe(true); await expect.poll(async () => (await sound(page)).bar, { timeout: 60_000 }).toBeGreaterThan(1);
  expect(await sound(page)).toMatchObject({ music: 'menu', ambience: 'lobby', lean: true }); expect((await sound(page)).voices).toBeLessThanOrEqual(9);
  expect(heard.missing).toEqual([]); expect(heard.asked.size).toBeGreaterThan(5); expect(errors).toEqual([]);
});
