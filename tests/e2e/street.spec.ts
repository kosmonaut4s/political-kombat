import { expect, type Page, test } from '@playwright/test';
import { finish, hurt, open, put, ready, reported, state, streetLive, type Win, world, worldLive, SLOW } from './helpers';

/** What the graphics chip keeps: the same after every fight, or something is left over. */
const kept = (page: Page) => page.evaluate(async () => {
  const w = (window as unknown as Win).__world!;
  for (let i = 0; i < 12; i++) { w.advance(1 / 60); await new Promise((r) => { setTimeout(r, 0); }); }
  const { geometries, textures } = w.gr.gl.info.memory;
  return { geometries, textures };
});
const progress = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('political-kombat/progress/1') ?? '{}') as { fights?: number; wins?: number });
/** Is the running fight gone, and does the world hear the keys again? */
async function walks(page: Page) {
  await expect(page.getByTestId('street-fight')).toHaveCount(0);
  expect(await page.evaluate(() => [(window as unknown as { __fight?: unknown }).__fight ?? null, document.querySelectorAll('.hud, [data-modal]').length])).toEqual([null, 0]);
  const from = await world(page);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => { const at = await world(page); return Math.hypot(at.x - from.x, at.z - from.z); }, { timeout: 30_000 * SLOW }).toBeGreaterThan(0.3);
  await page.keyboard.up('KeyW');
}

