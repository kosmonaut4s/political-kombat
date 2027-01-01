import { expect, type Page, test } from '@playwright/test';
import { film, finish, live, open } from './helpers';

/** What ?debug shows of the stage behind the menus. */
interface Stage { stage: { mood: string; update(dt: number): void; theatre: { cast: { id: string }[]; bout: unknown; director: { calm: boolean } } }; step(seconds: number): void }
const menu = (page: Page) => page.evaluate(() => { const m = (window as unknown as { __menu?: Stage | null }).__menu; return m ? { mood: m.stage.mood, cast: m.stage.theatre.cast.map((p) => p.id), calm: m.stage.theatre.director.calm } : null; });
const mood = async (page: Page) => (await menu(page))?.mood ?? null;
const up = { timeout: process.env.CI ? 90_000 : 45_000 };
const ON = { graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'ON' } };

test('living menu: opening, answers to every entry, and it makes room for a fight', async ({ page }) => {
  test.slow();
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
  // the painted picture below is no longer put together for nothing
  await expect(page.locator('.still')).toBeHidden();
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
  // regression: after the opening remounts the nav, a click must still navigate
  await expect.poll(() => page.evaluate(() => location.hash), up).toBe('#/kandidaten');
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
    // the time goes on without a picture for every moment: hundreds of them would keep a computer without a graphics chip busy long after this test
    m.step(0);
    for (let i = 0; i < 1500 && hits < 3; i++) { m.stage.update(1 / 60); const b = m.stage.theatre.bout as { state: { events: { t: string }[] } } | null; if (b) hits += b.state.events.filter((e) => e.t === 'hit' || e.t === 'block').length; }
    return hits;
  });
  expect(blows).toBeGreaterThanOrEqual(3);
  expect(errors).toEqual([]);
});

test('calm menu: with reduced motion there is neither an opening nor a ride', async ({ page }) => {
  const errors = await open(page, { graphics: { quality: 'LOW', reducedMotion: true, liveMenu: 'ON' } });
  await expect.poll(() => mood(page), up).toBe('title');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('navigation', { name: 'Hauptmenü' })).toBeVisible();
  await expect(page.getByTestId('opening')).toHaveCount(0);
  expect((await menu(page))!.calm).toBe(true);
  expect(errors).toEqual([]);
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

const MOVING = { graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'OFF' } };
/** Has the figure of this side been loaded and come in? */
const seen = (page: Page, side: 0 | 1) => page.evaluate((i) => { const v = (window as unknown as { __preview?: { slots: { show: unknown; waits: boolean }[] } | null }).__preview; return !!v?.slots[i].show && !v.slots[i].waits; }, side);

test('selection: whoever is chosen shows themselves first, and nobody has to wait for it', async ({ page }) => {
  const errors = await open(page, MOVING), confirm = page.getByTestId('confirm'), stamps = page.getByText('Aufgestellt', { exact: true }), hash = () => page.evaluate(() => location.hash);
  await page.keyboard.press('Enter'); await expect(page.getByTestId('menu')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await expect.poll(() => seen(page, 0), up).toBe(true); await expect(stamps).toHaveCount(0);
  await confirm.click(); await expect(stamps).toHaveCount(1);
  await expect.poll(() => seen(page, 1), up).toBe(true);
  // the second one is on their way out of this screen: that can be taken back, waited for or cut short
  // all of it inside the page: without a graphics card the way there and back takes longer than the figure shows itself
  expect(await confirm.evaluate(async (button: HTMLElement) => {
    const tick = () => new Promise((yes) => { setTimeout(yes, 0); }), now = () => `${[...document.querySelectorAll('.card-stamp')].length} ${location.hash}`;
    button.click(); await tick(); const going = now();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })); await tick();
    return [going, now()];
  })).toEqual(['2 #/auswahl', '1 #/auswahl']);
  await expect(stamps).toHaveCount(1);
  await page.waitForTimeout(1600); expect(await hash()).toBe('#/auswahl');
  await confirm.click(); await expect.poll(hash).toBe('#/ort');
  await page.keyboard.press('Escape'); await expect.poll(() => seen(page, 0), up).toBe(true);
  expect(errors).toEqual([]);
});

test('a match begins and ends with a film, and a key cuts both short', async ({ page }) => {
  const errors = await open(page, MOVING);
  await page.keyboard.press('Enter'); await expect(page.getByTestId('menu')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await page.getByTestId('confirm').click(); await page.getByTestId('confirm').dblclick(); await page.getByTestId('confirm-arena').click();
  await live(page);
  await expect.poll(async () => (await film(page)).pf, up).toBeGreaterThan(24);
  expect(await film(page)).toMatchObject({ entrance: true, finale: false, phase: 'intro' });
  await page.keyboard.press('KeyJ');
  await expect.poll(async () => (await film(page)).phase).not.toBe('intro');
  expect((await film(page)).entrance).toBe(false);
  await finish(page, 0);
  await expect.poll(async () => (await film(page)).pf, up).toBeGreaterThan(24);
  expect(await film(page)).toMatchObject({ finale: true, phase: 'over' });
  await expect(page.getByTestId('results')).toHaveCount(0);
  await page.keyboard.press('KeyJ');
  await expect(page.getByTestId('results')).toBeVisible();
  expect((await film(page)).pf).toBeLessThan(250);
  expect(errors).toEqual([]);
});
