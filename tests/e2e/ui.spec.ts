import { expect, test } from '@playwright/test';
import { open, serverless } from './helpers';

const menu = async (page: Parameters<typeof open>[0]) => { await page.keyboard.press('Enter'); await expect(page.getByTestId('menu')).toBeVisible(); };

test('arrow keys stay in the field somebody is writing in', async ({ page }) => {
  await open(page);
  await menu(page);
  await page.evaluate(() => { location.hash = '#/feedback'; });
  const text = page.getByRole('textbox', { name: 'Nachricht' });
  await text.click();
  await page.keyboard.type('Hallo');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowDown');
  await expect(text).toBeFocused();
  await page.keyboard.press('End'); await page.keyboard.press('ArrowLeft'); await page.keyboard.type('X');
  await expect(text).toHaveValue('HallXo');
  await page.evaluate(() => { location.hash = '#/online'; });
  const code = page.getByRole('textbox', { name: 'Raumcode' });
  await code.click();
  await page.keyboard.type('ABC'); await page.keyboard.press('ArrowLeft'); await page.keyboard.type('X');
  await expect(code).toHaveValue('ABXC');
  // up and down have no other use in a single line and still lead on
  await page.keyboard.press('ArrowUp');
  await expect(code).not.toBeFocused();
});

test('whoever has left the menu is not pulled into the fight', async ({ page }) => {
  await open(page);
  await menu(page);
  await page.evaluate(() => { document.querySelector<HTMLElement>('.menu-row')!.click(); location.hash = '#/feedback'; });
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => location.hash)).toBe('#/feedback');
});

test('a figure chosen at random with the key is the one that Enter confirms', async ({ page }) => {
  await open(page);
  await menu(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await page.keyboard.press('ArrowRight');
  const active = () => page.locator('.tile[data-active=true]').getAttribute('data-char');
  for (let i = 0; i < 4; i++) {
    const before = await active();
    await page.keyboard.press('r');
    await expect.poll(active).not.toBe(before);
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.char)).toBe(await active());
  }
  const chosen = await active();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('select')).toHaveAttribute('data-step', '1');
  await expect(page.locator('.tile', { has: page.locator('.tile-p1') })).toHaveAttribute('data-char', chosen!);
});

test('names fit on their tiles on the usual screens', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { location.hash = '#/kandidaten'; });
  for (const [width, height] of [[1024, 576], [1280, 720], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => { const r = document.createRange(); return [...document.querySelectorAll('.tile .title')].filter((e) => { r.selectNodeContents(e); return r.getBoundingClientRect().width > e.getBoundingClientRect().width; }).map((e) => e.textContent); }), `${width} × ${height}`).toEqual([]);
  }
});

test('coming back to the menu twenty times leaves the picture of the game alive', async ({ page }) => {
  await page.addInitScript(() => {
    const all: WebGL2RenderingContext[] = [], get = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => RenderingContext | null;
    (window as unknown as { __gl: typeof all }).__gl = all;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) { const c = get.apply(this, a); if (c instanceof WebGL2RenderingContext && !all.includes(c)) all.push(c); return c; } as never;
  });
  await open(page);
  await menu(page);
  const alive = () => page.evaluate(() => (window as unknown as { __gl: WebGL2RenderingContext[] }).__gl.map((c) => !c.isContextLost()));
  await expect.poll(async () => (await alive()).length).toBeGreaterThan(1);
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => { location.hash = '#/einstellungen'; });
    await expect(page.getByTestId('menu')).toBeHidden();
    await page.evaluate(() => { location.hash = '#/menue'; });
    await expect(page.locator('.menu-hud-canvas')).toHaveCount(1);
  }
  const all = await alive();
  expect(all.length, 'jeder Besuch legt eine eigene Leinwand an').toBeGreaterThan(18);
  expect(all[0], 'die Leinwand des Spiels').toBe(true);
  expect(all.filter(Boolean).length, 'was danach noch lebt').toBeLessThanOrEqual(2);
});

test('an announcement does not take the place of the satire notice', async ({ page }) => {
  await open(page);
  await serverless(page, { announcement: 'Heute Abend Turnier' });
  await menu(page);
  await expect(page.getByText('Heute Abend Turnier')).toBeVisible();
  await expect(page.getByText('Fiktive politische Satire')).toBeVisible();
});
