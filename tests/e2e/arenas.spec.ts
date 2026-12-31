import { expect, type Page, test } from '@playwright/test';
import { serve } from './economy.kit';
import { finish, put, SLOW, streetLive, worldLive } from './helpers';

// the first one
const PLENUM = { id: 'plenum', x: -349, z: 11, yaw: 4.71 };
let server: Awaited<ReturnType<typeof serve>>;
test.beforeEach(async () => { server = await serve(); });
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); const wrong = server.wrong(); await server.close(); expect(wrong).toEqual([]); });
// drawn by the processor, the last six seconds of a fight take a minute
const over = async (page: Page, who: 0 | 1) => { await streetLive(page); await finish(page, who); await expect(page.getByTestId('street-result')).toBeVisible({ timeout: 120_000 * SLOW }); };
/** To the ring in front of the first arena, and its card open. */
const arrive = async (page: Page) => {
  await page.goto('./?debug#/berlin'); await worldLive(page);
  await put(page, PLENUM.x + Math.sin(PLENUM.yaw) * 2, PLENUM.z + Math.cos(PLENUM.yaw) * 2, PLENUM.yaw + Math.PI);
  await expect(page.getByTestId('world-use')).toContainText('Plenum im Freien', { timeout: 30_000 * SLOW });
  // right after the jump the ground of the ring may still be on its way
  await expect(async () => { await page.keyboard.press('KeyE'); await expect(page.getByTestId('challenge')).toBeVisible({ timeout: 3000 }); }).toPass({ timeout: 30_000 * SLOW });
};

test('arena: somebody buys it at its card, fights there for nothing, and nobody else gets it that week', async ({ page }) => {
  test.slow();
  const anna = await server.join('Anna'), bernd = await server.join('Bernd'), errors = await server.lead(page, anna), start = await anna.credits();
  await arrive(page); const card = page.getByTestId('challenge-arena'); await expect(card).toContainText('Diese Arena gehört noch niemandem');
  await page.getByTestId('arena-buy').click(); await expect(page.getByTestId('arena-sure')).toContainText('800'); expect(await anna.credits()).toBe(start);
  await page.getByTestId('arena-yes').click(); await expect(card).toContainText('Diese Arena gehört Dir'); expect(await anna.credits()).toBe(start - 800);
  expect(await bernd.do('/arenas/buy', { arena: PLENUM.id, price: 800 })).toMatchObject({ ok: false, error: 'taken' });
  await page.getByTestId('challenge-fight').click(); await streetLive(page); expect(await anna.credits()).toBe(start - 800);
  expect(errors).toEqual([]);
});

test('arena: its owner gets the entry once for each fight, another round costs it again, and whoever has nothing does not fight', async ({ page }) => {
  test.slow();
  const anna = await server.join('Anna'), bernd = await server.join('Bernd'), errors = await server.lead(page, anna);
  expect(await bernd.do('/arenas/buy', { arena: PLENUM.id, price: 800 })).toMatchObject({ ok: true });
  const start = await anna.credits(), owner = await bernd.credits(); let entries = 0, poor = false;
  await page.route('http://localhost:8080/arenas/enter', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    entries++; await new Promise((done) => setTimeout(done, 400));
    if (poor) await r.fulfill({ status: 409, json: { ok: false, error: 'poor' }, headers: { 'access-control-allow-origin': '*' } }); else await r.fallback();
  });
  await arrive(page);
  await expect(page.getByTestId('challenge-arena')).toContainText('Diese Arena gehört Bernd'); await expect(page.getByTestId('challenge-arena')).toContainText('Eintritt: 10 Credits');
  // pressed twice it is still one entry
  await page.getByTestId('challenge-fight').evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(page.getByTestId('challenge-fight')).toContainText('Einen Moment');
  await over(page, 1); expect(entries).toBe(1);
  await expect.poll(() => anna.credits()).toBe(start - 10 - 15); expect(await bernd.credits()).toBe(owner + 8);
  poor = true; await page.getByTestId('result-again').click();
  await expect(page.getByTestId('arena-refused')).toContainText('reichen deine Credits nicht'); await expect(page.getByTestId('street-result')).toBeVisible(); expect(await bernd.credits()).toBe(owner + 8);
  poor = false; await page.getByTestId('result-again').evaluate((b: HTMLElement) => { b.click(); b.click(); });
  await expect(page.getByTestId('street-result')).toHaveCount(0, { timeout: 15_000 * SLOW }); await streetLive(page);
  expect(entries).toBe(3); expect(await bernd.credits()).toBe(owner + 16);
  expect(errors.filter((e) => !e.includes('409'))).toEqual([]);
});

