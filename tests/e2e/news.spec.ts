import { expect, test } from '@playwright/test';
import { login, open, SLOW, undrawn, worldLive } from './helpers';

const BERLIN = { path: '#/berlin', shows: 'world' };
interface W { __world: { jumpTo(x: number, z: number, heading: number): Promise<void>; view: { media: { uniforms: { uFlash: { value: { x: number; z: number; w: number } } } } } } }

test('Berlin: a wave of the hand is breaking news, on the walls with a live picture and on the display', async ({ page }) => {
  test.setTimeout(150_000 * SLOW); await login(page);
  const errors = await open(page, {}, BERLIN), news = page.getByTestId('news'), panel = page.getByTestId('cheats'); await worldLive(page);
  const flash = () => page.evaluate(() => { const { x, z, w } = (window as unknown as W).__world.view.media.uniforms.uFlash.value; return { x, on: z, there: w }; });
  await page.evaluate(() => (window as unknown as W).__world.jumpTo(-454.1, 1087.1, -2.78)); await expect(news).toBeHidden();
  await page.getByTestId('cheats-open').click(); await panel.getByTestId('cheats-tab-world').click(); await panel.getByTestId('news-now').click();
  await expect(news).toContainText(/Eilmeldung/i); await expect(news).toContainText(/Schuhgrösse/i); expect((await flash()).on).toBe(1);
  // the wall is right before the eyes, so the camera of the press has made its first picture
  await expect.poll(async () => (await flash()).there, { timeout: 20_000 * SLOW }).toBe(1);
  // the walls count the seconds of the world, and those take much longer where the processor draws
  await undrawn(page); await expect(news).toBeHidden({ timeout: 40_000 * SLOW }); await expect.poll(async () => (await flash()).on, { timeout: 40_000 * SLOW }).toBe(0);
  expect(errors).toEqual([]);
});

test('Berlin: the film about the news plays before the wall and leaves the news behind', async ({ page }) => {
  test.setTimeout(170_000 * SLOW); await login(page);
  // on AUTO there are no films where the processor draws
  const errors = await open(page, { graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'ON' } }, BERLIN), panel = page.getByTestId('cheats'); await worldLive(page);
  await page.evaluate(() => (window as unknown as W).__world.jumpTo(-454.1, 1087.1, -2.78));
  await page.getByTestId('cheats-open').click(); await panel.getByTestId('cheats-tab-world').click(); await panel.getByTestId('news-film').click();
  await expect(page.getByText(/Früher musste man etwas leisten/i)).toBeVisible({ timeout: 60_000 * SLOW });
  // without a graphics card it makes about one picture a second and would take five minutes: the rest goes by without pictures
  await page.evaluate(() => (window as unknown as { __scene: { step(seconds: number): void } }).__scene.step(25));
  await expect(page.getByTestId('news')).toBeVisible({ timeout: 90_000 * SLOW });
  expect(errors).toEqual([]);
});
