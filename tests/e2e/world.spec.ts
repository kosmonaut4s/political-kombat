import { expect, type Page, test } from '@playwright/test';
import { live, open } from './helpers';

/** The part of the open world that is reachable with ?debug in the address. */
interface World {
  mover: { x: number; y: number; z: number; vx: number; vz: number; heading: number; grounded: boolean };
  camera: { perspective: string; yaw: number; body: boolean; lens: { near: number; position: { x: number; y: number; z: number } } };
  ground: { clear(x: number, y: number, z: number, r: number): boolean };
  chunks: { count: number };
  walker: { view: { joint(n: string): { x: number; y: number; z: number } } };
  gr: { before: number; quality: { id: string }; apply(id: string): void; gl: { info: { memory: { geometries: number; textures: number } } } };
  advance(dt: number): void;
}
type Win = { __world?: World | null };
const world = (page: Page) => page.evaluate(() => {
  const w = (window as unknown as Win).__world!, m = w.mover, p = w.camera.lens.position, hip = w.walker.view.joint('pelvis');
  return { x: m.x, y: m.y, z: m.z, speed: Math.hypot(m.vx, m.vz), grounded: m.grounded, view: w.camera.perspective, body: w.camera.body, chunks: w.chunks.count, room: w.ground.clear(p.x, p.y, p.z, w.camera.lens.near), hip: Number.isFinite(hip.x + hip.y + hip.z) };
});
const put = (page: Page, x: number, z: number, yaw: number) => page.evaluate(([x, z, yaw]) => {
  const w = (window as unknown as Win).__world!;
  Object.assign(w.mover, { x, y: 0, z, vx: 0, vy: 0, vz: 0, heading: yaw, grounded: true }); w.camera.yaw = yaw;
}, [x, z, yaw] as const);
const ready = (page: Page) => expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live', { timeout: 60_000 });

test('world: somebody walks, runs, climbs stairs, meets a wall, reads a sign and changes the view', async ({ page }) => {
  const errors = await open(page, {}, { path: '#/berlin/test', shows: 'world' });
  await ready(page);
  await expect.poll(async () => (await world(page)).chunks, { timeout: 30_000 }).toBeGreaterThan(3);
  const start = await world(page);
  expect(start.hip).toBe(true);

  await page.keyboard.down('KeyW');
  await expect.poll(async () => start.z - (await world(page)).z, { timeout: 30_000 }).toBeGreaterThan(1);
  await page.keyboard.down('ShiftLeft');
  await expect.poll(async () => (await world(page)).speed, { timeout: 30_000 }).toBeGreaterThan(4.5);
  await page.keyboard.up('ShiftLeft');
  // a key that is let go while Ctrl is held is let go
  await page.keyboard.down('Control'); await page.keyboard.up('KeyW'); await page.keyboard.up('Control');
  await expect.poll(async () => (await world(page)).speed).toBe(0);
  await page.keyboard.down('KeyW');

  // up the stairs and against the wall at their end
  await put(page, 160, 122, Math.PI);
  await expect.poll(async () => (await world(page)).y, { timeout: 60_000 }).toBeGreaterThan(0.8);
  await page.keyboard.up('KeyW');
  await expect.poll(async () => (await world(page)).speed).toBe(0);
  const up = await world(page);
  expect(up.grounded).toBe(true); expect(up.room).toBe(true); expect(up.hip).toBe(true);

  // in an alley the camera has no room behind somebody, and does not take it either
  await put(page, 146.35, 182, 1.2);
  await expect.poll(async () => (await world(page)).body).toBe(false);
  expect((await world(page)).room).toBe(true);

  await put(page, 128.2, 143.4, Math.PI - 0.3);
  await expect(page.getByTestId('world-use')).toBeVisible();
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('world-text')).toContainText('World Engine');
  await page.keyboard.press('KeyE');
  await expect(page.getByTestId('world-text')).toBeHidden();
  await page.keyboard.press('KeyV');
  await expect.poll(async () => (await world(page)).view).toBe('first');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu')).toBeVisible();
  // the next page is there a moment before the last one has been put away
  await expect.poll(() => page.evaluate(() => (window as unknown as Win).__world ?? null)).toBeNull();
  expect(errors).toEqual([]);
});

test('world: whoever leaves while it is still loading keeps their keys, and nothing of it turns up later', async ({ page }) => {
  let come = () => {};
  const held = new Promise<void>((r) => { come = r; });
  await page.route('**/*.glb*', async (r) => { await held; await r.continue().catch(() => undefined); });
  const errors = await open(page, {}, { path: '#/berlin/test', shows: 'world' }), taken = () => page.evaluate(() => !window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW', cancelable: true })));
  await expect.poll(() => page.evaluate(() => performance.getEntriesByType('resource').some((e) => e.name.includes('WorldSession')))).toBe(true);
  await page.waitForTimeout(500);
  await expect(page.getByTestId('world')).toHaveAttribute('data-status', 'loading');
  expect(await taken()).toBe(false);
  await page.evaluate(() => { location.hash = '#/online'; });
  await expect(page.getByTestId('world')).toBeHidden();
  come();
  await page.waitForTimeout(2500);
  expect(await taken()).toBe(false);
  expect(await page.evaluate(() => [location.hash, (window as unknown as Win).__world ?? null])).toEqual(['#/online', null]);
  expect(errors).toEqual([]);
});

test('world: it gives back what it has used, and a fight runs afterwards as before', async ({ page }) => {
  const errors = await open(page, {}, { path: '#/berlin/test', shows: 'world' }), seen: unknown[] = [];
  for (let visit = 0; visit < 3; visit++) {
    await ready(page);
    await expect.poll(async () => (await world(page)).chunks, { timeout: 30_000 }).toBeGreaterThan(3);
    seen.push(await page.evaluate(async () => {
      const w = (window as unknown as Win).__world!;
      for (let i = 0; i < 12; i++) { w.advance(1 / 60); await new Promise((r) => { setTimeout(r, 0); }); }
      const { geometries, textures } = w.gr.gl.info.memory;
      return { geometries, textures };
    }));
    // what the world finds out about the device is not true of a fight
    const gr = await page.evaluateHandle(() => (window as unknown as Win).__world!.gr);
    if (visit === 2) await gr.evaluate((g) => { g.apply('MEDIUM'); g.before = -1; });
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('menu')).toBeVisible();
    await expect.poll(() => gr.evaluate((g) => [g.quality.id, g.before >= 0])).toEqual(['LOW', true]);
    if (visit < 2) await page.evaluate(() => { location.hash = '#/berlin/test'; });
  }
  expect(seen[2]).toEqual(seen[1]);
  await page.getByTestId('menu').getByText('Fight', { exact: true }).click();
  await page.getByText('Einzeldebatte').click();
  await page.getByTestId('confirm').click(); await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  expect(errors).toEqual([]);
});
