import { expect, type Page, test, type WebSocketRoute } from '@playwright/test';
import { finishAtOnce, live, manned, open, ready, serverless, state, wound } from './helpers';

interface Drawn { gl: { info: { memory: { geometries: number; textures: number } } }; canvas: HTMLCanvasElement; quality: { id: string } }
interface Stage { __fight?: { gr: Drawn; redraw(): void; paused: boolean; view: { time: number; advance(prev: unknown, cur: unknown, alpha: number, df: number, dt: number): void }; prev: unknown; state: unknown } | null; __preview?: { gr: Drawn; render(dt: number): void; stop(): void } | null; __gpu?: WEBGL_lose_context }
/** The browser takes the graphics chip away from the page, as phones do when another app comes to the front. */
const lose = (page: Page) => page.evaluate(() => { const w = window as unknown as Stage, gr = (w.__fight ?? w.__preview)!.gr; w.__gpu = gr.canvas.getContext('webgl2')!.getExtension('WEBGL_lose_context')!; w.__gpu.loseContext(); });
/** Waits until it is really back: until then the canvas still shows the old picture. */
const giveBack = (page: Page) => page.evaluate(() => {
  const w = window as unknown as Stage, { canvas } = (w.__fight ?? w.__preview)!.gr;
  return new Promise<void>((done) => { canvas.addEventListener('webglcontextrestored', () => setTimeout(done, 100), { once: true }); w.__gpu!.restoreContext(); });
});
/** The picture as it is now, without any time passing: 96 × 54 dots, and what the chip keeps for it. */
const picture = (page: Page) => page.evaluate(() => {
  const w = window as unknown as Stage, gr = (w.__fight ?? w.__preview)!.gr;
  // an arm that was looking for its way when the pause began has found it after a few of them
  if (w.__fight) { const { view, prev, state } = w.__fight; for (let i = 0; i < 4; i++) view.advance(prev, state, 1, 0, 0); w.__fight.redraw(); } else { w.__preview!.stop(); w.__preview!.render(0); }
  const c = Object.assign(document.createElement('canvas'), { width: 96, height: 54 }), g = c.getContext('2d')!; g.drawImage(gr.canvas, 0, 0, 96, 54);
  const { geometries, textures } = gr.gl.info.memory;
  return { dots: [...g.getImageData(0, 0, 96, 54).data], held: { geometries, textures } };
});
const off = (a: number[], b: number[]) => a.reduce((n, x, i) => n + Math.abs(x - b[i]), 0) / a.length;
const bright = (a: number[]) => a.reduce((n, x, i) => (i % 4 === 3 ? n : n + x), 0) / (a.length * 0.75);

async function training(page: Page) {
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').getByText('Training', { exact: true }).click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page); await ready(page, 1.6);
}

test('graphics: a fight goes on where it was when the chip comes back, three times, and keeps no more for it', async ({ page }) => {
  const errors = await open(page), held: unknown[] = [];
  await training(page);
  await page.waitForTimeout(500);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  const before = await picture(page), at = await state(page);
  expect(bright(before.dots), 'there is something to be seen').toBeGreaterThan(12);
  for (let i = 0; i < 3; i++) {
    await lose(page); await page.waitForTimeout(150); await giveBack(page);
    await expect.poll(() => page.evaluate(() => (window as unknown as Stage).__fight!.gr.gl.info.memory.geometries), { message: 'drawn by itself, although the fight is paused' }).toBeGreaterThan(20);
    const now = await picture(page);
    expect(off(now.dots, before.dots), 'the same picture, in the same light').toBeLessThan(0.6);
    expect(await state(page)).toEqual(at);
    held.push(now.held);
  }
  expect(held[2]).toEqual(held[0]);
  expect(errors).toEqual([]);
});