test('street fight: somebody is challenged, beaten, and asked for more, and afterwards the world goes on as before', async ({ page }) => {
  test.slow();
  const fights = reported(page), errors = await open(page, {}, { path: '#/berlin/test', shows: 'world' }), use = page.getByTestId('world-use'), card = page.getByTestId('challenge'), result = page.getByTestId('street-result'), pause = page.getByTestId('pause-menu');
  await worldLive(page);
  await put(page, 114.4, 148, -Math.PI / 2);
  await expect(use).toHaveText(/Scholz herausfordern/, { timeout: 60_000 * SLOW });
  await page.keyboard.press('KeyE');
  await expect(card).toContainText('Olaf Scholz');
  await expect(page.getByTestId('challenge-fight')).toBeFocused();
  // behind the card the world goes on, but nobody walks
  const at = await world(page);
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await world(page)).time - at.time, { timeout: 30_000 * SLOW }).toBeGreaterThan(0.4);
  await page.keyboard.up('KeyW');
  expect(await world(page)).toMatchObject({ x: at.x, z: at.z });
  // Escape only means the card, and whoever has walked on can come back
  await page.keyboard.press('Escape');
  await expect(card).toHaveCount(0);
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('challenge-style')).toHaveText('Alle Kombos');
  await card.getByRole('button', { name: 'Nächster Stil' }).click();
  await expect(page.getByTestId('challenge-style')).toHaveText('Merkel');
  await page.keyboard.press('Enter');

  await streetLive(page);
  await ready(page);
  const { hp } = (await state(page)).f[1];
  await page.keyboard.press('KeyK');
  await hurt(page, hp);
  // the list of moves is that of the style
  await page.keyboard.press('Escape');
  await expect(pause).toBeVisible();
  await expect(page.getByRole('button', { name: /Admin/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Techniken' }).click();
  for (const combo of ['Richtlinienkompetenz', 'Sitzungsmarathon', 'Kleine Schritte']) await expect(page.getByText(combo, { exact: true })).toBeVisible();
  await expect(page.getByText('Doppel-Wumms', { exact: true })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(pause).toBeHidden();
  await finish(page, 0);
  await expect(result).toContainText('Gewonnen', { timeout: 60_000 * SLOW });
  expect(await progress(page)).toMatchObject({ fights: 1, wins: 1 });
  await expect.poll(() => fights.length).toBe(1); // the report leaves a moment after the result

  await page.getByTestId('result-again').click();
  await streetLive(page);
  await expect(result).toHaveCount(0);
  expect((await state(page)).wins).toEqual([0, 0]);
  await page.getByTestId('pause').click();
  await page.getByTestId('leave-fight').click();
  await walks(page);
  await expect(use).toHaveText(/Scholz herausfordern/);
  const first = await kept(page);

  await page.keyboard.press('KeyE');
  await page.getByTestId('challenge-fight').click();
  await streetLive(page);
  await finish(page, 0);
  await expect(result).toBeVisible({ timeout: 60_000 * SLOW });
  await page.keyboard.press('Enter');
  await walks(page);
  // whoever has lost needs a moment on their knees
  await expect(use).toHaveText(/Scholz herausfordern/, { timeout: 60_000 * SLOW });
  expect(await kept(page)).toEqual(first);
  expect(await progress(page)).toMatchObject({ fights: 2, wins: 2 });
  await page.keyboard.press('Escape'); await page.getByTestId('world-leave').click();
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('films: the first visit to Berlin, the first challenge, a famous place and a win have one, Escape ends it, and the first two never come again', async ({ page }) => {
  test.slow();
  const errors = await open(page, { graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'ON' } }, { path: '#/berlin', shows: 'world', first: true });
  const film = page.getByTestId('cutscene'), use = page.getByTestId('world-use'), card = page.getByTestId('challenge'), seen = () => page.evaluate(() => JSON.parse(localStorage.getItem('political-kombat/scenes/1') ?? '{}') as Record<string, unknown>);
  const plays = () => expect(film).toHaveAttribute('data-state', 'playing', { timeout: 90_000 * SLOW });
  await plays();
  await expect(page.locator('.film-line')).not.toBeEmpty({ timeout: 30_000 * SLOW });
  await page.keyboard.press('Escape');
  await expect(film).toHaveCount(0);
  // Escape has only ended the film, not the visit
  await worldLive(page);
  await walks(page);
  expect(await seen()).toMatchObject({ arrived: true, met: [] });

  // the one about the news would come after the first win, wherever a wall is near; it has its own test
  await page.evaluate(() => { const key = 'political-kombat/scenes/1'; localStorage.setItem(key, JSON.stringify({ ...(JSON.parse(localStorage.getItem(key)!) as object), films: ['news'] })); });
  await page.reload();
  await worldLive(page);
  // looked at once: a film that nobody wants would also be gone after a while
  expect(await film.count()).toBe(0);
  // the board of the gate: first the film, then its text, and E puts it away
  await put(page, -32.5, 289.2, 1.15 - Math.PI);
  await expect(use).toHaveText(/Brandenburger Tor ansehen/);
  await page.keyboard.press('KeyE');
  await plays();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('world-text')).toContainText('Langhans');
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('world-text')).toHaveCount(0);

  // wherever he stands today
  const him = await page.evaluate(() => (window as unknown as Win).__world!.extras[0].places.find((r) => r.id === 'scholz')!);
  await put(page, him.x + 2.2, him.z, -Math.PI / 2);
  await expect(use).toHaveText(/Scholz herausfordern/, { timeout: 60_000 * SLOW });
  await page.keyboard.press('KeyE');
  await plays();
  await expect(card).toHaveCount(0);
  // one more Escape in the very moment in which the card comes was still meant for the film: the card stays
  await page.evaluate(() => new MutationObserver((_, o) => { if (!document.querySelector('[data-testid=challenge]')) return; o.disconnect(); dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); }).observe(document.body, { childList: true, subtree: true }));
  await page.keyboard.press('Escape');
  await expect(card).toContainText('Olaf Scholz');
  await page.getByTestId('challenge-leave').click();
  await expect(card).toHaveCount(0);
  await expect(use).toHaveText(/Scholz herausfordern/, { timeout: 60_000 * SLOW });
  await page.keyboard.press('KeyE');
  await expect(card.or(film)).toBeVisible();
  expect(await film.count()).toBe(0);

  await page.getByTestId('challenge-fight').click();
  await streetLive(page);
  await finish(page, 0);
  await plays();
  await expect(page.getByTestId('street-result')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('street-result')).toContainText('Gewonnen');
  expect(await seen()).toMatchObject({ arrived: true, met: ['scholz'], beaten: ['scholz'] });
  await page.getByTestId('result-next').click();
  await walks(page);
  expect(errors).toEqual([]);
});
