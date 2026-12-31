import { expect, type Page, test } from '@playwright/test';
import { finish, live, login, open, ready, reported, state, streetLive, type Win, world, worldLive, SLOW } from './helpers';

const BERLIN = { path: '#/berlin', shows: 'world' };
/** Pixels for a metre on the large map, and by how many pixels the worst of the opponents on it is not where they stand in the city; faces that would cover each other are moved aside after that. */
const sight = (page: Page) => page.getByTestId('world-map').locator('[data-rival]').evaluateAll((all) => {
  const { places } = (window as unknown as Win).__world!.extras[0];
  const at = all.map((e) => { const { e: px, f: py } = new DOMMatrix(getComputedStyle(e).transform); return { ...places.find((p) => p.id === (e as HTMLElement).dataset.rival)!, px, py }; }).sort((a, b) => a.x - b.x);
  const [a] = at, b = at[at.length - 1], zoom = (b.px - a.px) / (b.x - a.x);
  return { zoom, off: Math.max(...at.map((p) => Math.hypot(p.px - a.px - (p.x - a.x) * zoom, p.py - a.py - (p.z - a.z) * zoom))) };
});
/** Pixels of the small map in the red of the rings round the faces. */
const faces = (page: Page) => page.getByTestId('mini-map').locator('canvas').evaluate((el) => {
  const { width, height } = el as HTMLCanvasElement, { data } = (el as HTMLCanvasElement).getContext('2d')!.getImageData(0, 0, width, height);
  let n = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] > 225 && data[i + 1] < 90 && data[i + 2] < 80) n++;
  return n;
});
/** An ordinary fight of Scholz against Merz. */
async function debate(page: Page) {
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await page.locator('[data-char=scholz]').click(); await page.getByTestId('confirm').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
}

