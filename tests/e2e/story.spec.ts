import { expect, type Page, test } from '@playwright/test';
import { film, finishAtOnce, live, open } from './helpers';

/** What ?debug shows of a scene of the story. */
interface Shown { scene: { beat: number; length: number; line: string | null; paused: boolean; done: boolean; state(): unknown; theatre: { time: number } }; step(seconds: number): void }
const scene = (page: Page) => page.evaluate(() => { const s = (window as unknown as { __scene?: Shown | null }).__scene?.scene; return s ? { beat: s.beat, line: s.line, paused: s.paused, done: s.done, time: s.theatre.time } : null; });
/** Plays on by so many seconds at once and then stands still: every moment as a picture would keep a computer without a graphics chip busy for minutes. */
const step = (page: Page, seconds: number) => page.evaluate((s) => (window as unknown as { __scene: Shown }).__scene.step(s), seconds);
const built = { timeout: process.env.CI ? 120_000 : 60_000 };
const ON = { graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'ON' } }, STORY = { path: '#/story', shows: 'story' };

test('story: a chapter is told on the stage, before and after the fight', async ({ page }) => {
  const errors = await open(page, ON, STORY), view = page.getByTestId('cutscene');
  await page.getByTestId('story').locator('.agenda-row').first().click();
  await expect(view).toHaveAttribute('data-state', 'playing', built);
  await step(page, 2);
  await expect(page.getByText('Berlin, 3:14 Uhr.')).toBeVisible();
  // it stands still for as long as somebody wants, also when the tab goes to the background, and goes on where it was
  await page.getByTestId('scene-pause').click();
  await expect(view).toHaveAttribute('data-paused', 'true');
  const still = await scene(page); await step(page, 3); expect((await scene(page))!.time).toBe(still!.time);
  await page.getByRole('button', { name: 'Fortsetzen' }).click();
  await expect(view).not.toHaveAttribute('data-paused', 'true');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { value: false, configurable: true }); });
  await expect(view).toHaveAttribute('data-paused', 'true');
  // the first press lets it go on, the next one turns the page
  await page.getByTestId('scene-next').click(); expect((await scene(page))!).toMatchObject({ beat: 0, paused: false });
  await page.getByTestId('scene-next').click(); expect((await scene(page))!.beat).toBe(1);
  await step(page, 1.5); await expect(page.getByText('Das Pult ist kein gewöhnliches Möbel.')).toBeVisible();
  await page.mouse.click(500, 250); expect((await scene(page))!.beat).toBe(2);
  await page.keyboard.press('Escape');
  await expect(view).toHaveAttribute('data-state', 'over');
  await expect(page.getByTestId('story-fight')).toBeFocused();
  await page.keyboard.press('Enter');
  await live(page);
  expect(await page.evaluate(() => (window as unknown as { __scene: unknown }).__scene)).toBeNull();
  // both have just been introduced: only the look they give each other is left of the entrance
  expect((await film(page)).pf).toBeGreaterThan(400);
  await finishAtOnce(page, 0);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await expect(view).toHaveAttribute('data-state', 'playing', built);
  await page.getByTestId('scene-skip').click();
  await page.getByRole('button', { name: 'Nächstes Kapitel' }).click();
  await expect(view).toHaveAttribute('data-state', 'playing', built);
  await expect(page.getByText('Kapitel 2')).toBeVisible();
  await page.getByRole('button', { name: 'Zurück zur Kapitelliste' }).click();
  await expect(page.getByTestId('story').locator('.agenda-row').nth(1)).toBeEnabled();
  expect(errors).toEqual([]);
});

test('story: where there is no stage for it, the same text is there to be read', async ({ page }) => {
  // AUTO and a computer without a graphics chip: that only shows once the renderer runs
  const errors = await open(page, { graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'AUTO' } }, STORY);
  await page.getByTestId('story').locator('.agenda-row').first().click();
  await expect(page.getByText('Der Hausmeister des Plenarsaals macht seine letzte Runde', { exact: false })).toBeVisible();
  await expect(page.getByTestId('story-fight')).toBeVisible();
  await expect(page.getByTestId('cutscene')).toHaveCount(0);
  expect(errors).toEqual([]);
});
