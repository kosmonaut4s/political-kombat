import { expect, type Page, test } from '@playwright/test';
// @ts-expect-error plain JavaScript of the server
import { FEST } from '../../server/src/catalog.js';
import { serve } from './economy.kit';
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
  // the clock of the city is set to shortly before one begins: every 448 seconds, 75 after the full round. Every fifth one is a piggy bank, and number 4 000 005 runs on Platz der Republik
  await page.evaluate(async () => { const w = (window as unknown as W).__world, n = 4_000_005, from = performance.now(); w.fest.clock = () => n * 448 + 75 - 12 + (performance.now() - from) / 1000; await w.jumpTo(-372, 60, 0.6); });
  await expect(fest).toHaveAttribute('data-phase', 'soon'); await expect(fest).toContainText(/Gleich geht es los/i); await expect(page.getByText(/Ein goldenes Sparschwein ist ausgebrochen/i)).toBeVisible();
  await follow(page); await expect(fest).toHaveAttribute('data-phase', 'on', { timeout: 40_000 * SLOW });
  await expect.poll(async () => Number(await fest.getAttribute('data-sum')), { timeout: 40_000 * SLOW }).toBeGreaterThan(1); await expect(fest).toContainText(/Mach es voll/i);
  await expect(fest).toHaveAttribute('data-phase', 'won', { timeout: 60_000 * SLOW }); await expect(credits).toContainText('140'); await expect(page.getByText(/platzt vor Glück/i)).toBeVisible();
  await expect(fest).toBeHidden({ timeout: 40_000 * SLOW }); await expect(credits).toContainText('140');
  expect(errors).toEqual([]);
});

