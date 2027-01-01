import { expect, type Page, test } from '@playwright/test';
import { serve } from './economy.kit';
import { open, SLOW, undrawn, worldLive } from './helpers';

interface World { walker: { view: { group: { position: { x: number; z: number } } } }; day: number; time: number; seated: string | null; trace: { reset(): void }; move(down: boolean): void; extras: { all?: Map<number, { walker: { view: { group: { position: { x: number; z: number } } } } | null }> }[]; mover: { x: number; y: number; z: number; heading: number }; camera: { yaw: number }; under: { folk: { list: { speed: number }[] }; on: boolean; light: number; load(): Promise<void>; rider: { aboard: { line: string; car: number } | null } }; jumpTo(x: number, z: number, h: number): Promise<boolean> }
const me = (page: Page) => page.evaluate(() => { const { mover: { y }, under } = (window as unknown as { __world: World }).__world; return { y, on: under.on }; });

test('the stairs of a station lead from the street down to the platform and up again', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await worldLive(page); await undrawn(page);
  // three metres before the stairs of Friedrichstraße, looking down them
  await page.evaluate(() => (window as unknown as { __world: World }).__world.jumpTo(661.9, -74, 3.272));
  await page.keyboard.down('KeyW'); await expect.poll(async () => (await me(page)).on, { timeout: 60_000 * SLOW }).toBe(true);
  // the platform lies almost a metre above the floor of the hall, which is that of the U6
  await expect.poll(async () => (await me(page)).y, { timeout: 60_000 * SLOW }).toBeLessThan(-13.9); await page.keyboard.up('KeyW');
  await expect(page.getByTestId('world-where')).toHaveText('U Friedrichstraße', { timeout: 20_000 * SLOW });
  // the same way back, and out into the street
  await page.evaluate(() => { (window as unknown as { __world: World }).__world.camera.yaw += Math.PI; });
  await page.keyboard.down('KeyW'); await expect.poll(async () => { const m = await me(page); return !m.on && m.y > -1; }, { timeout: 90_000 * SLOW }).toBe(true); await page.keyboard.up('KeyW');
  await expect(page.getByTestId('world-where')).not.toHaveText('U Friedrichstraße', { timeout: 20_000 * SLOW });
  expect(errors).toEqual([]);
});

/** Where the second car of the train to Hallesches Tor always stops at Friedrichstraße, with its doors open to the left, and the second of the day at which the first one is there: what trainsNear() and arrives() say. */
const CAR = { x: 643.289, y: -14.05, z: -68.231, yaw: 0.08274 }, FIRST = 20.24;
const inCar = (left: number, ahead: number) => { const s = Math.sin(CAR.yaw), c = Math.cos(CAR.yaw); return { x: CAR.x + left * c + ahead * s, y: CAR.y, z: CAR.z - left * s + ahead * c }; };
const put = (page: Page, at: { x: number; y: number; z: number }, to: { x: number; z: number }) => page.evaluate(async ([at, to]) => { const { __world: w } = window as unknown as { __world: World }; await w.under.load(); if (!w.under.on) w.move(true); Object.assign(w.mover, at); w.mover.heading = w.camera.yaw = Math.atan2(to.x - at.x, to.z - at.z); w.trace.reset(); }, [at, to] as const);
const aboard = (page: Page) => page.evaluate(() => (window as unknown as { __world: World }).__world.under.rider.aboard);