test('arena films: the first challenge, the last win and the purchase have one, each ends with Escape and comes once, and the entry is paid once', async ({ page }) => {
  test.slow();
  const anna = await server.join('Anna'), errors = await server.lead(page, anna), film = page.getByTestId('cutscene'), card = page.getByTestId('challenge'); let entries = 0;
  await page.addInitScript(() => {
    if (sessionStorage.getItem('films')) return;
    sessionStorage.setItem('films', '1');
    // on AUTO there are no films where the processor draws
    localStorage.setItem('political-kombat/settings/1', JSON.stringify({ graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'ON' }, audio: { master: 0 }, game: { encounters: false } }));
    localStorage.setItem('political-kombat/scenes/1', '{"arrived":true}'); localStorage.setItem('political-kombat/guide/1', '{"arenas":{"plenum":{"wins":4,"day":0}}}');
  });
  await page.route('http://localhost:8080/arenas/enter', (r) => { if (r.request().method() === 'POST') entries++; return r.fallback(); });
  // the city event comes by the clock, also in the middle of this
  const films = () => page.evaluate(() => (JSON.parse(localStorage.getItem('political-kombat/scenes/1')!) as { films: string[] }).films.filter((f) => !f.startsWith('fest')));
  const plays = async () => { await expect(film).toHaveAttribute('data-state', 'playing', { timeout: 90_000 * SLOW }); await expect(page.locator('.film-line')).not.toBeEmpty({ timeout: 30_000 * SLOW }); };
  await page.goto('./?debug#/berlin'); await worldLive(page);
  await put(page, PLENUM.x + Math.sin(PLENUM.yaw) * 2, PLENUM.z + Math.cos(PLENUM.yaw) * 2, PLENUM.yaw + Math.PI);
  await expect(page.getByTestId('world-use')).toContainText('Plenum im Freien', { timeout: 30_000 * SLOW });
  await expect(async () => { await page.keyboard.press('KeyE'); await expect(film).toBeVisible({ timeout: 3000 }); }).toPass({ timeout: 30_000 * SLOW });
  await plays(); await expect(card).toHaveCount(0); expect(entries).toBe(0);
  await page.keyboard.press('Escape'); await expect(card).toBeVisible(); await expect(film).toHaveCount(0); expect(await films()).toEqual(['arena-plenum']);

  // whoever wins goes on, there is a rematch only for those who have lost
  await page.getByTestId('challenge-fight').click(); await streetLive(page); expect(entries).toBe(1); await finish(page, 0);
  await expect(film).toHaveAttribute('data-state', 'playing', { timeout: 120_000 * SLOW });
  await page.keyboard.press('Escape'); await expect(page.getByTestId('street-result')).toContainText('Titel verteidigt', { timeout: 30_000 * SLOW }); await expect(page.getByTestId('result-again')).toHaveCount(0); expect(await films()).toEqual(['arena-plenum', 'champion-plenum']);

  // straight to the card this time
  await page.reload(); await arrive(page); expect(await film.count()).toBe(0);
  await page.getByTestId('arena-buy').click(); await page.getByTestId('arena-yes').click(); await plays();
  await page.keyboard.press('Escape'); await expect(card).toBeVisible(); await expect(page.getByTestId('challenge-arena')).toContainText('Diese Arena gehört Dir'); expect(await films()).toEqual(['arena-plenum', 'champion-plenum', 'owner-plenum']);
  expect(errors).toEqual([]);
});
