import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

// the third of ROOFS
const FOOT = { x: 2482.77, z: -211.2, turn: 0.961 }, ROOF = 27.99;
const me = (page: Page) => page.evaluate(() => { const { x, y, z, grounded } = (window as unknown as { __world: { mover: { x: number; y: number; z: number; grounded: boolean } } }).__world.mover; return { x, y, z, grounded }; });

test('a lift takes the player up to the party on a roof, where people dance, and down again', async ({ page }) => {
  test.setTimeout(120_000 * SLOW);
  // whoever has been up there keeps it: for all others it opens later
  await page.addInitScript(() => localStorage.setItem('political-kombat/guide/1', '{"seen":["dach-planwirtschaft"]}'));
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await worldLive(page);
  await page.evaluate(({ x, z, turn }) => (window as unknown as { __world: { jumpTo(x: number, z: number, h: number): Promise<boolean> } }).__world.jumpTo(x, z, turn + Math.PI), FOOT);
  // the first picture there: without a graphics card it takes more than half a minute, and until then the offer of the last place stands
  const use = page.getByTestId('world-use'); await expect(use).toContainText('Mit dem Aufzug zur Party: Club Planwirtschaft', { timeout: 60_000 * SLOW });
  await page.keyboard.press('KeyE'); await expect(use).toContainText('Mit dem Aufzug nach unten', { timeout: 20_000 * SLOW });
  const top = await me(page); expect(top.y).toBeCloseTo(ROOF, 1); expect(top.grounded).toBe(true);
  await expect.poll(() => page.evaluate(() => (window as unknown as { __world: { view: { people: { guests: { clip: string }[] } } } }).__world.view.people.guests.filter((p) => p.clip === 'dance').length), { timeout: 30_000 * SLOW }).toBeGreaterThan(1);
  // forward onto the dance floor: still up there
  await page.keyboard.down('KeyW'); await expect.poll(async () => { const m = await me(page); return Math.hypot(m.x - top.x, m.z - top.z); }, { timeout: 30_000 * SLOW }).toBeGreaterThan(2.2); await page.keyboard.up('KeyW');
  expect((await me(page)).y).toBeCloseTo(ROOF, 1); await expect(use.filter({ hasText: 'Aufzug' })).toHaveCount(0, { timeout: 20_000 * SLOW });
  await page.keyboard.down('KeyS'); await expect(use).toContainText('Mit dem Aufzug nach unten', { timeout: 30_000 * SLOW }); await page.keyboard.up('KeyS');
  await page.keyboard.press('KeyE'); await expect(use).toContainText('Mit dem Aufzug zur Party', { timeout: 20_000 * SLOW });
  const low = await me(page); expect(low.y).toBeLessThan(5); expect(Math.hypot(low.x - FOOT.x, low.z - FOOT.z)).toBeLessThan(0.5);
  expect(errors).toEqual([]);
});
