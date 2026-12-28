import { expect, test } from '@playwright/test';
import { finish, finishAtOnce, live, open, ready, state, wound } from './helpers';

test('character select, arena select, fight with the keyboard, result and rematch', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').locator('.menu-row').first().click();
  await page.getByText('Einzeldebatte').click();
  await page.locator('[data-char=habeck]').click();
  await page.getByTestId('confirm').click();
  await page.locator('[data-char=scholz]').click();
  await page.getByTestId('confirm').click();
  await page.locator('[data-arena=tvstudio]').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  await ready(page, 2.4);

  // walking
  const x0 = (await state(page)).f[0].x;
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await state(page)).f[0].x).toBeGreaterThan(x0 + 0.3);
  await page.keyboard.up('KeyD');
  // jumping
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).f[0].y).toBeGreaterThan(0.1);
  await expect.poll(async () => (await state(page)).f[0].y).toBe(0);
  // hitting
  await ready(page);
  const hp = (await state(page)).f[1].hp;
  await page.keyboard.press('KeyK');
  await expect.poll(async () => (await state(page)).f[1].hp).toBeLessThan(hp);
  // blocking
  await page.keyboard.down('KeyL');
  await expect.poll(async () => (await state(page)).f[0].state).toBe('BLOCKING');
  await page.keyboard.up('KeyL');

  await finish(page, 0);
  // the film with winner and loser ends by itself
  await expect(page.getByTestId('results')).toContainText('Mehrheit für Habeck', { timeout: 60_000 });
  await page.getByTestId('rematch').click();
  await live(page);
  expect((await state(page)).wins).toEqual([0, 0]);
  // whoever leaves the fight is in the main menu, not in the choice of modes
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Kampf verlassen' }).click();
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe('#/menue');
  expect(errors).toEqual([]);
});

test('pause stops the fight, the menu inside it works', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').getByText('Training', { exact: true }).click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  const f = (await state(page)).frame;
  await page.waitForTimeout(600);
  expect((await state(page)).frame).toBe(f);
  await page.getByRole('button', { name: 'Techniken' }).click();
  await expect(page.getByText('Alternativlos', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeHidden();
  await expect.poll(async () => (await state(page)).frame).toBeGreaterThan(f);
  expect(errors).toEqual([]);
});

test('skill lab: the moves of the effect lab run in the training, stop at their contact and give the fight back', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').getByText('Training', { exact: true }).click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  await ready(page);
  await page.getByTestId('open-lab').click();
  const lab = page.getByTestId('skill-lab'), phase = page.getByTestId('lab-phase');
  await expect(lab).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.hud')).toBeHidden(); await expect(page.getByTestId('training')).toBeHidden();
  await expect(lab.locator('[data-move]')).toHaveCount(16);
  // a key starts its move, and it runs through all three phases to the end
  await page.keyboard.press('3');
  await expect(page.getByTestId('lab-move')).toHaveText('Schwarzfels-Schlag');
  await expect(phase).toHaveText('Kontakt'); await expect(phase).toHaveText('Bereit', { timeout: 30_000 });
  // a button does the same; the picture of the contact stands still
  await page.getByRole('button', { name: 'Regler' }).click({ trial: true });
  if (!(await page.getByRole('button', { name: 'Kontaktbild halten' }).isVisible())) await page.getByRole('button', { name: 'Regler' }).click();
  await page.getByRole('button', { name: 'Kontaktbild halten' }).click();
  await lab.locator('[data-move=torDerEinheit]').click();
  await expect(phase).toHaveText('Kontaktbild');
  const still = await state(page); await page.waitForTimeout(400); expect((await state(page)).frame).toBe(still.frame);
  await page.getByTestId('lab-pause').click();
  await expect(phase).toHaveText('Bereit', { timeout: 30_000 });
  // Escape leads back to the training, not to the pause menu, and the fighters obey again
  await page.keyboard.press('Escape');
  await expect(lab).toBeHidden(); await expect(page.getByTestId('pause-menu')).toBeHidden(); await expect(page.getByTestId('training')).toBeVisible();
  await ready(page); const hp = (await state(page)).f[1].hp;
  await page.keyboard.press('KeyK');
  await expect.poll(async () => (await state(page)).f[1].hp).toBeLessThan(hp);
  expect(errors).toEqual([]);
});

test('training shows hit boxes and skeleton while the fight goes on', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').getByText('Training', { exact: true }).click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  await ready(page);
  const key = page.getByTestId('debug-key'), boxes = page.getByRole('button', { name: 'Trefferzonen' }), bones = page.getByRole('button', { name: 'Skelett' });
  await expect(key).toBeHidden();
  await boxes.click();
  await expect(key).toContainText('Geschoss');
  await expect(key).not.toContainText('Gelenk');
  await bones.click();
  await expect(key).toContainText('Gelenk');
  await expect(key).toContainText('IK-Ziel');
  // both views follow a blow that lands
  const hp = (await state(page)).f[1].hp;
  await page.keyboard.press('KeyK');
  await expect.poll(async () => (await state(page)).f[1].hp).toBeLessThan(hp);
  await boxes.click(); await bones.click();
  await expect(key).toBeHidden();
  const { frame } = await state(page);
  await expect.poll(async () => (await state(page)).frame).toBeGreaterThan(frame);
  expect(errors).toEqual([]);
});

test('arcade: win, next station, defeat, try again', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Wahlkampf', { exact: true }).click();
  await page.locator('[data-char=lauterbach]').click();
  await page.getByTestId('confirm').click();
  await expect(page.getByText('Station 1 von 8')).toBeVisible();
  await page.getByTestId('next-fight').click();
  await live(page);
  await finishAtOnce(page, 0);
  await page.getByTestId('to-plan').click();
  await expect(page.getByText('Station 2 von 8')).toBeVisible();
  await page.getByTestId('next-fight').click();
  await live(page);
  await finishAtOnce(page, 1);
  await page.getByTestId('to-plan').click();
  await expect(page.getByText('Station 2 von 8')).toBeVisible();
  await expect(page.getByTestId('next-fight')).toHaveText(/erneut/i);
  expect(errors).toEqual([]);
});

test('story: the next chapter opens after a win', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { location.hash = '#/story'; });
  await page.getByTestId('story-avatar-confirm').click({ timeout: 60_000 });
  const rows = page.getByTestId('story').locator('.agenda-row');
  await expect(rows.nth(1)).toBeDisabled();
  await rows.first().click();
  await page.getByTestId('story-fight').click();
  await live(page);
  await finishAtOnce(page, 0);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Nächstes Kapitel' }).click();
  await expect(page.getByTestId('story-fight')).toBeVisible();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(rows.nth(1)).toBeEnabled();
  expect(errors).toEqual([]);
});

test('a boss is marked, tears loose once in the last third and can be beaten', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await page.locator('[data-char=gysi]').click();
  await page.getByTestId('confirm').click();
  await page.locator('[data-char=trump]').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  const boss = page.locator('.hud-side[data-side="1"]');
  await expect(boss).toHaveAttribute('data-boss', 'true');
  await expect(page.locator('.hud-side[data-side="0"]')).not.toHaveAttribute('data-boss', 'true');
  await ready(page, 2.4);
  await wound(page, 1, 0.3);
  await expect(boss).toHaveAttribute('data-state', 'fury');
  expect((await state(page)).f[1].energy).toBeGreaterThan(50);
  await finishAtOnce(page, 0);
  await expect(page.getByTestId('results')).toContainText('Mehrheit für Gysi');
  expect(errors).toEqual([]);
});
