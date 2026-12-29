import { expect, type Page, test } from '@playwright/test';
import { finish, manned, open, put, SLOW, streetLive, type Win, worldLive } from './helpers';

/** Has somebody come; nobody may be near enough at the first try. */
const send = (page: Page, as: 'offer' | 'attack' | 'mask') => expect.poll(() => page.evaluate((as) => (window as unknown as { __world: { extras: { send?(as: string): boolean }[] } }).__world.extras.find((e) => e.send)!.send!(as), as), { timeout: 60_000 * SLOW }).toBe(true);
const credits = (page: Page) => page.evaluate(() => (JSON.parse(localStorage.getItem('political-kombat/wallet/1') ?? '{"credits":100}') as { credits: number }).credits);
const berlin = async (page: Page) => { const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await worldLive(page); await expect(page.getByTestId('world-credits')).toHaveText('100 Credits'); return errors; };

test('passers-by: behind a face there is a mask, and whoever wins is paid once', async ({ page }) => {
  test.slow();
  const errors = await berlin(page);
  await send(page, 'mask');
  await expect(page.getByTestId('world-use')).toContainText('Anhören', { timeout: 60_000 * SLOW });
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('challenge-stake')).toContainText('Sieg +25, Niederlage -15 Credits. Du hast 100.');
  await page.keyboard.press('Enter');
  await streetLive(page);
  await expect(page.locator('.hud')).toContainText('BOSS', { ignoreCase: true });
  await finish(page, 0);
  await expect(page.getByTestId('result-credits')).toContainText('+120 Credits · Kontostand 220', { timeout: 60_000 * SLOW });
  await expect(page.getByTestId('result-again')).toHaveCount(0);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('street-fight')).toHaveCount(0, { timeout: 30_000 * SLOW });
  await expect(page.getByTestId('world-credits')).toHaveText('220 Credits');
  expect(await credits(page)).toBe(220);
  expect(errors).toEqual([]);
});

test('passers-by: an attack asks nobody, and running from the fight costs as much as losing it', async ({ page }) => {
  test.slow();
  const errors = await berlin(page);
  await send(page, 'attack');
  await expect(page.getByText('Achtung, Angriff!')).toBeVisible();
  await streetLive(page);
  await page.getByTestId('pause').click();
  await expect(page.getByText('Verlassen zählt als Niederlage: -10 Credits')).toBeVisible();
  await page.getByTestId('leave-fight').click();
  await expect(page.getByTestId('street-fight')).toHaveCount(0, { timeout: 30_000 * SLOW });
  expect(await credits(page)).toBe(90);
  // nobody is sent to somebody at the memorial
  await put(page, -60, 560, 0);
  expect(await page.evaluate(() => (window as unknown as { __world: { extras: { send?(as: string): boolean }[] } }).__world.extras.find((e) => e.send)!.send!('attack'))).toBe(false);
  expect(errors).toEqual([]);
});

test('Berlin with others: they are counted and come and go, and a broken line leaves one alone', async ({ page }) => {
  test.slow();
  const heard: { t: string; at?: number[] }[] = [];
  let say = (_: object) => {}, cut = () => {};
  manned.add(page);
  await page.routeWebSocket(/^ws:\/\/localhost:8080/, (ws) => {
    say = (m) => ws.send(JSON.stringify(m)); cut = () => { void ws.close(); };
    ws.onMessage((raw) => { const m = JSON.parse(String(raw)) as { t: string; at?: number[] }; heard.push(m); if (m.t === 'city') say({ t: 'city', you: 1, people: [{ id: 1, name: 'Ich', look: '{}' }, { id: 2, name: 'Gast', look: '{}' }] }); });
  });
  const errors = await berlin(page), count = page.getByText(/^Spieler hier:/);
  await expect(count).toHaveText('Spieler hier: 2');
  await expect.poll(() => heard.some((m) => m.t === 'at' && m.at?.length === 6)).toBe(true);
  const { x, z } = await page.evaluate(() => { const { x, z } = (window as unknown as Win).__world!.mover; return { x, z }; });
  say({ t: 'at', all: [[2, x + 3, 0, z, 0, 0, 1]] });
  say({ t: 'city', you: 1, people: [{ id: 1, name: 'Ich', look: '{}' }] });
  await expect(count).toHaveText('Spieler hier: 1');
  cut();
  await expect(count).toHaveCount(0);
  expect(errors).toEqual([]);
});
