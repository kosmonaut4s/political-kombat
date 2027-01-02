import { expect, test, type Page } from '@playwright/test';
import { open, SLOW } from './helpers';

const KEY = 'political-kombat/rocket/1', WHOLE = { begun: true, got: ['anzug', 'helm', 'sauerstoff'], built: 10, suited: true, fuel: 100, checked: true, aloft: null, starts: 0, been: [], flights: 0 };
/** Once only, so that a page that is loaded anew finds what the game has kept. */
const own = (page: Page, more: object) => page.addInitScript(([k, v]) => { if (!sessionStorage.getItem('own')) { sessionStorage.setItem('own', '1'); localStorage.setItem(k, v); } }, [KEY, JSON.stringify({ ...WHOLE, ...more })]);
const kept = (page: Page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}') as typeof WHOLE, KEY);
const live = (page: Page) => expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live', { timeout: 60_000 * SLOW });
/** To the desk of the space port, as if one had walked there. */
const desk = async (page: Page) => {
  await live(page); await expect(async () => { await page.evaluate(() => { Object.assign((window as unknown as { __world: { mover: object } }).__world.mover, { x: -430.5, z: -308.6, y: 3.3 }); }); await page.keyboard.press('KeyE'); await expect(page.getByTestId('rocket-fly-lobby')).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 40_000 * SLOW });
};

test('nobody takes off by typing an address', async ({ page }) => {
  await own(page, {}); const errors = await open(page, {}, { path: '#/flug/lobby', shows: 'world', solved: true });
  expect(page.url()).toContain('#/berlin'); await expect(page.getByTestId('flight')).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#/flug/mars'; }); await expect(page.getByTestId('flight')).toHaveCount(0); await expect.poll(() => page.url()).not.toContain('flug'); expect(errors).toEqual([]);
});

test('whoever comes from PixelMine steers, lands in Berlin and may come from anywhere', async ({ page }) => {
  await own(page, { begun: false, built: 0, got: [], suited: false, fuel: 0, checked: false }); const errors = await open(page, {}, { path: '#/flug/berlin?von=unsinn', shows: 'flight', solved: true }), bar = page.getByTestId('flight-bar'), width = () => bar.evaluate((e) => parseFloat(e.style.width) || 0);
  await expect(page.getByTestId('flight-veil')).toHaveCount(0, { timeout: 40_000 * SLOW }); await page.keyboard.down('KeyD'); await page.keyboard.down('KeyW'); await expect.poll(width, { timeout: 30_000 * SLOW }).toBeGreaterThan(4); await page.keyboard.up('KeyW'); await page.keyboard.up('KeyD');
  await expect(page.getByTestId('flight-board')).toContainText('Treibstoff'); await page.getByTestId('flight-skip').click(); await live(page); await expect.poll(async () => (await kept(page)).been).toEqual(['lobby']); expect((await kept(page)).aloft).toBeNull(); expect(errors).toEqual([]);
});

test('PixelMine does not answer: back in Berlin with a full tank', async ({ page }) => {
  await own(page, { aloft: 'lt', fuel: 0, checked: false, starts: 1, flights: 1 }); await page.route(/:8090\//, (r) => r.abort()); await open(page, {}, { path: '#/flug/lt', shows: 'flight', solved: true });
  await page.getByTestId('flight-skip').click(); await page.getByTestId('flight-back').click({ timeout: 20_000 * SLOW }); await live(page); await expect.poll(async () => { const r = await kept(page); return [r.aloft, r.fuel, r.checked]; }).toEqual([null, 100, true]);
});

test('PixelMine answers: over there the rocket arrives', async ({ page }) => {
  await own(page, { aloft: 'lobby', fuel: 0, checked: false, starts: 1, flights: 1 }); await page.route(/:8090\//, (r) => r.fulfill({ contentType: 'text/html', body: '<title>PixelMine</title>' })); await open(page, {}, { path: '#/flug/lobby', shows: 'flight', solved: true });
  await page.getByTestId('flight-skip').click(); await page.waitForURL(/:8090\/\?berlin=lobby$/, { timeout: 20_000 * SLOW });
});

test('a flight that was broken off costs nothing', async ({ page }) => {
  await own(page, { aloft: 'lobby', fuel: 0, checked: false, starts: 1, flights: 1 }); const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await live(page); await expect.poll(async () => { const r = await kept(page); return [r.aloft, r.fuel]; }, { timeout: 20_000 * SLOW }).toEqual([null, 100]); expect(errors).toEqual([]);
});

for (const [what, more, can] of [['without all parts', { built: 9, fuel: 0, checked: false }, false], ['without fuel', { fuel: 40 }, false], ['without a test of its systems', { checked: false }, false], ['without a suit', { suited: false }, false], ['with everything', {}, true]] as const) test(`the rocket ${what} ${can ? 'takes off' : 'stays where it is'}`, async ({ page }) => {
  await own(page, more); const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await desk(page); const fly = page.getByTestId('rocket-fly-lobby');
  if (!can) { await expect(fly).toBeDisabled(); await expect(page.getByTestId('rocket-fly-lt')).toBeDisabled(); expect(errors).toEqual([]); return; }
  await fly.click(); await expect(page.getByTestId('flight')).toBeVisible({ timeout: 30_000 * SLOW }); const r = await kept(page); expect([r.aloft, r.fuel, r.starts, r.flights]).toEqual(['lobby', 0, 1, 1]); expect(errors).toEqual([]);
});
