import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, undrawn, worldLive } from './helpers';

interface Talks { moods: number[]; last: number; sign(i: number): string }
interface W { __world: { ground: { height(x: number, z: number): number | null }; mover: object; camera: { yaw: number }; extras: { job?: { deal: Talks | null } }[] } }
/** Where somebody stands before each of the three tables, and looks at it. */
const TABLES: readonly (readonly [number, number, number])[] = [[-577.78, -134.96, -0.559], [-585.9, -141, -1.571], [-577.78, -147.04, -2.583]], NAMES = ['Frau Mehr', 'Herr Weniger', 'Dr. Später'];
/** In the page: how everybody feels now, and who has to sign to end this chapter soonest. */
const look = (page: Page) => page.evaluate(() => {
  const now = (window as unknown as W).__world.extras.find((e) => e.job?.deal)?.job?.deal; if (!now) return null;
  const seen = new Set<string>(), ways: number[][] = [[]], from = (way: number[]) => { const d = new (now.constructor as new (starts: number[][]) => Talks)([now.moods]); d.last = now.last; return { d, how: way.map((i) => d.sign(i)).pop() }; };
  for (let way = ways.shift(); way; way = ways.shift()) for (let i = 0; i < 3; i++) { const all = [...way, i], { d, how } = from(all), key = `${d.moods} ${i}`; if (how === 'done') return { state: `${now.moods} ${now.last}`, way: all }; if (how === 'signed' && !seen.has(key)) { seen.add(key); ways.push(all); } }
  return { state: `${now.moods} ${now.last}`, way: [] };
});

test('Berlin: coalition talks are won when all three are equally unhappy, and bring credits once', async ({ page }) => {
  test.setTimeout(200_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), use = page.getByTestId('world-use'), job = page.getByTestId('job'), credits = page.getByTestId('world-credits'); await worldLive(page);
  const put = (x: number, z: number, heading: number) => page.evaluate(([x, z, h]) => { const w = (window as unknown as W).__world; Object.assign(w.mover, { x, z, y: w.ground.height(x, z) ?? 1, vx: 0, vy: 0, vz: 0, heading: h }); w.camera.yaw = h; }, [x, z, heading]);
  await put(-567, -141, -Math.PI / 2); await expect(use).toContainText(/Auftrag annehmen: Koalitionsverhandlung/i, { timeout: 60_000 * SLOW }); await page.keyboard.press('KeyE');
  await expect(job).toContainText(/Ziel: alle auf 2/i, { timeout: 60_000 * SLOW });
  // all of it has been drawn by now, from here on it is only asked what happens
  await undrawn(page);
  for (let n = 0, now = await look(page); now && n < 24; n++, now = await look(page)) {
    const [i] = now.way; expect(i, now.state).toBeDefined(); const { state } = now; await put(...TABLES[i]);
    await expect(use).toContainText(new RegExp(`Unterschreiben lassen: ${NAMES[i]}`, 'i'), { timeout: 30_000 * SLOW }); // whoever gets no answer presses once more, as at a computer that is busy
    await expect(async () => { if ((await look(page))?.state === state) await page.keyboard.press('KeyE'); expect((await look(page))?.state).not.toBe(state); }).toPass({ intervals: [500, 2_000, 5_000], timeout: 60_000 * SLOW });
  }
  await expect(job).toHaveCount(0); await expect(credits).toContainText('130', { timeout: 30_000 * SLOW }); await expect(page.getByTestId('world')).toContainText(/Alle drei sind gleich unzufrieden/i); expect(errors).toEqual([]);
});
