import { expect, type Page, test } from '@playwright/test';
import { live, open } from './helpers';

/** What ?debug shows of the stage behind the menus. */
interface Stage { stage: { mood: string; theatre: { cast: { id: string }[]; bout: unknown; director: { calm: boolean } } }; step(seconds: number): void }
const menu = (page: Page) => page.evaluate(() => { const m = (window as unknown as { __menu?: Stage | null }).__menu; return m ? { mood: m.stage.mood, cast: m.stage.theatre.cast.map((p) => p.id), calm: m.stage.theatre.director.calm } : null; });
const mood = async (page: Page) => (await menu(page))?.mood ?? null;
const up = { timeout: process.env.CI ? 90_000 : 45_000 };
const ON = { graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'ON' } };

test('living menu: opening, answers to every entry, and it makes room for a fight', async ({ page }) => {
  const errors = await open(page, ON), nav = page.getByRole('navigation', { name: 'Hauptmenü' });
  await expect.poll(() => mood(page), up).toBe('title');
  expect((await menu(page))!.cast).toEqual(expect.arrayContaining(['trump', 'putin', 'zelensky']));
  await page.keyboard.press('Enter');
  // the opening belongs to the stage alone; any key ends it, and the same key does nothing else
  await expect(page.getByTestId('opening')).toBeVisible();
  await expect(nav).toBeHidden();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('opening')).toHaveCount(0);
  await expect(nav).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe('#/menue');
  expect(await page.evaluate(() => localStorage.getItem('political-kombat/opening/1'))).toBe('true');
  // pointer and keyboard both steer it
  for (const [name, m] of [[/Fight/, 'fight'], [/Training/, 'training'], [/Arena Select/, 'arenas'], [/Settings/, 'quiet']] as const) {
    await page.getByRole('button', { name }).hover();
    await expect.poll(() => mood(page), up).toBe(m);
  }
  await page.getByRole('button', { name: /Story Mode/ }).focus();
  await expect.poll(() => mood(page), up).toBe('story');
  await expect(page.getByText('Ein Pult fehlt')).toBeVisible();
  // the preview of the selection needs the picture for itself, afterwards the menu goes on
  await page.getByRole('button', { name: /Character Select/ }).click();
  await expect.poll(() => mood(page), up).toBeNull();
  await page.getByRole('button', { name: /zurück/i }).first().click();
  await expect.poll(() => mood(page), up).not.toBeNull();
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await page.getByTestId('confirm').click(); await page.getByTestId('confirm').click(); await page.getByTestId('confirm-arena').click();
  await live(page);
  expect(await menu(page)).toBeNull();
  expect(errors).toEqual([]);
});

test('living menu: two really fight in it', async ({ page }) => {
  const errors = await open(page, ON);
  await expect.poll(async () => (await menu(page))?.cast.length ?? 0, up).toBeGreaterThanOrEqual(5);
  await page.keyboard.press('Enter'); await expect(page.getByTestId('opening')).toBeVisible(); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: /Fight/ }).hover();
  await expect.poll(() => mood(page), up).toBe('fight');
  const blows = await page.evaluate(() => {
    const m = (window as unknown as { __menu: Stage }).__menu; let hits = 0;
    for (let i = 0; i < 1500 && hits < 3; i++) { m.step(1 / 60); const b = m.stage.theatre.bout as { state: { events: { t: string }[] } } | null; if (b) hits += b.state.events.filter((e) => e.t === 'hit' || e.t === 'block').length; }
    return hits;
  });
  expect(blows).toBeGreaterThanOrEqual(3);
  expect(errors).toEqual([]);
});

test('calm menu: with reduced motion there is neither an opening nor a ride', async ({ page }) => {
  await open(page, { graphics: { quality: 'LOW', reducedMotion: true, liveMenu: 'ON' } });
  await expect.poll(() => mood(page), up).toBe('title');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toBeVisible();
  await expect(page.getByTestId('opening')).toHaveCount(0);
  expect((await menu(page))!.calm).toBe(true);
});

test('without a graphics chip the painted picture stays', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu').locator('.cast img').first()).toBeVisible();
  await page.waitForTimeout(2500);
  expect(await menu(page)).toBeNull();
  await expect(page.getByTestId('live-stage')).toHaveCount(0);
  expect(errors).toEqual([]);
});
