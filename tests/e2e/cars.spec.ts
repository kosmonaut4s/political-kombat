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

/** The way of the traffic so far is made up for in small pieces, one in each picture: without a graphics card that would take minutes, and until then there are no cars at all. */
const hasten = () => {
  const cars = (window as unknown as W).__world.view.cars as unknown as { prepare(f: object): unknown }, old = cars.prepare.bind(cars);
  cars.prepare = (f) => { const until = performance.now() + 500; let r = old(f); while (!r && performance.now() < until) r = old({ ...f, dt: 0 }); return r; };
};
test('Berlin: a car of the traffic is stopped, driven and left, and somebody else hears of it and drives on with it', async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(300, 283), kerb = () => boris.heard.filter((m) => m.t === 'kerb').at(-1)?.all ?? [];
    await page.goto('./?debug#/berlin'); await worldLive(page);
    await page.evaluate(() => {
      const { __world: w } = window as unknown as W; w.jumpTo(300, 283, 1.6);
    }); await page.evaluate(hasten);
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

interface Bones { getObjectByName(n: string): Bones | undefined; updateWorldMatrix(up: boolean, down: boolean): void; matrixWorld: { elements: number[]; clone(): Bones['matrixWorld']; invert(): Bones['matrixWorld'] }; visible: boolean }
interface Seen { __world: { extras: { transport?: unknown; all?: Map<number, { walker: { view: { group: Bones & { parent: Bones } } } | null; post: { held: { sat: { hip: { x: number; y: number; z: number } } } | null } | null }> }[]; view: { cars: { cabins: { all: { used: boolean; root: Bones }[] } } } } }
test('Berlin: whoever drives past sits in the car for the others as well, all the way', async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(300, 283);
    await page.goto('./?debug#/berlin'); await worldLive(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(300, 283, 1.6)); await page.evaluate(hasten);
    const y = await page.evaluate(() => (window as unknown as W).__world.ground.height(300, 283)); if (y === null) throw new Error('no ground');
    // round and round in a sedan at eight metres a second: number of the kind, see cityNet
    const began = Date.now(), drives = setInterval(() => { const a = (Date.now() - began) / 1000 * 0.8; boris.say({ t: 'at', at: [306 + Math.sin(a) * 9, y, 283 - Math.cos(a) * 9, Math.atan2(Math.cos(a), Math.sin(a)), 7.2, 1, 11] }); }, 100);
    try {
      const off = () => page.evaluate(() => new Promise<number | null>((yes) => {
        const { __world: w } = window as unknown as Seen; let n = 0, worst = 0;
        const look = () => {
          const o = [...w.extras.find((e) => e.transport)!.all!.values()][0], root = w.view.cars.cabins.all.find((c) => c.used)?.root, hip = o?.post?.held?.sat.hip, body = o?.walker?.view.group;
          const bone = body?.getObjectByName('pelvis'); if (!root || !hip || !body?.parent.visible || !bone) { yes(null); return; }
          bone.updateWorldMatrix(true, false); root.updateWorldMatrix(true, false);
          const m = root.matrixWorld.clone().invert().elements, p = bone.matrixWorld.elements, at = [0, 1, 2].map((i) => m[i] * p[12] + m[i + 4] * p[13] + m[i + 8] * p[14] + m[i + 12]);
          worst = Math.max(worst, Math.hypot(at[0] - hip.x, at[1] - hip.y, at[2] - hip.z)); if (++n < 20) requestAnimationFrame(look); else yes(worst);
        };
        requestAnimationFrame(look);
      }));
      let worst: number | null = null; await expect.poll(async () => (worst = await off()), { timeout: 60_000 * SLOW }).not.toBeNull(); expect(worst).toBeLessThan(0.02);
    } finally { clearInterval(drives); }
    boris(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});
