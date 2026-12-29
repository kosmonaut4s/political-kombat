import { expect, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

interface W { __world: { gesture: { clip: string } | null; walker: { view: { group: { traverse(f: (o: { name: string }) => void): void } } }; mover: { x: number; z: number } } }

test('Berlin: the figure wears what is on, and makes gestures by key and by button until it goes on', async ({ page }) => {
  test.setTimeout(120_000 * SLOW);
  await page.addInitScript(() => localStorage.setItem('political-kombat/things/1', JSON.stringify({ skin: 'skin-aktenwolf', pattern: 'muster-karo', emote: 'emote-schulterzucken', title: 'quatsch' })));
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await worldLive(page);
  const clip = () => page.evaluate(() => (window as unknown as W).__world.gesture?.clip ?? null);
  await expect.poll(() => page.evaluate(() => { let n = 0; (window as unknown as W).__world.walker.view.group.traverse((o) => { if (o.name === 'dress') n++; }); return n; })).toBeGreaterThan(0);
  await page.keyboard.press('KeyG'); await expect(page.getByTestId('emotes').getByRole('button')).toHaveCount(5);
  await page.keyboard.press('Digit1'); await expect(page.getByTestId('emotes')).toBeHidden(); expect(await clip()).toBe('wave');
  await page.keyboard.down('KeyW'); await expect.poll(clip).toBeNull(); await page.keyboard.up('KeyW');
  await expect.poll(async () => { const at = () => page.evaluate(() => { const { x, z } = (window as unknown as W).__world.mover; return x + z; }), a = await at(); await page.waitForTimeout(200); return Math.abs((await at()) - a); }).toBeLessThan(0.01);
  await page.getByTestId('world-emotes').click(); await page.locator('[data-emote=emote-schulterzucken]').click(); expect(await clip()).toBe('shrug');
  await expect.poll(clip, { timeout: 15_000 * SLOW }).toBeNull();
  expect(errors).toEqual([]);
});
