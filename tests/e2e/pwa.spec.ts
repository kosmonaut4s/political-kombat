import { expect, test } from '@playwright/test';
import { live, open } from './helpers';

test('manifest and icons are delivered', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel=manifest]').getAttribute('href'), m = await (await request.get(href!)).json() as { icons: { src: string }[]; display: string };
  expect(m.display).toBe('fullscreen');
  for (const i of m.icons) expect((await request.get(i.src)).headers()['content-type']).toContain('image/png');
});

test('the menu works without a connection after the first visit', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(async () => { const names = await caches.keys(); let n = 0; for (const k of names) n += (await (await caches.open(k)).keys()).length; return n; }), { timeout: 30_000 }).toBeGreaterThan(30);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('title')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu')).toBeVisible();
});

test('fighters and an arena that were loaded once also work without a connection', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  const fight = async () => {
    await page.keyboard.press('Enter');
    await page.getByTestId('menu').getByText('Training', { exact: true }).click();
    await page.getByTestId('confirm').click();
    await page.getByTestId('confirm').click();
    await page.getByTestId('confirm-arena').click();
    await live(page);
  };
  await fight();
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.goto('./?debug');
  await expect(page.getByTestId('title')).toBeVisible();
  await fight();
});
