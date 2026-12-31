import { expect, type Page, test } from '@playwright/test';
import { serve } from './economy.kit';
import { put, SLOW, worldLive } from './helpers';

const D = 'alexanderplatz', BOX = { x: 2318, z: -227 };
let server: Awaited<ReturnType<typeof serve>>;
test.beforeEach(async () => { server = await serve(); });
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); const wrong = server.wrong(); await server.close(); expect(wrong).toEqual([]); });
const levels = (page: Page) => page.evaluate((d) => (window as unknown as { __world: { view: { districts: { levels(id: string): Record<string, number> } } } }).__world.view.districts.levels(d), D);
const near = (page: Page, x: number, z: number) => page.evaluate(([x, z]) => (window as unknown as { __world: { view: { districts: { at(x: number, z: number, c: string): number } } } }).__world.view.districts.at(x, z, 'strom'), [x, z]);
const berlin = async (page: Page) => { await page.goto('./?debug#/berlin'); await worldLive(page); await expect(page.getByTestId('world-online')).toContainText('Berlin B1', { timeout: 20_000 * SLOW }); };

test('Alexanderplatz: something is repaired on the spot, everybody sees it, and the light goes on there without a film', async ({ page }) => {
  test.slow();
  const anna = await server.join('Anna'), errors = await server.lead(page, anna); await berlin(page);
  // without anybody having done something it is dark
  expect(await levels(page)).toMatchObject({ strom: 0, haus: 0, leute: 0 });
  await put(page, BOX.x, BOX.z, 0); await expect(page.getByTestId('life-chip')).toContainText('Die tote Stadt');
  await expect(page.getByTestId('world-use')).toContainText('Sicherung wechseln'); await page.keyboard.press('KeyE');
  await expect.poll(async () => (await levels(page)).strom).toBeCloseTo(0.04); await expect(page.getByTestId('world-use')).toHaveCount(0);
  // around it everything wakes up bit by bit, and nobody loses the control meanwhile; further away it stays dark
  await expect(page.getByRole('button', { name: 'Überspringen' })).toHaveCount(0); await expect.poll(() => near(page, BOX.x, BOX.z), { timeout: 60_000 * SLOW }).toBe(1); expect(await near(page, 2434, -214)).toBeLessThan(0.1);
  expect((await anna.get('/life')).districts).toMatchObject([{ mine: 4, done: ['kasten'], lit: { kasten: 1 } }]);

  // others have been busy: the server says so, and it happens around whoever stands there
  server.life([50, 50, 50, 50, 50, 50, 50]); await expect.poll(async () => (await levels(page)).natur, { timeout: 60_000 * SLOW }).toBeCloseTo(0.5);
  await expect(page.getByTestId('life-chip')).toHaveAttribute('data-stage', '2'); await expect(page.getByTestId('life-chip')).toContainText('50 %');

  await page.getByTestId('life-chip').click(); await expect(page.getByTestId('office-life')).toContainText('Dein Beitrag: 4 Punkte. Heute 4 von 24.'); await expect(page.locator('[data-spot=kasten]')).toHaveAttribute('data-done', 'true'); await expect(page.locator('[data-cat=strom]')).toHaveAttribute('data-percent', '50');
  await page.keyboard.press('Escape'); await expect(page.getByTestId('office')).toHaveCount(0);
  await page.keyboard.press('KeyP'); await expect(page.locator('.map-part')).toContainText('50 %'); await expect(page.locator('.map-mend')).toHaveCount(13); await page.locator('.map-part').click(); await expect(page.getByTestId('map-part')).toContainText('Neues Leben');
  expect(errors).toEqual([]);
});

test('Alexanderplatz: without a server nothing is broken', async ({ page }) => {
  await server.lead(page, await server.join('Anna')); await page.route('http://localhost:8080/**', (r) => r.abort()); await page.routeWebSocket(/^ws:\/\/localhost:8080/, () => {}); await page.goto('./?debug#/berlin'); await worldLive(page);
  expect(await levels(page)).toMatchObject({ strom: 1, natur: 1, klang: 1 }); await put(page, BOX.x, BOX.z, 0); await page.waitForTimeout(1500); await expect(page.getByTestId('life-chip')).toHaveCount(0); await expect(page.getByTestId('world-use')).toHaveCount(0);
});
