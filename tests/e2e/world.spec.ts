import { expect, test } from '@playwright/test';
import { live, open, put, type Win, world, worldLive as ready, SLOW, undrawn } from './helpers';

test('world: somebody walks, runs, climbs stairs, meets a wall, reads a sign and changes the view', async ({ page }) => {
  const errors = await open(page, {}, { path: '#/berlin/test', shows: 'world' });
  await ready(page);
  await expect.poll(async () => (await world(page)).chunks, { timeout: 30_000 * SLOW }).toBeGreaterThan(3);
  const start = await world(page);
  expect(start.hip).toBe(true);

  await page.keyboard.down('KeyW');
  await expect.poll(async () => start.z - (await world(page)).z, { timeout: 30_000 * SLOW }).toBeGreaterThan(1);
  await page.keyboard.down('ShiftLeft');
  await expect.poll(async () => (await world(page)).speed, { timeout: 30_000 * SLOW }).toBeGreaterThan(4.5);
  await page.keyboard.up('ShiftLeft');
  // a key that is let go while Ctrl is held is let go
  await page.keyboard.down('Control'); await page.keyboard.up('KeyW'); await page.keyboard.up('Control');
  await expect.poll(async () => (await world(page)).speed).toBe(0);
  await page.keyboard.down('KeyW');

  // up the stairs and against the wall at their end
  await put(page, 160, 122, Math.PI);
  await expect.poll(async () => (await world(page)).y, { timeout: 60_000 * SLOW }).toBeGreaterThan(0.8);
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
  await page.keyboard.press('Escape'); await page.getByTestId('world-leave').click();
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
    await expect.poll(async () => (await world(page)).chunks, { timeout: 30_000 * SLOW }).toBeGreaterThan(3);
    // the opponent comes after the ground
    await expect.poll(async () => (await world(page)).people, { timeout: 60_000 * SLOW }).toBe(1);
    seen.push(await page.evaluate(async () => {
      const w = (window as unknown as Win).__world!;
      for (let i = 0; i < 12; i++) { w.advance(1 / 60); await new Promise((r) => { setTimeout(r, 0); }); }
      const { geometries, textures } = w.gr.gl.info.memory;
      return { geometries, textures };
    }));
    // what the world finds out about the device is not true of a fight
    const gr = await page.evaluateHandle(() => (window as unknown as Win).__world!.gr);
    if (visit === 2) await gr.evaluate((g) => { g.apply('MEDIUM'); g.before = -1; });
    await page.keyboard.press('Escape'); await page.getByTestId('world-leave').click();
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

test('Berlin: while it loads the city is seen from above, can be moved and says what is there, and then gives way to the world', async ({ page }) => {
  // the city itself comes late, so that there is time to look
  let come = () => {}; const late = new Promise<void>((yes) => { come = yes; }); await page.route(/assets\/world\//, async (r) => { await late; await r.continue(); });
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), map = page.getByTestId('loading-map'), bar = map.getByRole('progressbar');
  await expect(map).toBeVisible(); await expect(bar).toHaveAttribute('aria-valuenow', '0');
  const { width, height } = page.viewportSize()!; await page.mouse.move(width / 2, height / 2); await page.mouse.down(); await page.mouse.move(width / 2 - 120, height / 2 - 40, { steps: 4 }); await page.mouse.up(); await page.mouse.click(width / 2 + 60, height / 2);
  await map.getByRole('button', { name: 'Vergrößern' }).click(); await expect(map.locator('.loadmap-tip')).toBeVisible();
  come(); await ready(page); await expect(map).toHaveCount(0); await expect(page.getByTestId('world-figure')).toBeVisible();
  // whoever is out there has come before anybody walks; without a graphics chip nobody waits for them
  if (!(await page.evaluate(() => (window as unknown as { __world: { gr: { software: boolean } } }).__world.gr.software))) {
    const people = () => page.evaluate(() => performance.getEntriesByType('resource').filter((e) => /assets\/(people|sky|heroes|characters)\//.test(e.name)).length), before = await people();
    expect(before).toBeGreaterThan(10); await page.waitForTimeout(3000); expect(await people()).toBe(before);
  }
  expect(errors).toEqual([]);
});

test('Berlin: another graphics level is made ready behind the city from above, and one stands where one stood', async ({ page }) => {
  test.slow();
  // between two events in the city (one every 448 seconds, see guide/fests.ts): what begins meanwhile brings shaders of its own
  await page.clock.setFixedTime((448 * 4e6 + 300) * 1000);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), map = page.getByTestId('loading-map'), city = page.getByTestId('world'); await ready(page); await expect(map).toHaveCount(0);
  type Chip = { gr: { software: boolean; quality: { id: string }; gl: { info: { programs: unknown[] } } } }; const chip = () => page.evaluate(() => { const { gr } = (window as unknown as { __world: Chip }).__world; return { software: gr.software, level: gr.quality.id, programs: gr.gl.info.programs.length }; });
  test.skip((await chip()).software, 'without a graphics chip it is changed at once, which takes minutes');
  const at = await world(page), choose = async (level: string) => { await page.keyboard.press('Escape'); await page.getByRole('group', { name: 'Qualität' }).getByRole('button', { name: level, exact: true }).click(); };
  await choose('Hoch'); await expect(map).toBeVisible(); await expect(city).toHaveAttribute('data-status', 'loading');
  // whoever closes the settings meanwhile does not walk off blindly
  await page.getByTestId('world-stay').click(); await page.keyboard.down('KeyW');
  await expect(city).toHaveAttribute('data-status', 'live', { timeout: 60_000 }); await page.keyboard.up('KeyW'); await expect(map).toHaveCount(0);
  const after = await world(page); expect(Math.hypot(after.x - at.x, after.z - at.z)).toBeLessThan(1);
  const had = await chip(); expect(had.level).toBe('HIGH'); await page.waitForTimeout(3000); expect((await chip()).programs - had.programs).toBeLessThanOrEqual(2);
  // who changes their mind in the middle gets the last one
  await choose('Niedrig'); await page.getByRole('group', { name: 'Qualität' }).getByRole('button', { name: 'Mittel', exact: true }).click(); await page.getByTestId('world-stay').click();
  await expect(city).toHaveAttribute('data-status', 'live', { timeout: 60_000 }); await expect(map).toHaveCount(0); expect((await chip()).level).toBe('MEDIUM');
  await page.keyboard.down('KeyW'); await expect.poll(async () => (await world(page)).speed).toBeGreaterThan(1); await page.keyboard.up('KeyW');
  expect(errors).toEqual([]);
});

test('Berlin: P opens the large map, nobody walks meanwhile, and Escape closes the map only', async ({ page }) => {
  test.slow();
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), map = page.getByTestId('world-map');
  await ready(page);
  await expect(page.getByTestId('mini-map')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 * SLOW });
  await expect(page.getByTestId('world-where')).toHaveText('Pariser Platz');
  await page.keyboard.down('KeyW');
  await expect.poll(async () => (await world(page)).speed, { timeout: 30_000 * SLOW }).toBeGreaterThan(1);
  await page.keyboard.press('KeyP');
  await expect(map).toHaveAttribute('data-ready', 'true');
  await expect(map).toBeFocused();
  await expect(map.getByRole('heading', { name: 'Pariser Platz' })).toBeVisible();
  const at = await world(page), gate = map.getByRole('button', { name: 'Brandenburger Tor' }), there = async () => (await gate.boundingBox())!.x;
  // before its first picture nothing on the map is where it belongs
  await expect.poll(there).toBeGreaterThan(0);
  const x = await there();
  await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyD'); await expect.poll(there).toBeLessThan(x - 60); await page.keyboard.up('KeyD');
  await map.getByRole('button', { name: 'Zu mir' }).click();
  await gate.click();
  await expect(page.getByTestId('map-card')).toContainText('Langhans');
  expect(await world(page)).toMatchObject({ x: at.x, z: at.z });
  await page.keyboard.press('Escape');
  await expect(map).toBeHidden();
  await expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live');
  const after = await world(page);
  expect(Math.hypot(after.x - at.x, after.z - at.z)).toBeLessThan(0.5);
  // the test area has no plan
  await page.keyboard.press('Escape'); await page.getByTestId('world-leave').click();
  await expect(page.getByTestId('menu')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/berlin/test'; });
  await ready(page);
  await page.keyboard.press('KeyP');
  await page.waitForTimeout(500);
  await expect(map).toBeHidden(); await expect(page.getByTestId('mini-map')).toBeHidden();
  expect(errors).toEqual([]);
});

test('Berlin: M shows the city from above, one walks on meanwhile, and Escape brings the camera back to where it was', async ({ page }) => {
  test.slow();
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' });
  await ready(page);
  await expect(page.getByTestId('mini-map')).toHaveAttribute('data-ready', 'true', { timeout: 60_000 * SLOW });
  await undrawn(page);
  // `high` and `perspective` change with the key, the lens and the signs only with the next picture: so nothing is read before a whole picture has been made
  const picture = () => page.evaluate(() => new Promise<void>((yes) => { requestAnimationFrame(() => requestAnimationFrame(() => yes())); }));
  /** the camera as seen from the player: metres beside, above and behind them, and its lens */
  const lens = async () => { await picture(); return page.evaluate(() => { const { camera: c, mover: m } = (window as unknown as { __world: { camera: { high: number; up: boolean; perspective: string; yaw: number; pitch: number; lens: { fov: number; near: number; position: { x: number; y: number; z: number } } }; mover: { x: number; y: number; z: number } } }).__world, p = c.lens.position, n = (v: number) => +v.toFixed(2); return { high: c.high, up: c.up, at: [p.x - m.x, p.y - m.y, p.z - m.z].map(n), fov: n(c.lens.fov), near: n(c.lens.near), yaw: n(c.yaw), pitch: n(c.pitch), perspective: c.perspective }; }); };
  const high = (is: number) => expect.poll(async () => (await lens()).high, { timeout: 60_000 * SLOW }).toBe(is), map = page.getByTestId('world-map'), menu = page.locator('[role=dialog]:not(.map)');
  // the camera falls into place behind somebody who has just arrived
  let was = await lens(); await expect.poll(async () => { const last = was; was = await lens(); return JSON.stringify(last) === JSON.stringify(was); }, { timeout: 30_000 * SLOW, intervals: [700] }).toBe(true);

  await page.keyboard.press('KeyM'); await high(1);
  expect((await lens()).at[1]).toBeGreaterThan(150); await expect(map).toHaveAttribute('data-live', 'true'); await expect(page.getByTestId('map-live')).toHaveAttribute('aria-pressed', 'true'); await expect(map).toContainText('Gehen');
  const start = await world(page);
  await page.keyboard.down('KeyW'); await expect.poll(async () => { const at = await world(page); return Math.hypot(at.x - start.x, at.z - start.z); }, { timeout: 30_000 * SLOW }).toBeGreaterThan(1); await page.keyboard.up('KeyW');
  const near = (await lens()).at; expect(Math.hypot(near[0], near[2])).toBeLessThan(near[1] * 0.05);
  await expect.poll(async () => (await world(page)).speed, { timeout: 30_000 * SLOW }).toBe(0);
  await page.keyboard.press('Escape'); await high(0); expect(await lens()).toEqual(was); await expect(menu).toHaveCount(0); await expect(map).toHaveCount(0);

  // both looks of the map can do the same: here a place is moved to the middle and chosen over the city, and shown on the plan
  await page.keyboard.press('KeyM'); await high(1); const gate = map.getByRole('button', { name: 'Brandenburger Tor' }), there = async () => { await picture(); const b = (await gate.boundingBox())!; return [b.x, b.y].map(Math.round); };
  await expect.poll(async () => (await there())[0]).toBeGreaterThan(0); const [gx, gy] = await there(), stood = await world(page);
  await page.mouse.move(640, 300); await page.mouse.down(); await page.mouse.move(700, 340, { steps: 6 }); await page.mouse.up(); await expect.poll(there).toEqual([gx + 60, gy + 40]);
  await gate.click(); await expect(page.getByTestId('map-card')).toContainText('Langhans'); await expect.poll(async () => { const last = await there(); await page.waitForTimeout(400); return JSON.stringify(last) === JSON.stringify(await there()); }, { timeout: 30_000 * SLOW }).toBe(true);
  const seen = await there(), far = (await lens()).at; expect(Math.hypot(far[0], far[2])).toBeGreaterThan(5);
  await page.getByTestId('map-plan').click(); await expect(map).not.toHaveAttribute('data-live'); await expect(map).toHaveAttribute('data-ready', 'true'); await expect(page.getByTestId('map-card')).toContainText('Langhans'); expect(await there()).toEqual(seen);
  await page.keyboard.press('KeyM'); await expect(map).toHaveAttribute('data-live', 'true'); expect((await lens()).high).toBe(1); expect(await there()).toEqual(seen);
  await page.keyboard.press('KeyP'); await expect(map).not.toHaveAttribute('data-live'); await page.keyboard.press('KeyP'); await expect(map).toHaveCount(0); await high(0); expect(await lens()).toEqual(was); expect(await world(page)).toMatchObject({ x: stood.x, z: stood.z });

  // from the own eyes, and with the button at the mini map
  await page.keyboard.press('KeyV'); await expect.poll(async () => (await lens()).perspective).toBe('first'); await expect.poll(async () => (await lens()).at[0], { timeout: 30_000 * SLOW }).toBe(0); const eyes = await lens();
  await page.getByTestId('mini-above').click(); await high(1); await page.keyboard.press('KeyM'); await page.keyboard.press('KeyM'); await high(1); await page.getByTestId('map-close').click(); await high(0); expect(await lens()).toEqual(eyes);
  // below, Escape means the menu again
  await page.keyboard.press('Escape'); await expect(menu).toBeVisible();
  expect(errors).toEqual([]);
});

test('Berlin: the real city is there, one can walk through the gate, and all of it goes away again', async ({ page }) => {
  test.slow();
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), seen: { chunks: number; left: number; textures: number }[] = [];
  for (let visit = 0; visit < 3; visit++) {
    await ready(page);
    // the opponents come one after the other, with the lowest quality two of them
    await expect.poll(async () => (await world(page)).people, { timeout: 60_000 * SLOW }).toBe(2);
    let before = -1;
    await expect.poll(async () => { const { chunks } = await world(page), same = chunks === before; before = chunks; return same && chunks > 3; }, { timeout: 60_000 * SLOW, intervals: [1500] }).toBe(true);
    seen.push(await page.evaluate(async () => {
      const w = (window as unknown as Win).__world!;
      for (let i = 0; i < 6; i++) { w.advance(1 / 60); await new Promise((r) => { setTimeout(r, 0); }); }
      // passers-by and machines are still on their way, sooner or later: so what counts is what lies on the graphics chip and stands in no scene any more
      type Thing = { parent: Thing | null; geometry?: { _listeners?: { dispose?: unknown[] } }; traverse(f: (o: Thing) => void): void };
      let top = (w as unknown as { view: { world: Thing } }).view.world; while (top.parent) top = top.parent;
      const here = new Set<unknown>(); top.traverse(({ geometry: g }) => { if (g?._listeners?.dispose?.length) here.add(g); });
      const { geometries, textures } = w.gr.gl.info.memory;
      return { chunks: w.chunks.count, left: geometries - here.size, textures };
    }));
    if (visit === 2) {
      await put(page, -70, 301.7, -Math.PI / 2);
      // running: without a graphics card a picture takes so long that the world loses time, and walking took longer than the test may wait
      await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
      await expect.poll(async () => (await world(page)).x, { timeout: 150_000 * SLOW }).toBeLessThan(-94);
      await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
      expect((await world(page)).room).toBe(true);
    }
    await page.keyboard.press('Escape'); await page.getByTestId('world-leave').click();
    await expect(page.getByTestId('menu')).toBeVisible();
    if (visit < 2) await page.evaluate(() => { location.hash = '#/berlin'; });
  }
  // a few more or less are chance: some things are only sent to the graphics chip once somebody carries them into the picture. Over eight visits there were 159 to 169 shapes and 101 to 104 pictures, up and down, and they did not grow.
  expect(seen[2].chunks).toBe(seen[1].chunks);
  for (const k of ['left', 'textures'] as const) expect(seen[2][k] - seen[1][k], k).toBeLessThanOrEqual(12);
  expect(errors).toEqual([]);
});
