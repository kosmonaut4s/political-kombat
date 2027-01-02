import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, undrawn, worldLive } from './helpers';

interface Phrase { lane: number; at: number; fact: boolean; mark: string | null }
interface Duel { phase: string; t: number; turn: number; now: { all: Phrase[] }; update(dt: number): void }
interface W { __world: { ground: { height(x: number, z: number): number | null }; mover: { x: number; z: number }; camera: { yaw: number }; extras: { touches?: EventTarget; duel: Duel | null; stand: { x: number; z: number } }[] } }
const put = (page: Page) => page.evaluate(() => { const w = (window as unknown as W).__world, [x, z, h] = [-272.5, 45.7, 1.54]; Object.assign(w.mover, { x, z, y: w.ground.height(x, z) ?? 1, vx: 0, vy: 0, vz: 0, heading: h }); w.camera.yaw = h; });
/** Holds the rest of the speeches in no time, with the keys: the phrases, or what somebody could check. */
const hold = (page: Page, what: 'phrases' | 'facts') => page.evaluate((what) => {
  const show = (window as unknown as W).__world.extras.find((e) => e.touches)!, d = show.duel!, codes = ['KeyA', 'KeyW', 'KeyD'];
  for (let i = 0; i < 200 && d.phase !== 'end'; i++) {
    if (d.phase === 'speak') for (const p of d.now.all) if (p.fact === (what === 'facts') && !p.mark) { d.t = p.at; dispatchEvent(new KeyboardEvent('keydown', { code: codes[p.lane], bubbles: true, cancelable: true })); }
    d.update(0.5);
  }
  return d.phase;
}, what);
const take = async (page: Page) => { await put(page); await expect(page.getByTestId('world-use')).toContainText(/Auftrag annehmen: Phrasen-Duell/i, { timeout: 60_000 * SLOW }); await page.keyboard.press('KeyE'); await expect(page.getByTestId('speech')).toBeVisible({ timeout: 30_000 * SLOW }); };

test('Berlin: who says nothing wins the duel of phrases, who says something loses it, and both can go on', async ({ page }) => {
  test.setTimeout(160_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), end = page.getByTestId('speech-end'), credits = page.getByTestId('world-credits'); await worldLive(page);
  await take(page); await expect(page.getByTestId('speech')).toContainText('Seifenblasen treffen'); await expect(page.getByTestId('speech-0')).toHaveText('A');
  // somebody stands at the lectern; all of it has been drawn by now
  expect(await page.evaluate(() => { const { mover, extras } = (window as unknown as W).__world, { stand } = extras.find((e) => e.touches)!; return Math.hypot(mover.x - stand.x, mover.z - stand.z); })).toBeLessThan(0.3); await undrawn(page);
  expect(await hold(page, 'facts')).toBe('end'); await expect(end).toContainText(/Duell verloren/i); await expect(end).toContainText('Die Rede enthielt Aussagen.'); await expect(end.getByTestId('speech-prize')).toHaveCount(0);
  // nothing ends it in its first second
  await expect(async () => { if (await end.count()) await page.getByTestId('speech-again').click(); await expect(page.getByTestId('speech')).toBeVisible({ timeout: 1_000 }); }).toPass({ timeout: 20_000 * SLOW });
  expect(await hold(page, 'phrases')).toBe('end'); await expect(end).toContainText(/Duell gewonnen/i); await expect(end).toContainText('Niemand weiß, worüber.'); await expect(end.getByTestId('speech-prize')).toHaveText('+30 Credits', { timeout: 20_000 * SLOW });
  await expect(async () => { await page.keyboard.press('Escape'); await expect(end).toHaveCount(0, { timeout: 1_000 }); }).toPass({ timeout: 20_000 * SLOW }); await expect(credits).toContainText('130', { timeout: 20_000 * SLOW });
  expect(await page.evaluate(() => (JSON.parse(localStorage.getItem('political-kombat/guide/1') ?? '{}') as { done?: string[] }).done)).toContain('speech'); expect(errors).toEqual([]);
});

test('Berlin: whoever leaves the lectern in the middle walks on and gets nothing', async ({ page }) => {
  test.setTimeout(120_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await worldLive(page); await take(page); await undrawn(page); await page.keyboard.press('Escape'); await expect(page.getByTestId('speech')).toHaveCount(0);
  // the job is there again, and nobody moves by the keys of the duel any more
  await put(page); await expect(page.getByTestId('world-use')).toContainText(/Phrasen-Duell/i, { timeout: 30_000 * SLOW }); await expect(page.getByTestId('world-credits')).toContainText('100');
  const from = await page.evaluate(() => (window as unknown as W).__world.mover.x); await page.keyboard.down('KeyS'); await expect.poll(() => page.evaluate((x) => Math.abs((window as unknown as W).__world.mover.x - x), from), { timeout: 20_000 * SLOW }).toBeGreaterThan(0.5); await page.keyboard.up('KeyS'); expect(errors).toEqual([]);
});
