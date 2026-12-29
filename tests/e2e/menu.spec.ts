import { expect, test } from '@playwright/test';
import { open, SETTINGS_KEY, worldLive } from './helpers';

test('title shows the satire notice and leads into the menu', async ({ page }) => {
  const errors = await open(page);
  await expect(page.getByText(/satire/i).first()).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('every menu entry opens a working page and leads back', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  const menu = page.getByTestId('menu');
  await expect(menu).toBeVisible();
  const names = await menu.locator('.menu-row .title').allInnerTexts();
  expect(names).toEqual(['FIGHT', 'BERLIN', 'STORY MODE', 'TRAINING', 'CHARACTER SELECT', 'ARENA SELECT', 'ONLINE', 'SETTINGS']);
  for (const [i, name] of names.entries()) {
    if (name === 'BERLIN') continue; // the test below
    await menu.locator('.menu-row').nth(i).click();
    await expect(menu, name).toBeHidden();
    await page.getByRole('button', { name: /zurück/i }).first().click();
    await expect(menu, name).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('the menu works with the keyboard alone', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  const second = await page.evaluate(() => document.activeElement?.textContent);
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => document.activeElement?.textContent)).not.toBe(second);
  await page.keyboard.press('ArrowRight');
  expect(await page.evaluate(() => document.activeElement?.textContent)).toBe('Story Mode');
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu')).toBeHidden();
  // the editor of the story is loaded first, and there is no way back from a page that is not there yet
  // a page that is still loading does not hear the key
  await expect(page.getByRole('button', { name: /zurück/i }).first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu')).toBeVisible();
});

test('five quick taps on the menu logo open the hidden admin', async ({ page }) => {
  await open(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu')).toBeVisible();
  const logo = page.getByTestId('menu-logo');
  for (let i = 0; i < 4; i++) await logo.click();
  await expect(page.getByTestId('menu')).toBeVisible();
  await logo.click();
  await expect(page.getByLabel(/passwort/i)).toBeVisible();
  expect(page.url()).toContain('#/admin');
});

test('settings are stored and a key can be changed', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  await page.getByRole('button', { name: 'Hoch', exact: true }).first().click();
  await expect.poll(() => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).graphics.quality, SETTINGS_KEY)).toBe('HIGH');
  await page.getByRole('tab', { name: 'Steuerung' }).click();
  await page.getByRole('button', { name: /^Spezial.*Tastatur 1: O$/ }).click();
  await page.keyboard.press('KeyB'); // the same letter on German and English keyboards
  await expect(page.getByRole('button', { name: /^Spezial.*Tastatur 1: B$/ })).toBeVisible();
  await page.reload();
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).graphics.quality, SETTINGS_KEY)).toBe('HIGH');
  expect(errors).toEqual([]);
});

test('online offers a private room with a code', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { location.hash = '#/online'; });
  await expect(page.getByRole('button', { name: 'Raum erstellen' })).toBeVisible();
  await expect(page.getByLabel('Raumcode')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beitreten' })).toBeVisible();
});

test('an unknown address and broken storage do no harm', async ({ page }) => {
  await page.addInitScript(() => { localStorage.setItem('political-kombat/settings/1', '{"graphics":'); localStorage.setItem('political-kombat/progress/1', '[7,"x"]'); });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('./#/gibt/es/nicht');
  await expect(page.getByTestId('title').or(page.getByTestId('menu'))).toBeVisible();
  expect(errors).toEqual([]);
});

test('a short PC window keeps Hinweise, satire notice and hints in the footer', async ({ page }) => {
  await page.setViewportSize({ width: 1040, height: 480 });
  await open(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu')).toBeVisible();
  await expect(page.getByText('Fiktive politische Satire')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hinweise und Quellen' })).toBeVisible();
  await expect(page.locator('.menu-hints')).toBeVisible();
});

test('Berlin opens from the menu, and there is a way back at every moment', async ({ page }) => {
  test.slow();
  let come = () => {};
  const held = new Promise<void>((r) => { come = r; }), errors = await open(page), menu = page.getByTestId('menu'), berlin = menu.getByRole('button', { name: /^Berlin/ }), hash = () => page.evaluate(() => location.hash);
  await page.route(/WorldScreen/, async (r) => { await held; await r.continue().catch(() => undefined); });
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  // right after the choice, and while the page of Berlin is still on its way
  for (const wait of [0, 600]) {
    await berlin.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(wait); await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    await expect(menu).toBeVisible(); expect(await hash()).toBe('#/menue');
  }
  come();
  await page.waitForTimeout(900); expect(await hash()).toBe('#/menue');
  // while the city is being built, and from inside it
  await berlin.click(); await expect(page.getByTestId('world')).toBeVisible(); await page.keyboard.press('Escape'); await expect(menu).toBeVisible();
  await berlin.click(); await worldLive(page); await page.getByRole('button', { name: 'Zurück' }).first().click(); await expect(menu).toBeVisible();
  expect(errors).toEqual([]);
});
