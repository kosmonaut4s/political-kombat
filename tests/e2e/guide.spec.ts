import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, worldLive as ready } from './helpers';

interface Bot { x: number; z: number; there: boolean }
interface W { __world: { mover: { x: number; z: number; heading: number }; camera: { yaw: number }; view: { life: { taxi: { phase: string; x: number; z: number }; robots: { all: Bot[]; lead: { who: Bot } | null; talk(b: Bot): void } } } } }
const berlin = (page: Page) => open(page, {}, { path: '#/berlin', shows: 'world' });
/** Next to a robot that waits, as soon as one is there. */
const meet = async (page: Page) => {
  const some = () => page.evaluate(() => (window as unknown as W).__world.view.life.robots.all.some((b) => b.there));
  await expect.poll(some, { timeout: 60_000 * SLOW }).toBe(true);
  await page.evaluate(() => { const w = (window as unknown as W).__world, { robots } = w.view.life, b = robots.all.find((e) => e.there)!; robots.talk(b); Object.assign(w.mover, { x: b.x + 1.2, z: b.z + 0.5 }); });
  await expect(page.getByTestId('world-use')).toContainText(/Roboter fragen/i); await page.keyboard.press('KeyE'); await expect(page.getByTestId('guide')).toBeVisible();
};
const phase = (page: Page) => page.evaluate(() => (window as unknown as W).__world.view.life.taxi.phase);

test('guide: a robot gives tips, fills up energy and leads the way, for credits', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  await page.addInitScript(() => { if (!localStorage.getItem('political-kombat/energy/1')) localStorage.setItem('political-kombat/energy/1', JSON.stringify({ energy: 4, at: Date.now() })); });
  const errors = await berlin(page), credits = page.getByTestId('world-credits'), energy = page.getByTestId('world-energy'); await ready(page);
  await expect(credits).toContainText('100'); expect(Number(await energy.getAttribute('data-energy'))).toBeLessThan(10);
  await meet(page); const said = page.getByTestId('guide-said'), first = await said.innerText();
  await page.getByTestId('guide-tip').click(); await expect(said).not.toHaveText(first);
  await page.getByTestId('guide-energy').click(); await expect(energy).toHaveAttribute('data-energy', '100'); await expect(page.getByTestId('guide-energy')).toBeDisabled();
  await page.getByTestId('guide-rival').click(); await expect(page.getByTestId('guide')).toBeHidden(); await expect(page.getByTestId('guide-way')).toBeVisible({ timeout: 30_000 * SLOW });
  await expect(credits).toContainText('55');
  expect(errors).toEqual([]);
});

test('guide: a robot becomes a taxi and flies to a place that is chosen on the map', async ({ page }) => {
  test.setTimeout(200_000 * SLOW);
  const errors = await berlin(page), credits = page.getByTestId('world-credits'); await ready(page); await meet(page);
  await page.getByTestId('guide-taxi').click(); await expect.poll(() => phase(page), { timeout: 60_000 * SLOW }).toBe('wait');
  // nothing is paid before it flies
  await expect(credits).toContainText('100');
  await page.evaluate(() => { const { mover: m, view: { life: { taxi: t } } } = (window as unknown as W).__world, a = Math.atan2(m.x - t.x, m.z - t.z); Object.assign(m, { x: t.x + Math.sin(a) * 3.6, z: t.z + Math.cos(a) * 3.6 }); });
  await expect(page.getByTestId('world-use')).toContainText(/Ins Taxi steigen/i); await page.keyboard.press('KeyE');
  const map = page.getByTestId('world-map'); await expect(map).toHaveAttribute('data-ready', 'true', { timeout: 60_000 * SLOW }); await expect(page.getByTestId('map-go')).toBeHidden();
  const box = (await map.boundingBox())!; await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.62); await expect(page.getByTestId('map-goal')).toBeVisible();
  const from = await page.evaluate(() => { const { x, z } = (window as unknown as W).__world.mover; return { x, z }; });
  await page.getByTestId('map-go').click(); await expect(map).toBeHidden(); await expect(credits).toContainText('60'); await expect.poll(() => phase(page)).toBe('fly');
  await page.keyboard.press('KeyE'); await expect.poll(() => phase(page), { timeout: 90_000 * SLOW }).toMatch(/back|none/);
  const to = await page.evaluate(() => { const { x, z } = (window as unknown as W).__world.mover; return { x, z }; }); expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(25);
  // and it can be asked again
  await expect.poll(() => phase(page), { timeout: 60_000 * SLOW }).toBe('none');
  expect(errors).toEqual([]);
});