test('Berlin: a visitor finds fifteen opponents on both maps, but no cheats, neither there nor in a fight', async ({ page }) => {
  test.slow();
  // a login that the server does not confirm is worth nothing
  await login(page, 'guessed');
  const asked = page.waitForResponse('**/admin/status'), errors = await open(page, {}, BERLIN), map = page.getByTestId('world-map'), cheats = page.locator('.cheat-open, .cheats, [data-testid=map-jump]');
  await worldLive(page); await asked;
  await expect(page.getByTestId('mini-map')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 * SLOW });
  // three of them stand around the start
  await expect.poll(() => faces(page), { timeout: 30_000 * SLOW }).toBeGreaterThan(150);
  await page.keyboard.press('Backquote');
  await page.keyboard.press('KeyP');
  await expect(map).toHaveAttribute('data-ready', 'true');
  await expect(map.locator('[data-rival]')).toHaveCount(15);
  expect(new Set(await map.locator('[data-rival]').allInnerTexts()).size).toBe(15);
  await expect.poll(async () => (await sight(page)).zoom).toBeGreaterThan(0);
  const { zoom, off } = await sight(page);
  expect(off).toBeLessThan(1);
  await map.getByRole('button', { name: 'Vergrößern' }).click();
  await expect.poll(async () => (await sight(page)).zoom).toBeCloseTo(zoom * 1.7, 2);
  expect((await sight(page)).off).toBeLessThan(1);
  await page.mouse.move(500, 300); await page.mouse.wheel(0, 600);
  await expect.poll(async () => (await sight(page)).zoom).toBeLessThan(zoom * 1.6);
  await map.getByRole('button', { name: 'Zu mir' }).click();
  await map.getByRole('button', { name: 'Brandenburger Tor' }).click();
  await expect(page.getByTestId('map-card')).toContainText('Langhans');
  await expect(cheats).toHaveCount(0);
  await page.getByTestId('map-close').click();
  await expect(map).toHaveCount(0);
  await page.keyboard.press('Escape'); await page.getByTestId('world-leave').click();
  await expect(page.getByTestId('menu')).toBeVisible();

  const again = page.waitForResponse('**/admin/status');
  await debate(page); await again;
  await page.keyboard.press('Backquote');
  await page.getByTestId('pause').click();
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  await expect(page.getByRole('button', { name: /Admin/ })).toHaveCount(0);
  await expect(cheats).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Berlin: the admin flies, jumps to a famous place and has somebody come, and a win with cheats does not count', async ({ page }) => {
  test.slow();
  const fights = reported(page);
  await login(page);
  const errors = await open(page, {}, BERLIN), panel = page.getByTestId('cheats'), button = page.getByTestId('cheats-open'), above = async () => (await world(page)).above;
  await worldLive(page);
  await button.click();
  await panel.getByRole('button', { name: 'Fliegen' }).click();
  // Escape means the panel only
  await page.keyboard.press('Escape');
  await expect(panel).toHaveCount(0);
  await page.keyboard.down('Space');
  await expect.poll(above, { timeout: 60_000 * SLOW }).toBeGreaterThan(15);
  await page.keyboard.up('Space');
  await page.keyboard.down('KeyC');
  await expect.poll(above, { timeout: 60_000 * SLOW }).toBeLessThan(0.1);
  await page.keyboard.up('KeyC');

  await button.click(); await panel.getByTestId('cheats-tab-places').click();
  // whoever writes does not walk, and every letter arrives
  await panel.getByRole('searchbox').pressSequentially('reichstagsgeb'); await expect(panel.getByRole('searchbox')).toHaveValue('reichstagsgeb'); await expect(panel.locator('[data-jump=gate]')).toHaveCount(0);
  await panel.locator('[data-jump=reichstag]').click();
  await expect.poll(async () => { const { x, z } = await world(page); return Math.hypot(x + 262, z - 58); }, { timeout: 60_000 * SLOW }).toBeLessThan(4);
  await expect(panel.getByTestId('cheats-back')).toBeVisible();
  await panel.getByRole('button', { name: 'Alles aus' }).click(); await panel.getByTestId('cheats-tab-world').click();
  await expect(panel.getByRole('button', { name: 'Fliegen' })).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByTestId('world-use')).toHaveText(/Reichstagsgebäude ansehen/);

  await panel.getByTestId('cheats-tab-people').click(); await panel.locator('[data-call=gysi]').click();
  await expect(page.getByTestId('challenge')).toContainText('Gregor Gysi', { timeout: 60_000 * SLOW });
  await page.getByTestId('challenge-fight').click();
  await streetLive(page);
  await ready(page);
  expect((await state(page)).f[0].energy).toBeLessThan(100);
  await button.click();
  await panel.getByRole('button', { name: 'Volle Energie' }).click();
  await expect.poll(async () => (await state(page)).f[0].energy).toBe(100);
  await expect(panel).toContainText('Dieser Kampf zählt nicht.');
  await panel.getByRole('button', { name: 'Gegner K.o.' }).click();
  await expect.poll(async () => (await state(page)).phase).not.toBe('fight');
  await finish(page, 0);
  await expect(page.getByTestId('street-result')).toContainText('Gewonnen', { timeout: 60_000 * SLOW });
  await expect(page.getByTestId('street-result')).toContainText('Zählt nicht: Admin-Cheats');
  // the finished story that has opened Berlin is still all there is, as it was written: no fight was counted
  expect([fights, await page.evaluate(() => localStorage.getItem('political-kombat/progress/1'))]).toEqual([[], '{"story":10}']);
  await page.getByTestId('result-next').click();
  await expect(page.getByTestId('street-fight')).toHaveCount(0);
  await expect(button).toBeVisible();

  // the story is set back and finished from the panel, to try how Berlin opens; set back, the film of the arrival comes again as well
  const kept = () => page.evaluate(() => [JSON.parse(localStorage.getItem('political-kombat/progress/1')!).story, JSON.parse(localStorage.getItem('political-kombat/scenes/1')!).arrived]);
  await button.click(); await panel.getByTestId('cheats-tab-world').click();
  await panel.getByRole('button', { name: 'Story zurücksetzen' }).click();
  await expect.poll(kept).toEqual([0, false]);
  await panel.getByRole('button', { name: 'Story abschließen' }).click();
  await expect.poll(kept).toEqual([10, false]);
  expect(errors).toEqual([]);
});

