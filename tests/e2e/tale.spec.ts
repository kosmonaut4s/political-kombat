import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

const BERLIN = { path: '#/berlin', shows: 'world' }, KEY = 'political-kombat/guide/1';
interface W { __world: { mover: { x: number; z: number; heading: number }; jumpTo(x: number, z: number, heading: number): Promise<void>; ground: { height(x: number, z: number): number | null }; extras: { lantern?: { x: number; y: number; z: number } }[] } }
/** Beside a place, on the side it looks to, and looking at it. */
const before = async (page: Page, x: number, z: number, yaw: number, far: number) => {
  const at = [x + Math.sin(yaw) * far, z + Math.cos(yaw) * far, yaw + Math.PI] as const; await page.evaluate(([x, z, h]) => (window as unknown as W).__world.jumpTo(x, z, h), at);
  // the crowd may have pushed aside whoever comes out of the jump
  await page.evaluate(([x, z, h]) => { setInterval(() => Object.assign((window as unknown as W).__world.mover, { x, z, heading: h }), 100); }, at);
};
const saved = (page: Page) => page.evaluate((k) => (JSON.parse(localStorage.getItem(k) ?? '{}') as { tale?: number }).tale ?? 0, KEY);

test('the story of the light: the lantern tells who it was, the next chapter begins and is still there after a reload', async ({ page }) => {
  test.setTimeout(170_000 * SLOW);
  const errors = await open(page, {}, BERLIN), tale = page.getByTestId('tale'), use = page.getByTestId('world-use'), card = page.getByTestId('tale-card'); await worldLive(page);
  await expect(tale).toHaveAttribute('data-chapter', '0'); await expect(tale).toContainText(/Triff die Gaslaterne/i);
  await before(page, -205.5, 834, 0.6, 1.9); await expect(use).toContainText(/Mit der Laterne reden/i, { timeout: 40_000 * SLOW });
  // it stands on the pavement and not in it, though it was there before the ground
  expect(await page.evaluate(() => { const w = (window as unknown as W).__world, l = w.extras.find((e) => e?.lantern)!.lantern!; return l.y - w.ground.height(l.x, l.z)!; })).toBeCloseTo(0, 2); await page.keyboard.press('KeyE');
  // a browser without a graphics card is shown no film: there the lantern talks at once
  const skip = page.getByTestId('scene-skip'); await expect(skip.or(card)).toBeVisible({ timeout: 40_000 * SLOW }); if (await skip.isVisible()) await skip.click();
  await expect(card).toBeVisible({ timeout: 30_000 * SLOW }); await expect(card).toContainText(/Laterne Nummer 1826/i); expect(await saved(page)).toBe(0);
  for (const said of [/Baujahr/, /brenne mit Gas/, /auf zwei Federn/, /ich leuchte/]) { await expect(page.getByTestId('tale-text')).toHaveText(said); await page.keyboard.press('Enter'); }
  await expect(card).toBeHidden(); await expect(tale).toHaveAttribute('data-chapter', '1'); await expect(tale).toContainText(/Folge den leuchtenden Spuren/i); expect(await saved(page)).toBe(1);
  await page.reload(); await worldLive(page); await expect(tale).toHaveAttribute('data-chapter', '1');
  expect(errors).toEqual([]);
});
