import { expect, type Page, test } from '@playwright/test';
import { live as fights, open, worldLive as live } from './helpers';

/** Who walks through Berlin and through the story: a finished hero or the figure of one's own making. */
interface World { walker: { view: { cfg: { model: string; name: string } } }; mover: { x: number; z: number; heading: number }; same?: boolean }
const BERLIN = { path: '#/berlin', shows: 'world' }, slow = { timeout: process.env.CI ? 120_000 : 60_000 };
const walks = (page: Page) => page.evaluate(() => { const { walker: { view: { cfg } }, mover: { x, z, heading }, same } = (window as unknown as { __world: World }).__world; return { model: cfg.model, at: [x, z, heading], same }; });
const pick = (page: Page) => page.getByTestId('hero-pick'), card = (page: Page, id: string) => page.locator(`[data-hero=${id}]`);

test('a first visit asks who one is while the city loads, and remembers it', async ({ page }) => {
  // nobody has ever chosen; what is saved later stays
  await page.addInitScript(() => { const key = 'political-kombat/story-avatar/1'; if (!localStorage.getItem(key)) localStorage.setItem(key, '{}'); });
  const errors = await open(page, {}, BERLIN);
  // the six of fantasy and cyber, those of the circus that were kept, and at the end the figure of one's own making
  await expect(pick(page)).toBeVisible(slow); expect(await page.locator('.hero').count()).toBeGreaterThan(7); await expect(page.locator('.hero').last()).toHaveAttribute('data-hero', 'own');
  await expect(card(page, 'viktoria')).toBeFocused(); await expect(page.getByTestId('world')).toHaveAttribute('data-status', 'loading');
  await card(page, 'drache').click(); await expect(page.getByTestId('hero-about')).toContainText('Ignaz Glut');
  await page.getByTestId('hero-agree').click(); await expect(pick(page)).toHaveCount(0); await live(page);
  expect((await walks(page)).model).toBe('assets/heroes/drache.glb');
  await page.reload(); await live(page);
  await expect(pick(page)).toHaveCount(0); expect((await walks(page)).model).toBe('assets/heroes/drache.glb');
  expect(errors).toEqual([]);
});

test('somebody else goes on from the same place, without another city', async ({ page }) => {
  const errors = await open(page, {}, BERLIN);
  await live(page); await expect(pick(page)).toHaveCount(0);
  await page.evaluate(() => { (window as unknown as { __world: World }).__world.same = true; });
  const before = await walks(page); expect(before.model).toMatch(/^assets\/story\//);
  // Escape closes the choice and not the city, and changes nothing. Whoever was added last stands left of the figure of one's own making
  await page.keyboard.press('KeyC'); await expect(card(page, 'own')).toBeFocused(); const last = (await page.locator('.hero:nth-last-child(2)').getAttribute('data-hero'))!;
  await page.keyboard.press('ArrowLeft'); await expect(card(page, last)).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape'); await expect(pick(page)).toHaveCount(0); await live(page); expect(await walks(page)).toEqual(before);
  await page.getByTestId('world-figure').click(); await expect(card(page, 'own')).toBeFocused();
  await page.keyboard.press('ArrowLeft'); await expect(card(page, last)).toBeFocused(); await page.keyboard.press('Enter');
  await expect(pick(page)).toHaveCount(0, slow); expect(await walks(page)).toEqual({ ...before, model: `assets/heroes/${last}.glb` });
  expect(errors).toEqual([]);
});

test('the story is played by the hero from its editor', async ({ page }) => {
  const errors = await open(page, {}, { path: '#/story', shows: 'story-editor' }), editor = page.getByTestId('story-editor');
  await expect(editor).toHaveAttribute('data-ready', 'true', slow); await expect(page.getByTestId('avatar-name')).toBeVisible();
  await card(page, 'elfe').click(); await expect(page.getByTestId('avatar-name')).toHaveCount(0); await expect(editor).toHaveAttribute('data-ready', 'true', slow);
  await page.getByTestId('story-avatar-confirm').click(); await expect(page.getByTestId('story-hero-name')).toHaveText('Nyra');
  await page.getByTestId('story').locator('.agenda-row').first().click(); await page.getByTestId('story-fight').click(); await fights(page);
  await expect(page.locator('[data-hud=side0] .hud-name')).toHaveText('Nyra'); await expect(page.locator('[data-hud=side0] .hud-face')).toHaveAttribute('src', /hero_elfe/);
  expect(errors).toEqual([]);
});
