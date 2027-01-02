import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, undrawn, worldLive } from './helpers';

interface Hours { phase: string; open: boolean; left: number; done: number; at: number; line: number[]; who: { long: number; back: boolean; wish: { needs: string | null } } | null; update(dt: number): void }
interface W { __world: { ground: { height(x: number, z: number): number | null }; mover: { x: number; z: number }; camera: { yaw: number }; extras: { gave?: unknown; hours: Hours | null }[] } }
const THINGS = ['can', 'wrench', 'cake', 'duck', 'horn', 'stamp'];
const put = (page: Page) => page.evaluate(() => { const w = (window as unknown as W).__world, [x, z, h] = [926.2, 601.6, -2.4]; Object.assign(w.mover, { x, z, y: w.ground.height(x, z) ?? 1, vx: 0, vy: 0, vz: 0, heading: h }); w.camera.yaw = h; });
const take = async (page: Page) => { await put(page); await expect(page.getByTestId('world-use')).toContainText(/Auftrag annehmen: Bürgersprechstunde/i, { timeout: 60_000 * SLOW }); await page.keyboard.press('KeyE'); await expect(page.getByTestId('hours')).toBeVisible({ timeout: 30_000 * SLOW }); };
/** Serves the rest in no time with the keys: `sends` of them go to room 12 first, and whoever needs nothing is listened to. */
const serve = (page: Page, sends: number) => page.evaluate(([things, sends]) => {
  const h = (window as unknown as W).__world.extras.find((e) => e.gave)!.hours!, key = (code: string) => dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true })); let sent = 0;
  for (let i = 0; i < 20_000 && h.phase !== 'end'; i++) { const who = h.who; if (h.open && who) { if (sent < sends && !who.back) { key('KeyX'); sent++; } else if (who.wish.needs && h.at > who.long) key(`Digit${things.indexOf(who.wish.needs) + 1}`); } h.update(0.05); }
  return { phase: h.phase, done: h.done, left: h.left };
}, [THINGS, sends] as const);

test('Berlin: whoever listens and helps closes the desk with ten of ten, and those from room 12 come back', async ({ page }) => {
  test.setTimeout(160_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), end = page.getByTestId('hours-end'); await worldLive(page); await take(page); await expect(page.getByTestId('hours')).toContainText('Lass die Leute ausreden.'); await undrawn(page);
  const { phase, done, left } = await serve(page, 4); expect(phase).toBe('end'); expect(done).toBe(10); expect(left).toBeGreaterThan(20);
  await expect(end).toContainText(/Feierabend/i); await expect(end).toContainText('10 / 10'); await expect(end).toContainText('An Zimmer 12 geschickt4'); await expect(end).toContainText('Von dort zurück4'); await expect(end.getByTestId('hours-prize')).toHaveText('+30 Credits', { timeout: 20_000 * SLOW });
  // nothing ends it in its first second
  await expect(async () => { await page.keyboard.press('Escape'); await expect(end).toHaveCount(0, { timeout: 1_000 }); }).toPass({ timeout: 20_000 * SLOW }); await expect(page.getByTestId('world-credits')).toContainText('130', { timeout: 20_000 * SLOW });
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('political-kombat/guide/1') ?? '{}') as { done?: string[] }).done)).toContain('hours');
  // whoever gets up can walk again
  const from = await page.evaluate(() => (window as unknown as W).__world.mover.x); await page.keyboard.down('KeyS'); await expect.poll(() => page.evaluate((x) => { const { mover } = (window as unknown as W).__world; return Math.hypot(mover.x - x, mover.z - 598); }, from), { timeout: 20_000 * SLOW }).toBeGreaterThan(1.5); await page.keyboard.up('KeyS'); expect(errors).toEqual([]);
});

test('Berlin: a wrong thing costs ten seconds, and when the time is up there is nothing for it, but another go', async ({ page }) => {
  test.setTimeout(160_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), end = page.getByTestId('hours-end'); await worldLive(page); await take(page); await undrawn(page);
  const { before, code } = await page.evaluate((things) => { const h = (window as unknown as W).__world.extras.find((e) => e.gave)!.hours!; for (let i = 0; i < 400 && !(h.open && h.at > 0); i++) h.update(0.05); return { before: h.left, code: `Digit${(things.indexOf(h.who!.wish.needs ?? 'can') + (h.who!.wish.needs ? 1 : 0)) % 6 + 1}` }; }, THINGS);
  await page.keyboard.press(code); await expect(page.getByTestId('hours')).toContainText('−10 Sekunden'); expect(await page.evaluate(() => (window as unknown as W).__world.extras.find((e) => e.gave)!.hours!.left)).toBeLessThan(before - 9.9);
  // nobody does anything until the time is over
  await page.evaluate(() => { const h = (window as unknown as W).__world.extras.find((e) => e.gave)!.hours!; for (let i = 0; i < 9000 && h.phase !== 'end'; i++) h.update(0.05); });
  await expect(end).toContainText(/Sprechzeit vorbei/i); await expect(end.getByTestId('hours-prize')).toHaveCount(0);
  await expect(async () => { if (await end.count()) await page.getByTestId('hours-again').click(); await expect(page.getByTestId('hours')).toBeVisible({ timeout: 1_000 }); }).toPass({ timeout: 20_000 * SLOW }); await expect(page.getByTestId('hours-clock')).toHaveText('3:00');
  await page.keyboard.press('Escape'); await expect(page.getByTestId('hours')).toHaveCount(0); await expect(page.getByTestId('world-credits')).toContainText('100'); expect(errors).toEqual([]);
});