test('one rests on a bench of the platform, and the kiosk offers something', async ({ page }) => {
  test.setTimeout(120_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), use = page.getByTestId('world-use'), seated = () => page.evaluate(() => (window as unknown as { __world: World }).__world.seated); await worldLive(page); await undrawn(page);
  // beside the second bench of Friedrichstraße, on the side of the train to Hallesches Tor
  await put(page, { x: 646.08, y: CAR.y, z: -86.87 }, { x: 647.17, z: -86.97 }); await expect(use).toContainText(/Hinsetzen/i, { timeout: 30_000 * SLOW });
  // somebody else may sit there just now, for as long as it takes until their train comes
  await expect(async () => { await page.keyboard.press('KeyE'); expect(await seated()).toBe('bench'); }).toPass({ timeout: 60_000 * SLOW, intervals: [1500] }); await expect(use).toContainText(/Aufstehen/i);
  // whoever walks gets up, and still stands on the platform
  await page.keyboard.down('KeyW'); await expect.poll(seated, { timeout: 20_000 * SLOW }).toBeNull(); await page.keyboard.up('KeyW'); expect((await me(page)).on).toBe(true); expect((await me(page)).y).toBeCloseTo(CAR.y, 1);
  await put(page, { x: 646.8, y: CAR.y, z: -76.9 }, { x: 648, z: -77 }); await expect(use).toContainText(/Etwas am Kiosk kaufen/i, { timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE');
  // nobody pays for what they do not need
  await expect(page.getByTestId('world-credits')).toContainText('100');
  expect(errors).toEqual([]);
});

test('whoever knocks at the back of the right machine gets to a platform that is on no map, once for credits, and back again', async ({ page }) => {
  test.setTimeout(120_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), use = page.getByTestId('world-use'); await worldLive(page); await undrawn(page);
  for (const credits of ['130', '130']) {
    await put(page, { x: 647.81, y: CAR.y, z: -95.05 }, { x: 646.5, z: -94.9 }); await expect(use).toContainText(/Dreimal klopfen/i, { timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE');
    await expect.poll(async () => (await me(page)).y, { timeout: 20_000 * SLOW }).toBeLessThan(-24.5); await expect(page.getByTestId('world-where')).toHaveText('Abstellgleis', { timeout: 20_000 * SLOW }); await expect(page.getByTestId('world-credits')).toContainText(credits);
    await expect(use).toContainText(/Zurück auf den Bahnsteig/i, { timeout: 20_000 * SLOW }); await page.keyboard.press('KeyE'); await expect.poll(async () => (await me(page)).y, { timeout: 20_000 * SLOW }).toBeCloseTo(CAR.y, 1); expect((await me(page)).on).toBe(true);
  }
  expect(errors).toEqual([]);
});

test('a train comes, takes somebody to the next station and tells where it stops', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await worldLive(page); await undrawn(page); const rail = page.getByTestId('world-rail');
  await put(page, inCar(2.4, 0), inCar(0, 0)); await page.evaluate((t) => { (window as unknown as { __world: World }).__world.day = t; }, FIRST - 6);
  await expect(rail).toContainText('Hallesches Tor'); await expect(rail).toContainText('steht da', { timeout: 40_000 * SLOW }); await page.waitForTimeout(2500);
  await page.keyboard.down('KeyW'); await expect.poll(() => aboard(page), { timeout: 20_000 * SLOW }).toEqual(expect.objectContaining({ line: 'U6', car: 1 })); await page.keyboard.up('KeyW');
  await expect(rail).toContainText('Nächster Halt: Unter den Linden', { timeout: 60_000 * SLOW }); expect(await aboard(page)).not.toBeNull();
  // and is not alone in it
  expect(await page.evaluate(() => { const { folk } = (window as unknown as { __world: World }).__world.under; return folk.list.filter((p) => p.speed === 0).length; })).toBeGreaterThan(2);
  await expect(rail).toContainText('Hier: Unter den Linden', { timeout: 90_000 * SLOW }); await expect(page.getByTestId('world-where')).toHaveText('U Unter den Linden', { timeout: 20_000 * SLOW });
  expect(errors).toEqual([]);
});

test('two in the same car see each other stand still in it while it goes', async ({ browser, page }) => {
  test.setTimeout(240_000 * SLOW); const small = { width: 480, height: 270 }; await page.setViewportSize(small);
  const kit = await serve(), other = await (await browser.newContext({ viewport: small })).newPage(), pages = [page, other];
  try {
    await kit.lead(page, await kit.join('Anna')); await kit.lead(other, await kit.join('Boris')); for (const p of pages) { await p.goto('./?debug#/berlin'); await worldLive(p); await undrawn(p); }
    for (const [i, p] of pages.entries()) await put(p, inCar(3.4, i * 3), inCar(0, i * 3));
    // both get in at the same stop; nobody can turn the clock when everybody has the same
    const stands = () => page.evaluate(() => document.querySelector('[data-testid=world-rail]')?.textContent?.match(/Hallesches Tor(steht da)?/)?.[1] ?? ''); await expect.poll(stands, { timeout: 90_000 * SLOW, intervals: [100] }).toBe('steht da'); await page.waitForTimeout(2200);
    await Promise.all(pages.map((p, i) => put(p, inCar(0.2, 1 + i * 2), inCar(0.2, 6)))); for (const p of pages) await expect.poll(() => aboard(p), { timeout: 5000 * SLOW }).not.toBeNull();
    await expect(page.getByTestId('world-rail')).toContainText('Nächster Halt', { timeout: 60_000 * SLOW });
    for (let n = 0; n < 8; n++) for (const p of pages) {
      const far = await p.evaluate(() => { const { __world: w } = window as unknown as { __world: World }, all = w.extras.find((e) => e.all instanceof Map && [...e.all.values()].some((o) => o.walker))?.all, o = all && [...all.values()][0].walker!.view.group.position, own = w.walker.view.group.position; return o ? Math.hypot(o.x - own.x, o.z - own.z) : -1; });
      // at this speed a twentieth of a second would be a metre
      expect(far).toBeGreaterThan(1.7); expect(far).toBeLessThan(2.3); await p.waitForTimeout(250);
    }
  } finally { await other.close(); await kit.close(); }
});
