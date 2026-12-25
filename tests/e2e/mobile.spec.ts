import { expect, test } from '@playwright/test';
import { entered, entrance, live, open, ready, state } from './helpers';

test('phone: a fight with touch buttons, several fingers at once', async ({ page }) => {
  const errors = await open(page);
  await page.getByTestId('title').tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').tap();
  await page.getByTestId('confirm').tap();
  await page.getByTestId('confirm').tap();
  await page.getByTestId('confirm-arena').tap();
  await live(page);
  await expect(page.getByTestId('touch-controls')).toBeVisible();
  // a tap anywhere cuts the entrance short, which would take almost 600 frames; the first 20 cannot be skipped by accident
  await entrance(page);
  await expect.poll(() => entered(page)).toBeLessThan(-22);
  await page.touchscreen.tap(420, 150);
  await expect.poll(() => entered(page)).toBeGreaterThan(0);
  expect(await entered(page)).toBeLessThan(500);
  await ready(page, 2.6);
  const cdp = await page.context().newCDPSession(page), at = async (id: string, dx = 0) => { const b = (await page.locator(`.touch [data-id=${id}]`).boundingBox())!; return { x: b.x + b.width / 2 + dx * b.width, y: b.y + b.height / 2 }; };
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });

  // one thumb walks ...
  const pad = { ...(await at('pad', 0.4)), id: 1 }, x = (await state(page)).f[0].x;
  await touch('touchStart', [pad]);
  await expect.poll(async () => (await state(page)).f[0].x).toBeGreaterThan(x + 0.3);
  // ... while the other one hits
  await ready(page);
  const hp = (await state(page)).f[1].hp;
  await touch('touchStart', [pad, { ...(await at('hp')), id: 2 }]);
  await expect.poll(async () => (await state(page)).f[1].hp).toBeLessThan(hp);
  await touch('touchEnd', []);
  expect(await page.evaluate(() => [scrollX, scrollY, visualViewport?.scale])).toEqual([0, 0, 1]);
  await page.getByTestId('pause').tap();
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('phone: no page is wider than the screen', async ({ page }) => {
  await open(page);
  for (const path of ['/', '/menue', '/kampf', '/auswahl', '/ort', '/story', '/online', '/einstellungen', '/impressum']) {
    await page.evaluate((p) => { location.hash = p; }, path);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});
