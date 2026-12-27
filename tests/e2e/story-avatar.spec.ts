import { expect, test } from '@playwright/test';
import { live, open } from './helpers';

const EDITOR = { path: '#/story', shows: 'story-editor' };
const slow = { timeout: process.env.CI ? 120_000 : 60_000 };

test('a first story visit edits a new protagonist without resetting old chapters', async ({ page }) => {
  await page.addInitScript(() => {
    const key = 'political-kombat/progress/1';
    if (!localStorage.getItem(key)) localStorage.setItem(key, '{"story":3}');
  });
  const errors = await open(page, { graphics: { quality: 'LOW', reducedMotion: true } }, EDITOR);
  const editor = page.getByTestId('story-editor'), ready = () => expect(editor).toHaveAttribute('data-ready', 'true', slow);
  await ready();
  await page.getByRole('button', { name: 'Weiblich' }).click();
  await page.getByRole('button', { name: 'Gesicht: weiter' }).click();
  await page.getByRole('button', { name: 'Frisur: zurück' }).click();
  await page.getByRole('button', { name: 'Outfit: weiter' }).click();
  await page.getByRole('group', { name: 'Outfit-Farbe' }).getByRole('button', { name: 'Petrol' }).click();
  const name = page.getByTestId('avatar-name');
  await name.fill('Mika Sturm');
  await ready();
  await page.reload();
  await ready();
  await expect(name).toHaveValue('Mika Sturm');
  await expect(page.getByRole('button', { name: 'Weiblich' })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('group', { name: 'Outfit-Farbe' }).getByRole('button', { name: 'Petrol' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByTestId('story-avatar-confirm').click();
  const chapters = page.getByTestId('story').locator('.agenda-row');
  await expect(chapters).toHaveCount(10);
  await expect(chapters.nth(3)).toBeEnabled();
  await expect(chapters.nth(4)).toBeDisabled();
  await expect(page.getByTestId('story-hero-name')).toHaveText('Mika Sturm');
  await chapters.first().click();
  await page.getByTestId('story-fight').click();
  await live(page);
  await expect(page.locator('[data-hud=side0] .hud-name')).toHaveText('Mika Sturm');
  const actors = await page.evaluate(() => (window as unknown as { __fight?: { config: { players: { id: string }[] } } }).__fight?.config.players.map((p) => p.id));
  expect(actors).toEqual(['storyhero', 'lindner']);
  expect(errors).toEqual([]);
});
