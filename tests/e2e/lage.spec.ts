import { expect, test } from '@playwright/test';
import { manned, open, SLOW, undrawn, worldLive } from './helpers';

/** Calm pictures, and films even without a graphics chip, where AUTO shows none. */
const FILMS = { graphics: { quality: 'LOW', reducedMotion: true, liveMenu: 'ON' } };
interface W { __world: { ground: { height(x: number, z: number): number | null }; mover: object; camera: { yaw: number }; press: { heard(what: string): void } } }
/** As dayOf in src/world/guide/bulletin.ts. */
const today = Math.round(Date.parse(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(new Date())}T00:00:00Z`) / 864e5);
interface Diary { seen?: number; today?: object }

test('Berlin: the news of the day before come once a day, and again at the camera below the studio', async ({ page }) => {
  test.setTimeout(240_000 * SLOW);
  await page.addInitScript((yesterday) => { if (!localStorage.getItem('political-kombat/diary/1')) localStorage.setItem('political-kombat/diary/1', JSON.stringify({ day: yesterday, today: { pig: 1, wave: 31 }, before: { day: 0, n: {} }, seen: yesterday })); }, today - 1);
  // what everybody has done is greater news than what this player has: a server that says so is right
  const sent: { t: string; what?: string }[] = []; manned.add(page);
  await page.routeWebSocket(/^ws:\/\/localhost:8080/, (ws) => { const say = (m: object) => ws.send(JSON.stringify(m)); ws.onMessage((raw) => { const m = JSON.parse(String(raw)) as (typeof sent)[number]; sent.push(m); if (m.t === 'city') { say({ t: 'city', you: 1, people: [{ id: 1, name: 'Ich', look: '{}' }], crowd: 1, now: Date.now() }); say({ t: 'daily', day: today - 1, n: { bear: 12, wave: 480 } }); } }); });
  const errors = await open(page, FILMS, { path: '#/berlin', shows: 'world' }), use = page.getByTestId('world-use'), film = page.getByTestId('cutscene'), diary = () => page.evaluate(() => JSON.parse(localStorage.getItem('political-kombat/diary/1') ?? '{}') as Diary); await worldLive(page); const { seen } = await diary();
  // nobody asked for it: it comes by itself
  await expect(film).toHaveAttribute('data-state', 'playing', { timeout: 120_000 * SLOW }); await expect(film).toContainText('Die Lage ist unverändert ernst.', { timeout: 30_000 * SLOW }); expect((await diary()).seen).toBeGreaterThan(seen!);
  await page.getByTestId('scene-next').click(); await expect(film).toContainText('In Berlin tanzt wieder der Bär.', { timeout: 30_000 * SLOW }); await page.getByTestId('scene-skip').click(); await expect(film).toHaveCount(0, { timeout: 30_000 * SLOW });
  await page.evaluate(() => (window as unknown as W).__world.press.heard('dance')); await expect.poll(() => sent.filter((m) => m.t === 'tally')).toEqual([{ t: 'tally', what: 'dance' }]); expect((await diary()).today).toEqual({ dance: 1 });
  await page.evaluate(() => { const w = (window as unknown as W).__world, [x, z, h] = [-186.5, 1050.5, 2.64]; Object.assign(w.mover, { x, z, y: w.ground.height(x, z) ?? 1, vx: 0, vy: 0, vz: 0, heading: h }); w.camera.yaw = h; });
  await expect(use).toContainText(/Die Lage ansehen/i, { timeout: 90_000 * SLOW }); await undrawn(page); await page.keyboard.press('KeyE'); await expect(film).toHaveAttribute('data-state', 'playing', { timeout: 60_000 * SLOW });
  await page.getByTestId('scene-skip').click(); await expect(film).toHaveCount(0, { timeout: 30_000 * SLOW }); await expect(use).toContainText(/Die Lage ansehen/i, { timeout: 30_000 * SLOW }); expect(errors).toEqual([]);
});
