import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

interface W { __world: { jumpTo(x: number, z: number, h: number): Promise<boolean>; mover: object; extras: { job?: { left: { x: number; z: number }[] } }[] } }
const jump = (page: Page, x: number, z: number, h = 0) => page.evaluate(([x, z, h]) => (window as unknown as W).__world.jumpTo(x, z, h), [x, z, h]);
const save = (page: Page, guide: object) => page.addInitScript((g) => { if (!localStorage.getItem('political-kombat/guide/1')) localStorage.setItem('political-kombat/guide/1', g); }, JSON.stringify(guide));

test('the map can be filtered: the picture stays where it is, the choice is kept, and what is locked says from when on', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), map = page.getByTestId('world-map'), filter = page.getByTestId('map-filter'), of = (layer: string) => map.locator(`.map-place[data-layer=${layer}]`); await worldLive(page);
  await page.keyboard.press('KeyP'); await expect(map).toBeVisible(); await expect(of('arenas')).toHaveCount(10); await expect(map.locator('.map-place[data-lock]').first()).toBeAttached(); await expect(of('files')).toHaveCount(0);
  const gate = map.locator('.map-place[data-place=gate]'), at = () => gate.evaluate((e: HTMLElement) => e.style.transform), was = await at();
  await page.keyboard.press('KeyF'); await expect(filter).toBeVisible(); await filter.locator('[role=switch][data-layer=arenas]').click(); await expect(of('arenas')).toHaveCount(0); await expect(gate).toBeAttached(); expect(await at()).toBe(was);
  await page.getByTestId('filter-none').click(); await expect(map.locator('.map-place[data-place]')).toHaveCount(0); await expect(map.locator('.map-rival')).toHaveCount(0);
  await page.getByTestId('filter-all').click(); await filter.locator('[role=switch][data-layer=locked]').click(); await expect(map.locator('.map-place[data-lock]')).toHaveCount(0);
  await page.keyboard.press('Escape'); await expect(filter).toHaveCount(0); await expect(map).toBeVisible(); await expect(page.getByTestId('map-filters')).toHaveAttribute('data-some', '1');
  await page.reload(); await worldLive(page); await page.keyboard.press('KeyP'); await expect(gate).toBeAttached(); await expect(map.locator('.map-place[data-lock]')).toHaveCount(0);
  await page.keyboard.press('KeyF'); await page.getByTestId('filter-all').click(); await page.getByTestId('filter-close').click();
  await map.locator('.map-place[data-place=gendarmenmarkt]').evaluate((e: HTMLElement) => e.click()); await expect(page.getByTestId('map-locked')).toContainText('Ab 3 % Stadtfortschritt');
  expect(errors).toEqual([]);
});

test('progress opens the city: a locked party stays shut, a job from the column of light counts and opens the next step', async ({ page }) => {
  test.setTimeout(180_000 * SLOW);
  // three places are 2.25 %, the first job makes it 3.75
  await save(page, { seen: ['gate', 'reichstag', 'potsdamer'] });
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), use = page.getByTestId('world-use'), job = page.getByTestId('job'); await worldLive(page);
  await jump(page, 2482.77, -211.2, 0.961 + Math.PI); await expect(use).toContainText('Club Planwirtschaft (ab 14 %)', { timeout: 60_000 * SLOW });
  await page.keyboard.press('KeyE'); await expect(page.getByTestId('world')).toContainText('Noch verschlossen. Ab 14 % Stadtfortschritt'); await expect(use).toContainText('ab 14 %');
  await jump(page, 35, 319); await expect(use).toContainText('Auftrag annehmen: Eilpost', { timeout: 60_000 * SLOW }); await page.keyboard.press('KeyE'); await expect(job).toHaveAttribute('data-left', '1');
  await page.evaluate(() => { const w = (window as unknown as W).__world; Object.assign(w.mover, w.extras.find((e) => e.job)!.job!.left[0]); });
  const news = page.getByTestId('unlocks'); await expect(news).toHaveAttribute('data-step', '1', { timeout: 30_000 * SLOW }); await expect(news).toContainText('Praktikum'); await expect(news).toContainText('Fundbüro');
  await page.keyboard.press('KeyP'); const market = page.locator('.map-place[data-place=gendarmenmarkt]'); await expect(market).toBeAttached(); await expect(market).not.toHaveAttribute('data-lock');
  await expect(page.locator('.map-place[data-place=auftrag-parcel]')).toHaveAttribute('data-done');
  expect(errors).toEqual([]);
});