test('combos: in the story the own figure has every combo there is or those of a style, one of them is shown and hits, and that win does not count', async ({ page }) => {
  test.slow();
  await login(page);
  const fights = reported(page), errors = await open(page, {}, { path: '#/story', shows: 'story' }), list = page.locator('[data-combo]'), moves = page.getByRole('dialog');
  const combos = () => page.evaluate(() => (window as unknown as { __fight: { configs: { combos: { name: string; seq: string[] }[] }[] } }).__fight.configs[0].combos.map(({ name, seq }) => ({ name, kick: /^[LH]K/.test(seq[0]) })));
  // the panel also has the few strings that every fighter can do
  const offered = () => list.evaluateAll((buttons) => buttons.map((b) => b.firstChild!.textContent));
  await page.getByTestId('story').locator('.agenda-row').first().click();
  await page.getByTestId('story-fight').click();
  await live(page);
  const all = await combos();
  expect(all.length).toBeGreaterThan(20);
  await page.getByTestId('pause').click();
  await page.getByRole('button', { name: 'Techniken' }).click();
  for (const { name } of all) await expect(moves.getByText(name, { exact: true })).toBeVisible();
  await expect(moves.getByText(/^Von /)).toHaveCount(all.length);
  await moves.getByRole('button', { name: 'Tritt', exact: true }).click();
  await expect(moves.getByText(/^Von /)).toHaveCount(all.filter((r) => r.kick).length);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Admin-Cheats', exact: true }).click();
  await expect(list.first()).toBeVisible();
  expect(await offered()).toEqual(expect.arrayContaining(all.map((r) => r.name)));
  await page.getByRole('group', { name: 'Kampfstil' }).getByRole('button', { name: 'Scholz' }).click();
  // the fight begins again with it
  await expect(list).toHaveCount(0);
  await live(page);
  await ready(page, 2.4);
  const own = (await combos()).map((r) => r.name);
  expect(own).toEqual(['Ampelkrise', 'Doppel-Wumms', 'Stille Post']);
  await page.getByTestId('cheats-open').click();
  const wumms = list.filter({ hasText: 'Doppel-Wumms' }), { hp } = (await state(page)).f[1];
  await expect(wumms).toBeEnabled();
  expect((await offered()).filter((name) => all.some((r) => r.name === name))).toEqual(own);
  await wumms.click();
  await expect(wumms).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.hud-toast[data-side="0"]')).toHaveText('Doppel-Wumms', { timeout: 30_000 * SLOW });
  await expect(wumms).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 * SLOW });
  expect((await state(page)).f[1].hp).toBeLessThan(hp);
  await finish(page, 0);
  await expect(page.getByTestId('results')).toContainText('Zählt nicht: Admin-Cheats', { timeout: 60_000 * SLOW });
  expect(fights).toEqual([]);
  expect(errors).toEqual([]);
});

test('Berlin: the admin finds what is new on the large map and goes there', async ({ page }) => {
  test.slow(); await login(page);
  const errors = await open(page, {}, BERLIN), map = page.getByTestId('world-map'); await worldLive(page); await expect(page.getByTestId('cheats-open')).toBeVisible();
  await page.keyboard.press('KeyP'); await expect(map).toHaveAttribute('data-ready', 'true', { timeout: 60_000 * SLOW });
  await map.locator('[data-new=fernsehturm]').dispatchEvent('click'); await expect(page.getByTestId('map-news')).toContainText('Fernsehturm');
  await page.getByTestId('map-news').getByRole('button', { name: 'Hinspringen' }).click();
  await expect.poll(async () => { const { x, z } = await world(page); return Math.hypot(x - 1985, z + 60); }, { timeout: 60_000 * SLOW }).toBeLessThan(4);
  await expect(map).toBeHidden(); expect(errors).toEqual([]);
});

test('Berlin: the wheel of the mouse frees the pointer without opening the menu, and catches it again', async ({ page }) => {
  test.slow(); await login(page);
  const errors = await open(page, {}, BERLIN), caught = () => page.evaluate(() => !!document.pointerLockElement); await worldLive(page);
  await page.mouse.move(640, 300); await page.mouse.click(640, 300); await expect.poll(caught).toBe(true);
  await page.mouse.click(640, 300, { button: 'middle' }); await expect.poll(caught).toBe(false);
  await expect(page.getByText('Maus frei.')).toBeVisible(); await expect(page.getByTestId('world-leave')).toHaveCount(0);
  await page.getByTestId('cheats-open').click(); await expect(page.getByTestId('cheats')).toBeVisible(); await page.keyboard.press('Escape');
  // a browser keeps the pointer for a moment before it may be caught again
  await expect(async () => { await page.mouse.click(640, 300, { button: 'middle' }); await page.waitForTimeout(300); expect(await caught()).toBe(true); }).toPass({ timeout: 20_000 * SLOW });
  expect(errors).toEqual([]);
});
