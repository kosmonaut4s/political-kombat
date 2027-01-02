import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

const KEY = 'political-kombat/guide/1', SIX = ['anregung', 'niemand', 'termin', 'leise', 'register', 'berater'];
interface Hunted { hunt?: { runners?: { x: number; z: number; mood: string; bag: { id: string } }[] } }
interface W { __world: { mover: { x: number; z: number; heading: number }; jumpTo(x: number, z: number, heading: number): Promise<void>; extras: Hunted[] } }
const saved = (page: Page) => page.evaluate((k) => { const { bags, hunts } = JSON.parse(localStorage.getItem(k) ?? '{}') as { bags?: string[]; hunts?: number }; return { bags: bags?.length, hunts }; }, KEY);

test('the lobby hunt: whoever runs into the last briefcase has all seven, is paid once, and finds them on their break after a reload', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  await page.addInitScript(([k, bags]) => { if (!localStorage.getItem(k as string)) localStorage.setItem(k as string, JSON.stringify({ bags })); }, [KEY, SIX]);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), chip = page.getByTestId('lobby'); await worldLive(page); await expect(chip).toBeHidden();
  const had = await page.getByTestId('world-credits').textContent(); await page.evaluate(() => (window as unknown as W).__world.jumpTo(-354, 102, 0)); await expect(chip).toHaveAttribute('data-done', '6', { timeout: 40_000 * SLOW });
  // nobody on a slow machine is quick enough to run after it, so the player is put where it is
  await page.evaluate(() => { const w = (window as unknown as W).__world, last = w.extras.find((e) => e.hunt?.runners)!.hunt!.runners!.find((r) => r.bag.id === 'essen')!, n = setInterval(() => { if (last.mood === 'caught') clearInterval(n); else Object.assign(w.mover, { x: last.x, z: last.z }); }, 50); });
  await expect(chip).toHaveAttribute('data-done', '7', { timeout: 40_000 * SLOW }); await expect(page.getByText(/Alle sieben Koffer/)).toBeVisible({ timeout: 10_000 * SLOW }); await expect(chip).toContainText(/Kaffeepause/i);
  await expect(page.getByTestId('world-credits')).not.toHaveText(had!); expect(await saved(page)).toEqual({ bags: 7, hunts: 1 });
  await page.reload(); await worldLive(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(-354, 102, 0)); await expect(chip).toHaveAttribute('data-done', '7', { timeout: 40_000 * SLOW }); await expect(chip).toContainText(/Kaffeepause/i);
  expect(errors).toEqual([]);
});