test('graphics: a running fight stops while there is no picture, says so, and goes on by itself', async ({ page }) => {
  const errors = await open(page), notice = page.getByTestId('lost-picture');
  await training(page);
  await lose(page);
  await expect(notice).toContainText('Der Kampf ist angehalten.');
  const stood = (await state(page)).frame;
  await page.waitForTimeout(600);
  expect((await state(page)).frame).toBe(stood);
  await giveBack(page);
  await expect(notice).toBeHidden();
  await expect.poll(async () => (await state(page)).frame).toBeGreaterThan(stood);
  await page.keyboard.down('KeyD');
  const x = (await state(page)).f[0].x;
  await expect.poll(async () => (await state(page)).f[0].x).not.toBe(x);
  await page.keyboard.up('KeyD');
  expect(errors).toEqual([]);
});

test('graphics: a fight gets a new canvas when the chip does not come back', async ({ page }) => {
  const errors = await open(page), notice = page.getByTestId('lost-picture');
  await training(page);
  const old = await page.evaluateHandle(() => (window as unknown as Stage).__fight!.gr.canvas);
  await page.evaluate(() => { const f = (window as unknown as { __fight: { state: { f: { hp: number }[] } } }).__fight.state.f; f[0].hp -= 111; f[1].hp -= 222; });
  await page.keyboard.press('Escape');
  const before = await picture(page), at = await state(page);
  await lose(page);
  const again = notice.getByRole('button', { name: 'Bild neu aufbauen' });
  await expect(again).toBeFocused({ timeout: 15_000 });
  await page.keyboard.press('Enter');
  await expect(notice).toBeHidden();
  expect(await old.evaluate((c) => c.isConnected)).toBe(false);
  expect(await page.locator('canvas').evaluateAll((l) => l.filter((c) => c === (window as unknown as Stage).__fight!.gr.canvas).length)).toBe(1);
  expect(off((await picture(page)).dots, before.dots)).toBeLessThan(0.6);
  expect(await state(page)).toEqual(at);
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect.poll(async () => (await state(page)).frame).toBeGreaterThan(at.frame);
  expect(errors).toEqual([]);
});

test('graphics: the selection comes back by itself or with a new canvas, and works meanwhile', async ({ page }) => {
  const errors = await open(page), notice = page.getByTestId('lost-picture'), held: unknown[] = [];
  const stands = (id: string) => expect.poll(() => page.evaluate((id) => { const s = (window as unknown as { __preview?: { slots: { key: string; show: unknown }[] } }).__preview?.slots[0]; return s?.key === id && !!s.show; }, id), { timeout: 30_000 }).toBe(true);
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').getByText('Training', { exact: true }).click();
  await page.locator('[data-char=merz]').click(); await stands('merz');
  await page.waitForTimeout(1500);
  const before = await picture(page);
  expect(bright(before.dots)).toBeGreaterThan(5);
  for (let i = 0; i < 3; i++) {
    await lose(page); await expect(notice).toContainText('Die Auswahl funktioniert trotzdem.'); await giveBack(page); await expect(notice).toBeHidden();
    const now = await picture(page);
    expect(off(now.dots, before.dots)).toBeLessThan(0.6);
    held.push(now.held);
  }
  expect(held[2]).toEqual(held[0]);
  await lose(page);
  await page.locator('[data-char=gysi]').click(); await stands('gysi');
  await notice.getByRole('button', { name: 'Bild neu aufbauen' }).click({ timeout: 15_000 });
  await expect(notice).toBeHidden();
  expect(bright((await picture(page)).dots)).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});

