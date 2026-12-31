import { expect, type Page, test } from '@playwright/test';
import { login, open, SLOW, worldLive } from './helpers';

const BERLIN = { path: '#/berlin', shows: 'world' };
interface Fest { clock(): number; show: { at: { x: number; z: number }; y: number; t: number; pig: unknown } | null; state: { phase: string } | null }
interface W { __world: { fest: Fest; now: number; mover: { x: number; y: number; z: number; vx: number; vz: number }; jumpTo(x: number, z: number, heading: number): Promise<void> } }
/** Runs beside it from now on, as somebody does who has caught up with it. */
const follow = (page: Page) => page.evaluate(() => { const w = (window as unknown as W).__world; setInterval(() => { const { show: s, state } = w.fest; if (s?.pig && s.t > 0 && state?.phase === 'on') Object.assign(w.mover, { x: s.at.x + 1.6, z: s.at.z, y: s.y, vx: 0, vz: 0 }); }, 30); });

test('Berlin: the golden piggy bank breaks out on a square, whoever is alone fills it by touching it, and is paid once', async ({ page }) => {
  test.setTimeout(170_000 * SLOW);
  // what it is about is said only once, so none may be on while the city loads: the day begins right after the end of one
  await page.addInitScript(() => { const now = Date.now.bind(Date), ahead = (4_000_000 * 448 + 75 + 180 + 9 + 5) * 1000 - now(); Date.now = () => now() + ahead; });
  const errors = await open(page, {}, BERLIN), fest = page.getByTestId('fest'), credits = page.getByTestId('world-credits'); await worldLive(page); await expect(credits).toContainText('100');
  // the clock of the city is set to shortly before one begins: every 448 seconds, 75 after the full round. Every third one is a piggy bank, and number 4 000 023 runs on Platz der Republik
  await page.evaluate(async () => { const w = (window as unknown as W).__world, n = 4_000_023, from = performance.now(); w.fest.clock = () => n * 448 + 75 - 12 + (performance.now() - from) / 1000; await w.jumpTo(-372, 60, 0.6); });
  await expect(fest).toHaveAttribute('data-phase', 'soon'); await expect(fest).toContainText(/Gleich geht es los/i); await expect(page.getByText(/Ein goldenes Sparschwein ist ausgebrochen/i)).toBeVisible();
  await follow(page); await expect(fest).toHaveAttribute('data-phase', 'on', { timeout: 40_000 * SLOW });
  await expect.poll(async () => Number(await fest.getAttribute('data-sum')), { timeout: 40_000 * SLOW }).toBeGreaterThan(1); await expect(fest).toContainText(/Mach es voll/i);
  await expect(fest).toHaveAttribute('data-phase', 'won', { timeout: 60_000 * SLOW }); await expect(credits).toContainText('140'); await expect(page.getByText(/platzt vor Glück/i)).toBeVisible();
  await expect(fest).toBeHidden({ timeout: 40_000 * SLOW }); await expect(credits).toContainText('140');
  expect(errors).toEqual([]);
});

/** Stands from now on where the next file comes down. */
const collect = (page: Page) => page.evaluate(() => {
  interface Rain { t: number; taken: Map<number, unknown>; each(t: number, f: (i: number, s: { x: number; y: number; z: number }, floor: number) => void): void }
  const w = (window as unknown as { __world: W['__world'] & { fest: { rain: { view: Rain } | null } } }).__world; setInterval(() => { const v = w.fest.rain?.view; let found = false; v?.each(v.t, (i, s, y) => { if (found || s.y > 1 || v.taken.has(i)) return; found = true; Object.assign(w.mover, { x: s.x + 0.5, z: s.z, y, vx: 0, vz: 0 }); }); }, 30);
});

/** Goes in front of the bear and makes every move that the box asks for, with the keys. */
const dance = async (page: Page) => {
  const fest = page.getByTestId('fest'), sum = async () => Number(await fest.getAttribute('data-sum'));
  await page.evaluate(() => { const w = (window as unknown as { __world: W['__world'] & { fest: { stage: { view: { at: { x: number; y: number; z: number }; yaw: number } } } } }).__world, { at, yaw } = w.fest.stage.view; Object.assign(w.mover, { x: at.x + Math.sin(yaw) * 7, z: at.z + Math.cos(yaw) * 7, y: at.y + 0.1, vx: 0, vz: 0 }); });
  const digit = { winken: 1, lachen: 2, tanzen: 3, muskeln: 4 } as const;
  for (let i = 1; i <= 3; i++) {
    await expect(fest).toHaveAttribute('data-move', /./, { timeout: 30_000 * SLOW }); const move = (await fest.getAttribute('data-move')) as keyof typeof digit;
    await page.keyboard.press('KeyG'); await page.keyboard.press(`Digit${digit[move]}`); await expect.poll(sum, { timeout: 12_000 * SLOW }).toBeGreaterThanOrEqual(i);
    // two of them show that it counts; so that nobody has to dance for a minute only one is missing then
    if (i === 2) await page.evaluate(() => { (window as unknown as { __world: { fest: { tally: { hunt: { sum: number } } } } }).__world.fest.tally.hunt.sum = 9; });
    if (i < 3) await expect(fest).not.toHaveAttribute('data-move', move, { timeout: 20_000 * SLOW });
  }
};

for (const [kind, name, act] of [['pig', /Sparschwein-Jagd/i, follow], ['files', /Aktensturm/i, collect], ['bear', /Da steppt der Bär/i, dance]] as const) test(`Berlin: the admin starts the event at once (${kind}), finds it on the map, and gets nothing for the preview`, async ({ page }) => {
  test.setTimeout(150_000 * SLOW); await login(page);
  const errors = await open(page, {}, BERLIN), fest = page.getByTestId('fest'), panel = page.getByTestId('cheats'); await worldLive(page);
  await page.getByTestId('cheats-open').click(); await panel.getByTestId('cheats-tab-world').click(); await panel.getByTestId(`fest-${kind}`).click();
  await expect(fest).toContainText(/Vorschau/i, { timeout: 40_000 * SLOW }); await expect(fest).toHaveAttribute('data-phase', 'on', { timeout: 40_000 * SLOW }); await expect(fest).toHaveAttribute('data-kind', kind);
  await page.keyboard.press('KeyP'); await expect(page.getByTestId('world-map')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 * SLOW });
  await page.getByTestId('map-fest').click(); await expect(page.getByTestId('map-route')).toContainText(name); await page.keyboard.press('Escape'); await expect(page.getByTestId('world-map')).toBeHidden();
  await act(page); await expect(fest).toHaveAttribute('data-phase', 'won', { timeout: 60_000 * SLOW }); await expect(page.getByText(/nur die Vorschau/i)).toBeVisible(); await expect(page.getByTestId('world-credits')).toContainText('100');
  expect(errors).toEqual([]);
});
