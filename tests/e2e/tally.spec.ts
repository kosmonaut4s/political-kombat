import { expect, type Page, test } from '@playwright/test';
import { serve } from './economy.kit';
import { login, manned, open, SLOW, worldLive } from './helpers';

interface Lit { material?: { uniforms?: { uTone?: { value: { toArray(): number[] } } } } }
interface W { __world: { jumpTo(x: number, z: number, heading: number): Promise<void>; press: { heard(what: string): void }; view: { world: { traverse(f: (o: Lit) => void): void } } } }
/** The colour that the lights of the city have, and how much of it. */
const tone = (page: Page) => page.evaluate(() => { let t: number[] = []; (window as unknown as W).__world.view.world.traverse((o) => { t = o.material?.uniforms?.uTone?.value.toArray() ?? t; }); return t; });
const does = (page: Page, what: string) => page.evaluate((w) => (window as unknown as W).__world.press.heard(w), what);
/** An hour of the city in milliseconds: four in the afternoon in Berlin, on a day in winter. */
const FOUR = Date.UTC(2027, 0, 4, 15), HOUR = 3_600_000, none = Array<number>(10).fill(0), only = (i: number, n: number) => none.map((_, k) => (k === i ? n : 0));

test('the projection: without a server the own deeds are votes for the district one is in, once every few seconds', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), sign = page.getByTestId('vote'); await worldLive(page);
  await page.evaluate(() => (window as unknown as W).__world.jumpTo(2449, 1900, 0)); await does(page, 'dance'); await expect(sign).toContainText(/Stimme für Kreuzberg/i, { timeout: 15_000 * SLOW }); await expect(sign).toContainText(/Platz 1 von 10/i); await does(page, 'laugh');
  await page.getByTestId('world-office').click(); await page.getByTestId('office-tab-life').click(); const box = page.getByTestId('tally-box'); await expect(box.locator('li').first()).toContainText(/Kreuzberg.*100 %/i); await expect(box).toContainText(/Nächste Hochrechnung in \d+ Min/i);
  expect(errors).toEqual([]);
});

test('the projection: at the full hour the city takes on the colour of the winner, and at six everybody has won', async ({ page }) => {
  test.setTimeout(180_000 * SLOW); const sent: string[] = []; let say = (_: object) => {}, now = FOUR + HOUR - 30_000; manned.add(page);
  await page.routeWebSocket(/^ws:\/\/localhost:8080/, (ws) => {
    say = (m) => ws.send(JSON.stringify(m));
    ws.onMessage((raw) => { const { t } = JSON.parse(String(raw)) as { t: string }; sent.push(t); if (t === 'city') { say({ t: 'city', you: 1, people: [{ id: 1, name: 'Ich', look: '{}' }], crowd: 1, now }); say({ t: 'tally', hour: FOUR / HOUR, votes: only(5, 7), last: only(0, 3) }); } });
  });
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), sign = page.getByTestId('count'); await worldLive(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(1850, 40, 2.28));
  // whoever comes in sees the colour of the hour before, and nobody makes a fuss about it
  await expect.poll(async () => { const [r, , b, much] = await tone(page); return much > 0.8 && b > r * 2; }, { timeout: 30_000 * SLOW }).toBe(true);
  await does(page, 'dance'); await expect.poll(() => sent.filter((t) => t === 'tally').length).toBe(1); await does(page, 'dance'); await page.waitForTimeout(500); expect(sent.filter((t) => t === 'tally')).toHaveLength(1);
  await expect(sign).toHaveAttribute('data-won', '5', { timeout: 60_000 * SLOW }); await expect(sign).toContainText(/Kreuzberg liegt vorn.*Berlin leuchtet jetzt in Limette/i); await expect.poll(async () => { const [r, g, b] = await tone(page); return g > 0.85 && r > 0.55 && b < 0.3; }, { timeout: 40_000 * SLOW }).toBe(true);
  now = FOUR + 2 * HOUR + 1000; say({ t: 'at', all: [], now }); await expect(sign).toHaveAttribute('data-won', 'all', { timeout: 30_000 * SLOW }); await expect(sign).toContainText(/Alle haben gewonnen/i);
  expect(errors).toEqual([]);
});

test('the projection: two players on the real server count together', async ({ page }) => {
  test.setTimeout(150_000 * SLOW); const server = await serve();
  try {
    const errors = await server.lead(page, await server.join('Anna')); await page.goto('./?debug#/berlin'); await worldLive(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(1850, 40, 2.28));
    const other = await (await server.join('Bernd')).enter(2449, 1960), heard = () => (other.heard as unknown as { t: string; votes?: number[] }[]).filter((m) => m.t === 'tally').at(-1)?.votes ?? [];
    other.say({ t: 'tally' }); await expect.poll(() => heard()[5], { timeout: 20_000 * SLOW }).toBe(1);
    // the server has to know first where she has gone
    await page.waitForTimeout(1500); await does(page, 'dance'); await expect.poll(heard, { timeout: 20_000 * SLOW }).toEqual(none.map((_, i) => Number(i === 1 || i === 5)));
    await page.getByTestId('world-office').click(); await page.getByTestId('office-tab-life').click(); await expect(page.getByTestId('tally-box').locator('li', { hasText: '50 %' })).toHaveCount(2); other(); expect(errors).toEqual([]);
  } finally { await server.close(); }
});

test('the projection: the admin sees the city in the colour of a district at once, and the real result again', async ({ page }) => {
  test.setTimeout(150_000 * SLOW); await login(page);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), panel = page.getByTestId('cheats'), pick = async (what: string) => { await page.getByTestId('cheats-open').click(); await panel.getByTestId('cheats-tab-world').click(); await panel.getByTestId(what).click(); }; await worldLive(page);
  await pick('count-7'); await expect(page.getByTestId('count')).toHaveAttribute('data-won', '7'); await expect.poll(async () => { const [r, g, , much] = await tone(page); return much > 0.8 && r > 0.9 && g < 0.3; }, { timeout: 30_000 * SLOW }).toBe(true);
  // nobody has voted in this city, so its own light comes back, except at six
  await pick('count-none'); const six = await page.evaluate(() => new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/Berlin' }).startsWith('18')); if (!six) await expect.poll(async () => (await tone(page))[3] < 0.2, { timeout: 30_000 * SLOW }).toBe(true);
  expect(errors).toEqual([]);
});
