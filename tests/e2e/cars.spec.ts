import { expect, type Page, test } from '@playwright/test';
import { serve } from './economy.kit';
import { SLOW, worldLive } from './helpers';

interface Offer { kind: string; car: number; x: number; z: number; flies: boolean }
interface W { __world: {
  seated: string | null; inside: boolean; dials: { kind: string; speed: number; car: number } | null; hail(): Offer | null; board(o: Offer): boolean; jumpTo(x: number, z: number, h: number): void;
  mover: { x: number; y: number; z: number; vx: number; vz: number }; ground: { height(x: number, z: number): number | null };
  view: { cars: { taken: { parked(): Iterable<Offer> }; traffic: { gone: Uint8Array; spot(c: number, out: number[]): boolean; yaw: Float32Array } | null } };
} }
const state = (page: Page) => page.evaluate(() => {
  const { __world: w } = window as unknown as W, { taken, traffic } = w.view.cars, some = (o: Offer) => ({ kind: o.kind, car: o.car, x: o.x, z: o.z });
  return { seated: w.seated, inside: w.inside, me: { x: w.mover.x, z: w.mover.z, v: Math.hypot(w.mover.vx, w.mover.vz) }, parked: [...taken.parked()].map(some), gone: traffic ? [...traffic.gone.keys()].filter((c) => traffic.gone[c]) : [] };
});

test('Berlin: a car of the traffic is stopped, driven and left, and somebody else hears of it and drives on with it', async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(300, 283), kerb = () => boris.heard.filter((m) => m.t === 'kerb').at(-1)?.all ?? [];
    await page.goto('./?debug#/berlin'); await worldLive(page);
    await page.evaluate(() => {
      const { __world: w } = window as unknown as W; w.jumpTo(300, 283, 1.6);
      // the way of the traffic so far is made up for in small pieces, one in each picture: without a graphics card that would take minutes
      const cars = w.view.cars as unknown as { prepare(f: object): unknown }, old = cars.prepare.bind(cars);
      cars.prepare = (f) => { const until = performance.now() + 500; let r = old(f); while (!r && performance.now() < until) r = old({ ...f, dt: 0 }); return r; };
    });
    await expect.poll(() => page.evaluate(() => {
      // below one after the other, until one of them has room to come down
      const { __world: w } = window as unknown as W, t = w.view.cars.traffic, o = [0, 0]; if (!t) return false;
      for (let c = 0; c < t.yaw.length; c++) {
        if (!t.spot(c, o) || Math.hypot(o[0] - 300, o[1] - 283) > 100) continue;
        const [x, z] = o, y = w.ground.height(x, z); if (y === null) continue;
        Object.assign(w.mover, { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true }); const offer = w.hail(); if (offer) return w.board(offer);
      }
      return false;
    }), { timeout: 40_000 * SLOW, intervals: [100] }).toBe(true);
    await expect(page.getByTestId('dials')).toBeVisible({ timeout: 20_000 * SLOW });
    const from = await state(page), [car] = from.gone; expect(from.inside).toBe(true); expect(from.gone).toHaveLength(1);
    await expect.poll(() => kerb().map((k) => [k[1], k.length])).toEqual([[car, 3]]);
    // number of the car and its kind, see cityNet
    await expect.poll(() => boris.heard.some((m) => m.t === 'at' && m.all?.some((a) => Math.floor(((a[7] ?? 0) - 10) / 20) === car && a[7] >= 10)), { timeout: 10_000 * SLOW }).toBe(true);
    await page.keyboard.down('KeyW'); await expect.poll(async () => { const { me } = await state(page); return Math.hypot(me.x - from.me.x, me.z - from.me.z); }, { timeout: 30_000 * SLOW }).toBeGreaterThan(3); await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyE'); await expect.poll(async () => (await state(page)).seated).toBeNull();
    await expect.poll(() => kerb()[0]?.length).toBe(7); const [[kind, , era, x, y, z]] = kerb(), { parked: [here] } = await state(page); expect(Math.hypot(x - here.x, z - here.z)).toBeLessThan(0.5);
    // Boris goes there and drives on with it
    boris.say({ t: 'at', at: [x, y, z, 0, 0, 1] }); boris.say({ t: 'kerb', take: [kind, car, era] });
    await expect.poll(async () => (await state(page)).parked.length, { timeout: 10_000 * SLOW }).toBe(0); expect((await state(page)).gone).toEqual([car]);
    boris(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});
