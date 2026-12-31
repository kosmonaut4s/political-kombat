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
  expect(names).toEqual(['FIGHT', 'STORY MODE', 'TRAINING', 'CHARACTER SELECT', 'ARENA SELECT', 'ONLINE', 'SETTINGS']);
  for (const [i, name] of names.entries()) {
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

test('the language is chosen in the settings, holds after a restart, and its texts are fetched only then', async ({ page }) => {
  const books: string[] = []; page.on('request', (r) => { const book = /i18n\.(lt|ru)/.exec(r.url()); if (book) books.push(book[1]); });
  const errors = await open(page), title = page.locator('h1');
  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  await expect(title).toHaveText('Einstellungen'); expect(books).toEqual([]);
  for (const [button, code, word] of [['Lietuvių', 'lt', 'Nustatymai'], ['Русский', 'ru', 'Настройки']]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await expect(title).toHaveText(word); await expect(page.locator('html')).toHaveAttribute('lang', code);
    await page.reload(); await expect(title).toHaveText(word);
  }
  await page.getByRole('button', { name: 'Deutsch', exact: true }).click(); await expect(title).toHaveText('Einstellungen');
  expect(errors).toEqual([]);
});

test('online offers a private room with a code', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { location.hash = '#/online'; });
  await expect(page.getByRole('button', { name: 'Raum erstellen' })).toBeVisible();
  await expect(page.getByLabel('Raumcode')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Beitreten' })).toBeVisible();
});

test('the right mouse button opens no menu of the browser, except where somebody writes', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => ['button', 'canvas', 'input', 'textarea'].map((tag) => { const e = document.body.appendChild(document.createElement(tag)); return !e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true })); }))).toEqual([true, true, false, false]);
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

test('Berlin opens from the menu once the story is done, and there is a way back at every moment', async ({ page }) => {
  test.slow();
  let come = () => {};
  const held = new Promise<void>((r) => { come = r; }), errors = await open(page, {}, { path: '', shows: 'title', solved: true }), menu = page.getByTestId('menu'), berlin = menu.getByRole('button', { name: /^Story Mode/ }), hash = () => page.evaluate(() => location.hash);
  await page.route(/LobbyScreen/, async (r) => { await held; await r.continue().catch(() => undefined); });
  await page.keyboard.press('Enter');
  await expect(menu).toBeVisible();
  // right after the choice, and while the lobby in front of Berlin is still on its way
  for (const wait of [0, 600]) {
    await berlin.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(wait); await page.keyboard.press('Escape');
    await page.waitForTimeout(900);
    await expect(menu).toBeVisible(); expect(await hash()).toBe('#/menue');
  }
  come();
  await page.waitForTimeout(900); expect(await hash()).toBe('#/menue');
  // while the city is being built, and from inside it
  const start = page.getByTestId('lobby-start');
  await berlin.click(); await expect(start).toBeVisible(); await page.keyboard.press('Escape'); await expect(menu).toBeVisible();
  await berlin.click(); await start.click(); await expect(page.getByTestId('world')).toBeVisible(); await page.keyboard.press('Escape'); await expect(menu).toBeVisible();
  await berlin.click(); await start.click(); await worldLive(page); await page.getByRole('button', { name: 'Zurück' }).first().click(); await page.getByTestId('world-leave').click(); await expect(menu).toBeVisible();
  expect(errors).toEqual([]);
});

test('Berlin stays locked until the story is done, and then Story Mode is its door', async ({ page }) => {
  test.slow();
  const errors = await open(page, {}, { path: '#/berlin', shows: 'story', solved: false }), menu = page.getByTestId('menu'), list = page.getByTestId('story'), door = menu.getByRole('button', { name: /^Story Mode/ });
  const locked = page.getByText(/^Berlin ist noch gesperrt/), onward = page.getByRole('button', { name: 'Nach Berlin' }), chapters = menu.getByRole('button', { name: 'Kapitel der Story' }), hash = () => page.evaluate(() => location.hash);
  // the address of Berlin has led to the chapters, which say why
  await expect(locked).toBeVisible(); expect(await hash()).toBe('#/story?berlin'); await expect(onward).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(door).toHaveAttribute('aria-label', 'Story Mode – Das verschwundene Rednerpult'); await expect(chapters).toHaveCount(0);
  await door.click();
  await expect(list).toBeVisible(); expect(await hash()).toBe('#/story'); await expect(locked).toHaveCount(0);
  // the locked address does not stay behind: Back leads to where one was and not into the lock again
  await page.evaluate(() => { location.hash = '#/berlin'; });
  await expect(locked).toBeVisible();
  await page.goBack();
  await expect(locked).toHaveCount(0); expect(await hash()).toBe('#/story');

  // the tenth chapter is done: the chapters lead on into the city, and so does the door, which leaves the chapters to a link in the footer
  await page.evaluate(() => localStorage.setItem('political-kombat/progress/1', '{"story":10}'));
  await page.reload();
  await onward.click();
  await expect(page.getByTestId('world')).toBeVisible(); expect(await hash()).toBe('#/berlin');
  await worldLive(page); await page.keyboard.press('Escape'); await page.getByTestId('world-leave').click();
  await expect(door).toHaveAttribute('aria-label', 'Story Mode – Nachtspaziergang mit fünfzehn Gegnern');
  await chapters.click();
  await expect(list).toBeVisible(); expect(await hash()).toBe('#/story');
  await page.keyboard.press('Escape');
  await door.click();
  // the door leads to the lobby, which shows the figure and what was reached; only its button starts the city
  const lobby = page.getByTestId('lobby');
  await expect(lobby).toHaveAttribute('data-state', 'ready', { timeout: 60_000 }); expect(await hash()).toBe('#/lobby'); await expect(lobby).toContainText('0 / 15');
  await lobby.getByRole('button', { name: 'Figur ändern' }).click(); await expect(page.getByTestId('story-editor')).toBeVisible();
  await page.keyboard.press('Escape'); await expect(lobby).toBeVisible();
  await page.getByTestId('lobby-start').click();
  await expect(page.getByTestId('world')).toBeVisible(); expect(await hash()).toBe('#/berlin');
  expect(errors).toEqual([]);
});

test('the menu says that there is an update until its page has been read', async ({ page }) => {
  const errors = await open(page); await page.keyboard.press('Enter');
  const news = page.getByTestId('menu-news'); await expect(news).toContainText('NEU');
  await news.click(); await expect(page.getByTestId('news')).toContainText('Alexanderplatz');
  await page.keyboard.press('Escape'); await expect(news).toBeVisible(); await expect(news).not.toContainText('NEU');
  expect(errors).toEqual([]);
});