/** What the running fight is built from: the size of its shadows, of the mirror in the floor and of the pictures on the two figures, and how sharp these stay at a slant. */
const built = (page: Page) => page.evaluate(() => {
  const { view, gr } = (window as unknown as { __fight: { view: { quality: { id: string }; arena: { key: { castShadow: boolean; shadow: { map: { width: number } | null } } }; refl: { target: { width: number } } | null; fighters: { model: { outfitIndex: number; textures: { image: { width: number }; anisotropy: number }[] } }[] }; gr: Drawn } }).__fight, { key } = view.arena, worn = view.fighters.flatMap((f) => [...f.model.textures]);
  const { geometries, textures } = gr.gl.info.memory;
  return {
    level: view.quality.id, shadow: key.castShadow ? key.shadow.map?.width ?? 0 : 0, mirror: view.refl?.target.width ?? 0, sharp: [...new Set(worn.map((t) => t.anisotropy))],
    picture: Math.max(...worn.map((t) => t.image.width)), pictures: worn.length, outfits: view.fighters.map((f) => f.model.outfitIndex), held: { geometries, textures },
  };
});
test('graphics: another level chosen in the pause is there as soon as the settings are closed, at the same moment, and keeps no more for it', async ({ page }) => {
  test.setTimeout(process.env.CI ? 600_000 : 400_000);
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = await open(page), turning = page.getByTestId('turning');
  await training(page);
  // in the middle of a blow, with sparks in the air and somebody who has lost energy
  await page.evaluate(() => {
    const s = (window as unknown as { __fight: { state: { f: { x: number; state: string; energy: number }[] }; tick(m: [number, number]): void; setPaused(p: boolean): void; redraw(): void } }).__fight, [a, b] = s.state.f;
    s.setPaused(true);
    a.x = -0.45; b.x = 0.45; a.energy = 37;
    for (let i = 0; i < 40 && b.state !== 'HITSTUN'; i++) s.tick([i < 3 ? 32 : 0, 0]);
    s.redraw();
  });
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  const flying = () => page.evaluate(() => { const { add, mix } = (window as unknown as { __fight: { view: { fx: { particles: Record<'add' | 'mix', { n: number }> } } } }).__fight.view.fx.particles; return add.n + mix.n; });
  const at = await state(page), air = await flying(), choose = async (level: string) => {
    await page.getByRole('button', { name: 'Einstellungen', exact: true }).click();
    await expect(page.getByText('erst beim nächsten Kampf')).toHaveCount(0);
    await page.getByRole('group', { name: 'Qualität' }).getByRole('button', { name: level, exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('pause-menu')).toBeVisible();
    await expect(turning).toBeHidden({ timeout: 120_000 });
  };
  expect(at.f.map((f) => f.state)).toContain('HITSTUN'); expect(air).toBeGreaterThan(5);
  const low = await built(page), first = await picture(page), held: Record<string, unknown[]> = { LOW: [], HIGH: [] };
  expect(low).toMatchObject({ level: 'LOW', shadow: 0, mirror: 0, sharp: [1], picture: 1024 });
  for (let i = 0; i < 3; i++) {
    await choose('Hoch');
    const high = await built(page), now = await picture(page);
    expect(high).toMatchObject({ level: 'HIGH', shadow: 2048, mirror: 640, sharp: [8], picture: 2048, outfits: low.outfits });
    expect(high.pictures, 'the folds of cloth and skin').toBeGreaterThan(low.pictures);
    expect(off(now.dots, first.dots), 'another light, but the same picture').toBeLessThan(25);
    expect(await state(page)).toEqual(at); expect(await flying()).toBe(air);
    held.HIGH.push(high.held);
    await choose('Niedrig');
    const back = await built(page);
    expect({ ...back, held: 0 }).toEqual({ ...low, held: 0 });
    expect(off((await picture(page)).dots, first.dots), 'the picture there was at first').toBeLessThan(3);
    expect(await state(page)).toEqual(at);
    held.LOW.push(back.held);
  }
  expect(held.HIGH[2]).toEqual(held.HIGH[0]);
  expect(held.LOW[2]).toEqual(held.LOW[0]);
  // pictures of the same size, which only have to stay sharper
  await choose('Mittel');
  expect(await built(page)).toMatchObject({ level: 'MEDIUM', shadow: 1024, mirror: 384, sharp: [2], picture: 1024 });
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect.poll(async () => (await state(page)).frame, { timeout: 60_000 }).toBeGreaterThan(at.frame);
  expect(errors).toEqual([]);
});

test('graphics: what AUTO has chosen during a round is there when the next one begins, and the fight goes on by itself', async ({ page }) => {
  test.setTimeout(process.env.CI ? 400_000 : 180_000);
  await page.setViewportSize({ width: 640, height: 360 });
  const errors = await open(page, { graphics: { quality: 'AUTO', reducedMotion: false } });
  await page.keyboard.press('Enter'); await page.getByTestId('menu').locator('.menu-row').first().click(); await page.getByText('Einzeldebatte').click();
  for (const id of ['confirm', 'confirm', 'confirm-arena']) await page.getByTestId(id).click();
  await live(page); await ready(page, 1.6); await wound(page, 1, 0.5);
  const before = (await built(page)).level, next = before === 'LOW' ? 'MEDIUM' : 'LOW';
  await page.evaluate((id) => (window as unknown as { __fight: { gr: { apply(id: string): void } } }).__fight.gr.apply(id), next);
  await page.waitForTimeout(500); expect((await built(page)).level, 'not in the middle of a round').toBe(before);
  // the time is up
  await page.evaluate(() => { (window as unknown as { __fight: { state: { timer: number } } }).__fight.state.timer = 2; });
  await expect.poll(async () => (await built(page)).level, { timeout: 120_000 }).toBe(next); expect(await state(page)).toMatchObject({ round: 2, phase: 'announce' });
  await expect.poll(async () => (await state(page)).phase, { timeout: 60_000 }).toBe('fight'); await expect(page.getByTestId('turning')).toBeHidden();
  expect(errors).toEqual([]);
});

test('graphics: a level that cannot be loaded leaves the fight as it is and says so; one that AUTO has chosen waits for the end of the round', async ({ page }) => {
  test.setTimeout(process.env.CI ? 400_000 : 180_000);
  await page.setViewportSize({ width: 640, height: 360 });
  await open(page); await training(page);
  await page.keyboard.press('Escape');
  const before = await built(page), settings = page.getByRole('button', { name: 'Einstellungen', exact: true }), quality = page.getByRole('group', { name: 'Qualität' });
  // what AUTO does when the pictures come too slowly
  await page.evaluate(() => (window as unknown as { __fight: { gr: { apply(id: string): void } } }).__fight.gr.apply('MEDIUM'));
  await settings.click(); await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  await page.waitForTimeout(500);
  expect({ ...(await built(page)), held: 0 }).toEqual({ ...before, held: 0 });
  // the folds of cloth and skin, which only the higher levels have, do not arrive (a build puts a checksum into their names)
  await page.evaluate(() => { const get = window.fetch; window.fetch = (what, how) => (/_n\.(\w+\.)?webp/.test(what as string) ? Promise.reject(new TypeError('offline')) : get(what, how)); });
  await settings.click(); await quality.getByRole('button', { name: 'Hoch', exact: true }).click(); await page.keyboard.press('Escape');
  await expect(page.getByTestId('turning')).toContainText('ließ sich nicht laden', { timeout: 120_000 });
  expect({ ...(await built(page)), held: 0 }).toEqual({ ...before, held: 0 });
  const { frame } = await state(page);
  await page.getByRole('button', { name: 'Weiter', exact: true }).click();
  await expect.poll(async () => (await state(page)).frame, { timeout: 60_000 }).toBeGreaterThan(frame);
});

/** Stands in for the server of the private rooms, see server/src/rooms.js: two people, one room. */
async function room(pages: Page[]) {
  const line: (WebSocketRoute | null)[] = [null, null], who: { name: string; fighter: string; outfit: number; ready: boolean; connected: boolean }[] = [];
  const tell = (i: number, m: object) => line[i]?.send(JSON.stringify(m)), rooms = () => { for (const i of [0, 1]) tell(i, { t: 'room', code: 'ABCDEF', side: i, arena: 'presse', players: [who[0] ?? null, who[1] ?? null] }); };
  for (const [i, page] of pages.entries()) { manned.add(page); await page.routeWebSocket(/^ws:\/\/localhost:8080/, (ws) => {
    line[i] = ws;
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw)) as { t: string; at?: number; name?: string; fighter?: string; outfit?: number };
      if (m.t === 'ping') tell(i, { t: 'pong', at: m.at });
      else if (m.t === 'create' || m.t === 'join') { who[i] = { name: m.name!, fighter: m.fighter!, outfit: m.outfit!, ready: false, connected: true }; rooms(); }
      else if (m.t === 'ready') { who[i].ready = true; rooms(); if (who.length > 1 && who.every((p) => p.ready)) for (const k of [0, 1]) tell(k, { t: 'start', seed: 7, side: k, arena: 'presse', players: who.map(({ name, fighter, outfit }) => ({ name, fighter, outfit })), rules: { roundsToWin: 2, time: 99, finishers: true } }); }
      else if (m.t === 'input' || m.t === 'check') tell(1 - i, m);
    });
  }); }
}
test('graphics: online the match goes on for both while one of them has no picture', async ({ page, browser }) => {
  test.setTimeout(process.env.CI ? 400_000 : 180_000);
  const other = await (await browser.newContext({ viewport: { width: 640, height: 360 }, locale: 'de-DE' })).newPage(), errors: string[][] = [];
  await room([page, other]);
  for (const [i, p] of [page, other].entries()) {
    await serverless(p);
    errors.push(await open(p));
    await p.evaluate(() => { location.hash = '#/online'; });
    if (i) { await p.getByLabel('Raumcode').fill('ABCDEF'); await p.getByRole('button', { name: 'Beitreten' }).click(); } else await p.getByRole('button', { name: 'Raum erstellen' }).click();
    await expect(p.getByTestId('room-code')).toBeVisible();
  }
  for (const p of [page, other]) await p.getByRole('button', { name: 'Bereit', exact: true }).click();
  for (const p of [page, other]) await live(p);
  await lose(page);
  await expect(page.getByTestId('lost-picture')).toContainText('Der Kampf läuft weiter.');
  const from = [(await state(page)).frame, (await state(other)).frame];
  for (const [i, p] of [page, other].entries()) await expect.poll(async () => (await state(p)).frame, { timeout: 40_000 }).toBeGreaterThan(from[i] + 60);
  await giveBack(page);
  await expect(page.getByTestId('lost-picture')).toBeHidden();
  const back = (await state(page)).frame;
  await expect.poll(async () => (await state(page)).frame, { timeout: 40_000 }).toBeGreaterThan(back + 20);
  for (const p of [page, other]) await expect(p.getByText('nicht mehr synchron')).toBeHidden();
  expect(errors).toEqual([[], []]);
  await other.context().close();
});

