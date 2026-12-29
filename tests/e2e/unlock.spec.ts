import { expect, type Page, test } from '@playwright/test';
import { finishAtOnce, live, open, serverless, worldLive, SLOW } from './helpers';

/** Where the game has kept what somebody has reached since its first version, on the live site as here. */
const KEY = 'political-kombat/progress/1', built = { timeout: 60_000 * SLOW }, ON = { graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'ON' } };
/** Progress as the game itself writes it down, with so many chapters of the story done. */
const saved = (story: number) => ({ fights: story + 4, wins: story, finishers: 2, combo: 7, tournaments: 0, story, arcade: { merz: 1 }, survival: { best: 3, by: 'scholz' } });
const keep = (page: Page, story: number) => page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, JSON.stringify(saved(story))] as const);
const chapters = (page: Page) => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '{}') as { story?: number }).story, KEY);
const hash = (page: Page) => page.evaluate(() => location.hash);

test('unlock: the tenth fight of the story, really won, opens Berlin', async ({ page }) => {
  test.slow();
  await keep(page, 9);
  const errors = await open(page, ON, { path: '#/berlin', shows: 'story', first: true, solved: false }), view = page.getByTestId('cutscene'), onward = page.getByRole('button', { name: 'Nach Berlin' });
  // nine chapters are not enough: the address of the city leads to the chapters, and nothing there leads on
  expect(await hash(page)).toBe('#/story?berlin'); await expect(onward).toHaveCount(0);
  await page.getByTestId('story').locator('.agenda-row').nth(9).click();
  await expect(view).toHaveAttribute('data-state', 'playing', built);
  await page.keyboard.press('Escape');
  await expect(view).toHaveAttribute('data-state', 'over');
  await expect(page.getByTestId('story-fight')).toBeFocused();
  await page.keyboard.press('Enter');
  await live(page);
  await finishAtOnce(page, 0);
  // the win is written down where the gate of the city reads it
  await expect.poll(() => chapters(page)).toBe(10);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(view).toHaveAttribute('data-state', 'playing', built);
  await page.getByTestId('scene-skip').click();
  await onward.first().click();
  await expect(page.getByTestId('world')).toBeVisible(); expect(await hash(page)).toBe('#/berlin');
  // whoever arrives for the first time is shown a film; it ends, and the city is there to walk in
  await expect(view).toHaveAttribute('data-state', 'playing', { timeout: 90_000 * SLOW });
  await page.keyboard.press('Escape');
  await expect(view).toHaveCount(0);
  await worldLive(page);
  // and it stays open: the address leads into the city from now on
  await page.reload();
  await worldLive(page); expect(await hash(page)).toBe('#/berlin');
  expect(errors).toEqual([]);
});

test('unlock: a finished story as the live game stored it opens Berlin at once', async ({ page }) => {
  await keep(page, 10);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world', solved: false });
  await worldLive(page); expect(await hash(page)).toBe('#/berlin');
  // nothing of what was reached is lost on the way
  expect(await page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? '{}') as unknown, KEY)).toMatchObject({ wins: 10, story: 10, arcade: { merz: 1 }, survival: { best: 3, by: 'scholz' } });
  expect(errors).toEqual([]);
});

test('unlock: the admin opens Berlin for everybody and closes it again', async ({ page }) => {
  await keep(page, 2);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'story', solved: false });
  await serverless(page, { berlinFree: true });
  await page.evaluate(() => { location.hash = '#/berlin'; });
  await worldLive(page); expect(await hash(page)).toBe('#/berlin');
  // one thing to learn at a time, and gone once it is done
  const tip = page.getByTestId('control-tip');
  await expect(tip).toHaveAttribute('data-tip', 'walk');
  await page.keyboard.down('KeyS'); await expect(tip).not.toHaveAttribute('data-tip', 'walk', { timeout: 20_000 * SLOW }); await page.keyboard.up('KeyS');
  await tip.getByRole('button').click(); await expect(tip).toHaveCount(0);
  await page.keyboard.press('KeyH'); await expect(page.getByTestId('key-list')).toContainText('Rennen');
  await serverless(page, { berlinFree: false });
  await page.reload();
  await expect(page.getByTestId('story')).toBeVisible();
  expect(errors).toEqual([]);
});
