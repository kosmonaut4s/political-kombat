import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

const KEY = 'political-kombat/guide/1';
interface Body { clip: string; there: number }
interface W { __world: { jumpTo(x: number, z: number, heading: number): Promise<void>; press: { heard(what: string): void }; view: { people: { crowd: { regard: number; people: readonly Body[] } } } } }
const poll = (page: Page) => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '{}') as { poll?: number }).poll, KEY);

test('the poll: whoever waves is waved back at and goes up, whoever hits somebody goes down, and it is still known after a reload', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  // today is counted already, in case it is a Sunday
  await page.addInitScript((k) => { const d = new Date(); if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ poll: 59, sunday: Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) })); }, KEY);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), sign = page.getByTestId('poll'), value = page.getByTestId('world-poll'); await worldLive(page); await expect(value).toHaveText('59 %'); await expect(sign).toBeHidden();
  await page.evaluate(() => (window as unknown as W).__world.jumpTo(-22, 296, 3.14)); await expect.poll(() => page.evaluate(() => (window as unknown as W).__world.view.people.crowd.people.filter((p) => p.there === 1).length), { timeout: 40_000 * SLOW }).toBeGreaterThan(5);
  const wave = async () => { await page.getByTestId('world-emotes').click(); await page.locator('[data-emote=winken]').click(); };
  await wave(); await expect(sign).toHaveAttribute('data-n', '60'); await expect(sign).toContainText(/Beliebt/i); await expect(value).toHaveText('60 %'); expect(await page.evaluate(() => (window as unknown as W).__world.view.people.crowd.regard)).toBeGreaterThan(0);
  const back = () => page.evaluate(() => (window as unknown as W).__world.view.people.crowd.people.some((p) => p.clip === 'wave'));
  await expect(async () => { if (!(await back())) await wave(); await expect.poll(back, { timeout: 4000 * SLOW }).toBe(true); }).toPass({ timeout: 60_000 * SLOW });
  await page.evaluate(() => (window as unknown as W).__world.press.heard('struck')); await expect(sign).toContainText('▼ 5'); await expect.poll(() => poll(page)).toBe(55); await expect(sign).toBeHidden({ timeout: 15_000 * SLOW });
  await page.reload(); await worldLive(page); await expect(value).toHaveText('55 %'); await page.getByTestId('world-office').click(); await page.getByTestId('office-tab-life').click(); await expect(page.getByTestId('poll-box')).toContainText(/55 %.*Geht so/i);
  expect(errors).toEqual([]);
});