/** Stands from now on where the next file comes down. */
const collect = (page: Page) => page.evaluate(() => {
  interface Rain { t: number; caught: Set<number>; each(t: number, f: (i: number, s: { x: number; y: number; z: number }, floor: number) => void): void }
  const w = (window as unknown as { __world: W['__world'] & { fest: { rain: { view: Rain } | null } } }).__world; setInterval(() => { const v = w.fest.rain?.view; let found = false; v?.each(v.t, (i, s, y) => { if (found || s.y > 1 || v.caught.has(i)) return; found = true; Object.assign(w.mover, { x: s.x + 0.5, z: s.z, y, vx: 0, vz: 0 }); }); }, 30);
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

/** Fetches an opinion in the lobby and runs through the door "Ja" with it, again and again. */
const vote = async (page: Page) => {
  await page.evaluate(() => {
    interface Doors { at: { x: number; y: number; z: number; yaw: number } }
    const w = (window as unknown as { __world: W['__world'] & { fest: { ballot: { view: Doors } | null; state: { phase: string; vote?: { has: boolean } } | null } } }).__world; let through = false;
    setInterval(() => {
      const at = w.fest.ballot?.view.at, s = w.fest.state; if (!at || s?.phase !== 'on') return; const go = (side: number, ahead: number) => Object.assign(w.mover, { x: at.x + side * Math.cos(at.yaw) + ahead * Math.sin(at.yaw), z: at.z - side * Math.sin(at.yaw) + ahead * Math.cos(at.yaw), y: at.y + 0.05, vx: 0, vz: 0 });
      if (!s.vote?.has) { through = false; go(0, 3.9); } else { go(-5.8, through ? -8 : -6); through = !through; }
    }, 250);
  });
  await expect(page.getByTestId('votes')).toContainText(/Ja [1-9]/i, { timeout: 40_000 * SLOW });
};

/** Picks up the bar that lies next and throws it in from the rim, again and again; in between they come too near once. */
const fill = async (page: Page) => {
  const fest = page.getByTestId('fest'); await page.evaluate(() => {
    interface Pit { at: { x: number; y: number; z: number }; wide: number; bars: { x: number; z: number }[]; lie: number[]; reach(me: { x: number; y: number; z: number }, wheels: boolean, t: number): number }
    const w = (window as unknown as { __world: W['__world'] & { fest: { pit: { view: Pit } | null; now: { t: number }; state: { phase: string; gold?: boolean } | null } } }).__world; let flown = false;
    setInterval(() => {
      const v = w.fest.pit?.view, s = w.fest.state; if (!v || s?.phase !== 'on' || !(w.mover as unknown as { grounded: boolean }).grounded) return; const go = (x: number, y: number, z: number) => Object.assign(w.mover, { x, y, z, vx: 0, vz: 0 });
      if (s.gold) { go(v.at.x, v.at.y, v.at.z + v.wide + 2); return; } if (!flown && v.wide > 3) { flown = true; go(v.at.x, v.at.y, v.at.z + v.wide - 0.4); return; }
      const t = w.fest.now.t, i = v.bars.findIndex((b, k) => v.reach({ x: b.x, y: v.lie[k], z: b.z }, false, t) >= 0); if (i >= 0) go(v.bars[i].x, v.lie[i], v.bars[i].z);
    }, 250);
  });
  await expect(page.getByText(/Eingespart! Bitte Abstand halten/i)).toBeVisible({ timeout: 40_000 * SLOW }); await expect.poll(async () => Number(await fest.getAttribute('data-sum')), { timeout: 40_000 * SLOW }).toBeGreaterThan(1);
};

for (const [kind, name, act] of [['pig', /Sparschwein-Jagd/i, follow], ['files', /Aktensturm/i, collect], ['bear', /Da steppt der Bär/i, dance], ['vote', /Hammelsprung/i, vote], ['hole', /Haushaltsloch/i, fill]] as const) test(`Berlin: the admin starts the event at once (${kind}), finds it on the map, and gets nothing for the preview`, async ({ page }) => {
  test.setTimeout(150_000 * SLOW); await login(page);
  const errors = await open(page, {}, BERLIN), fest = page.getByTestId('fest'), panel = page.getByTestId('cheats'); await worldLive(page);
  await page.getByTestId('cheats-open').click(); await panel.getByTestId('cheats-tab-world').click(); await panel.getByTestId(`fest-${kind}`).click();
  await expect(fest).toContainText(/Vorschau/i, { timeout: 40_000 * SLOW }); await expect(fest).toHaveAttribute('data-phase', 'on', { timeout: 40_000 * SLOW }); await expect(fest).toHaveAttribute('data-kind', kind);
  await page.keyboard.press('KeyP'); await expect(page.getByTestId('world-map')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 * SLOW });
  await page.getByTestId('map-fest').click(); await expect(page.getByTestId('map-route')).toContainText(name); await page.keyboard.press('Escape'); await expect(page.getByTestId('world-map')).toBeHidden();
  await act(page); await expect(fest).toHaveAttribute('data-phase', 'won', { timeout: 60_000 * SLOW }); await expect(page.getByText(kind === 'vote' ? /Das Gesetz gilt sofort/i : /nur die Vorschau/i)).toBeVisible(); await expect(page.getByTestId('world-credits')).toContainText('100');
  // what was decided stays on the display while it holds, also when the doors are gone again
  if (kind === 'vote') { await expect(page.getByTestId('law')).toHaveAttribute('data-power', '1', { timeout: 40_000 * SLOW }); expect(await page.evaluate(() => { const { gait } = (window as unknown as { __world: { gait: { speed: number; leap: number } } }).__world; return gait.speed >= 1 && gait.leap >= 1; })).toBe(true); }
  expect(errors).toEqual([]);
});

/** Two on the same square: from now on each stands where the next file comes down that nobody has; `only`: at first one takes the even ones and the other the odd ones, later both run for the same. */
const race = (page: Page, only: number) => page.evaluate((only) => {
  interface Rain { t: number; caught: Set<number>; each(t: number, f: (i: number, s: { x: number; y: number; z: number }, floor: number) => void): void }
  const w = (window as unknown as { __world: W['__world'] & { fest: { rain: { view: Rain } | null; state: { mine: number } | null } }; __both?: boolean }).__world;
  setInterval(() => { const v = w.fest.rain?.view; let found = false; v?.each(v.t, (i, s, y) => { if (found || s.y > 1 || v.caught.has(i) || (!(window as unknown as { __both?: boolean }).__both && i % 2 !== only)) return; found = true; Object.assign(w.mover, { x: s.x + 0.5, z: s.z, y, vx: 0, vz: 0 }); }); }, 30);
}, only);

test('Berlin with others: both see the same files, and one that both catch at once counts only once', async ({ browser, page }) => {
  test.setTimeout(240_000 * SLOW); const small = { width: 480, height: 270 }; await page.setViewportSize(small); const real = Date.now;
  const kit = await serve(), other = await (await browser.newContext({ viewport: small })).newPage(), pages = [page, other];
  try {
    const people = [await kit.join('Anna'), await kit.join('Boris')]; for (const [i, p] of pages.entries()) await kit.lead(p, people[i]); for (const p of pages) { await p.goto('./?debug#/berlin'); await worldLive(p); }
    // the clock of the server and those of both players go on to shortly before the next rain of files: every 448 seconds there is a show, 75 after the full round
    let show = Math.floor(real() / 448_000) + 1; while (!FEST.files(show)) show++; const begins = (show * 448 + 75) * 1000, ahead = begins - 4000 - real(); Date.now = () => real() + ahead;
    const had = await Promise.all(people.map((p) => p.credits()));
    for (const [i, p] of pages.entries()) { await p.evaluate(async ([now]) => { const w = (window as unknown as W & { __world: { fest: { state: { place: { x: number; z: number } } | null } } }).__world, from = performance.now(); w.fest.clock = () => now / 1000 + (performance.now() - from) / 1000; const { x, z } = w.fest.state!.place; await w.jumpTo(x, z, 0); }, [Date.now()]); await race(p, i); }
    const fest = pages.map((p) => p.getByTestId('fest')), state = (p: Page) => p.evaluate(() => { const { fest: f } = (window as unknown as { __world: { fest: { state: { sum: number; mine: number } | null; rain: { view: { caught: Set<number> } } | null } } }).__world; return { sum: f.state?.sum ?? 0, mine: f.state?.mine ?? 0, caught: [...(f.rain?.view.caught ?? [])].sort((a, b) => a - b) }; });
    for (const f of fest) { await expect(f).toHaveAttribute('data-kind', 'files', { timeout: 40_000 * SLOW }); await expect(f).toHaveAttribute('data-phase', 'on', { timeout: 40_000 * SLOW }); }
    // both have caught one, so both have helped; from now on they are after the same ones
    for (const p of pages) await expect.poll(async () => (await state(p)).mine, { timeout: 60_000 * SLOW }).toBeGreaterThan(0);
    for (const p of pages) await p.evaluate(() => { (window as unknown as { __both: boolean }).__both = true; });
    for (const f of fest) await expect(f).toHaveAttribute('data-phase', 'won', { timeout: 120_000 * SLOW });
    const [a, b] = [await state(page), await state(other)]; expect(a.sum).toBe(16); expect(b.sum).toBe(16); expect(a.mine + b.mine).toBe(16);
    // the same files are gone for both, and none has counted twice
    expect(b.caught).toEqual(a.caught); expect(a.caught).toHaveLength(16);
    for (const [i, p] of people.entries()) expect(await p.credits()).toBe(had[i] + 40); expect(kit.wrong()).toEqual([]);
  } finally { Date.now = real; await other.close(); await kit.close(); }
});