test('graphics: whoever gets no new canvas either is told so and can leave the fight', async ({ page }) => {
  await open(page); const notice = page.getByTestId('lost-picture');
  await training(page);
  await lose(page);
  await page.evaluate(() => { const old = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...more: unknown[]) { return kind.startsWith('webgl') ? null : (old as (...a: unknown[]) => unknown).call(this, kind, ...more); } as typeof old; });
  const again = notice.getByRole('button', { name: 'Bild neu aufbauen' });
  await expect(again).toBeFocused({ timeout: 15_000 });
  await page.keyboard.press('Enter');
  await expect(notice).toContainText('Der Browser gibt die Grafik noch nicht frei.');
  await page.keyboard.press('ArrowDown');
  await expect(notice.getByRole('button', { name: 'Kampf verlassen' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu')).toBeVisible();
  await expect(notice).toHaveCount(0);
});

test('graphics: on a result nobody has touched yet, Enter goes on after a new canvas', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte', { exact: true }).click();
  for (const step of ['confirm', 'confirm', 'confirm-arena']) await page.getByTestId(step).click();
  await live(page); await ready(page);
  await finishAtOnce(page, 0);
  await expect(page.getByTestId('results')).toBeVisible();
  await lose(page);
  await expect(page.getByTestId('lost-picture').getByRole('button', { name: 'Bild neu aufbauen' })).toBeFocused({ timeout: 15_000 });
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('lost-picture')).toBeHidden();
  await expect(page.getByTestId('rematch')).toBeFocused();
});
