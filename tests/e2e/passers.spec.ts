import { expect, type Page, test } from '@playwright/test';
import { finish, manned, open, put, SLOW, streetLive, type Win, worldLive } from './helpers';

interface Streets { __world: { mover: { x: number; z: number }; camera: { lens: { position: { x: number; y: number; z: number } } }; extras: { send?(as: string): boolean; crowd: { update(dt: number, x: number, z: number, eye: object): void } }[] } }
/** Has somebody come. At the start there may be nobody on their own near enough, and without a graphics card the city goes five times slower than the clock: after every try the people walk on for ten seconds. */
const send = (page: Page, as: 'offer' | 'attack' | 'mask') => expect.poll(() => page.evaluate((as) => {
  const w = (window as unknown as Streets).__world, e = w.extras.find((x) => x.send)!;
  if (e.send!(as)) return true;
  for (let i = 0; i < 200; i++) e.crowd.update(0.05, w.mover.x, w.mover.z, w.camera.lens.position);
  return false;
}, as), { timeout: 60_000 * SLOW }).toBe(true);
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
  // whoever does not get to the player in time gives up, as they should; then the next one comes
  await expect(async () => {
    if (!await page.getByTestId('street-fight').count()) { await send(page, 'attack'); await expect(page.getByText('Achtung, Angriff!')).toBeVisible(); }
    await expect(page.getByTestId('street-fight')).toBeVisible({ timeout: 15_000 * SLOW });
  }).toPass({ timeout: 80_000 * SLOW });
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

test('Berlin: whoever leaves it comes back to the place where they were', async ({ page }) => {
  test.slow();
  const errors = await berlin(page), here = () => page.evaluate(() => { const { x, z } = (window as unknown as Streets).__world.mover; return { x, z }; });
  await put(page, 60, 300, 0);
  const was = await here(); expect(was.x).toBeGreaterThan(50);
  await page.evaluate(() => { location.hash = '#/menue'; });
  await expect(page.getByTestId('world')).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#/berlin'; });
  await worldLive(page);
  const now = await here(); expect(Math.hypot(now.x - was.x, now.z - was.z)).toBeLessThan(1);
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

test('Berlin with others: somebody asks for a fight, it is fought, and they leave; then alone', async ({ page }) => {
  test.slow();
  let say = (_: object) => {}, lines = 0, closed = 0; const duels: { to: number; say: string; look: string }[] = [];
  manned.add(page);
  await page.routeWebSocket(/^ws:\/\/localhost:8080/, (ws) => {
    lines++; say = (m) => ws.send(JSON.stringify(m)); ws.onClose(() => { closed++; });
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw)) as { t: string; from: number; masks: number[]; to: number; say: string; look: string };
      if (m.t === 'city') say({ t: 'city', you: 1, people: [{ id: 1, name: 'Ich', look: '{}' }, { id: 2, name: 'Gast', look: '{}' }] });
      if (m.t === 'duel') { duels.push(m); say({ t: 'match', seed: 7, side: 1, foe: 2, look: '{"name":"Gast"}' }); }
      // the other one stands there and presses nothing
      if (m.t === 'input') say({ t: 'input', from: m.from, masks: m.masks.map(() => 0), ack: m.from + m.masks.length - 1 });
    });
  });
  const errors = await berlin(page);
  await expect(page.getByTestId('world-online')).toHaveText('Spieler hier: 2');
  const { x, z } = await page.evaluate(() => { const { x, z } = (window as unknown as Win).__world!.mover; return { x, z }; });
  say({ t: 'at', all: [[2, x + 1.2, 0, z, 0, 0, 1]] });
  // a question is good for 20 seconds, and a slow machine can need longer than that for one click
  const ask = () => { if (!duels.length) say({ t: 'duel', from: 2, say: 'ask' }); }, asks = setInterval(ask, 5000); ask();
  await expect(page.getByTestId('world-use')).toContainText('Kampf gegen Gast annehmen', { timeout: 60_000 * SLOW });
  await page.getByTestId('world-use').click();
  await expect(page.getByTestId('street-fight')).toHaveAttribute('data-status', 'live', { timeout: 60_000 });
  clearInterval(asks); expect(duels.map((d) => [d.to, d.say])).toEqual([[2, 'yes']]);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __fight?: { state: { frame: number } } }).__fight?.state.frame ?? 0), { timeout: 30_000 * SLOW }).toBeGreaterThan(30);
  say({ t: 'peer-left' });
  await expect(page.getByRole('alert')).toContainText('Der Kampf zählt nicht.');
  await page.getByRole('alert').getByRole('button').click();
  await expect(page.getByTestId('street-fight')).toHaveCount(0);
  await page.getByTestId('world-online').click();
  await expect(page.getByTestId('world-online')).toHaveText('Offline: allein');
  await expect.poll(() => closed).toBe(1);
  await page.waitForTimeout(2500); expect(lines).toBe(1);
  expect(errors).toEqual([]);
});
