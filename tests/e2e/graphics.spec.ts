import { expect, type Page, test, type WebSocketRoute } from '@playwright/test';
import { finishAtOnce, live, open, ready, serverless, state } from './helpers';

interface Drawn { gl: { info: { memory: { geometries: number; textures: number } } }; canvas: HTMLCanvasElement; quality: { id: string } }
interface Stage { __fight?: { gr: Drawn; redraw(): void; paused: boolean; view: { time: number } } | null; __preview?: { gr: Drawn; render(dt: number): void; stop(): void } | null; __gpu?: WEBGL_lose_context }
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
  if (w.__fight) w.__fight.redraw(); else { w.__preview!.stop(); w.__preview!.render(0); }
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

/** Stands in for the server of the private rooms, see server/src/rooms.js: two people, one room. */
async function room(pages: Page[]) {
  const line: (WebSocketRoute | null)[] = [null, null], who: { name: string; fighter: string; outfit: number; ready: boolean; connected: boolean }[] = [];
  const tell = (i: number, m: object) => line[i]?.send(JSON.stringify(m)), rooms = () => { for (const i of [0, 1]) tell(i, { t: 'room', code: 'ABCDEF', side: i, arena: 'presse', players: [who[0] ?? null, who[1] ?? null] }); };
  for (const [i, page] of pages.entries()) await page.routeWebSocket(/^ws:\/\/localhost:8080/, (ws) => {
    line[i] = ws;
    ws.onMessage((raw) => {
      const m = JSON.parse(String(raw)) as { t: string; at?: number; name?: string; fighter?: string; outfit?: number };
      if (m.t === 'ping') tell(i, { t: 'pong', at: m.at });
      else if (m.t === 'create' || m.t === 'join') { who[i] = { name: m.name!, fighter: m.fighter!, outfit: m.outfit!, ready: false, connected: true }; rooms(); }
      else if (m.t === 'ready') { who[i].ready = true; rooms(); if (who.length > 1 && who.every((p) => p.ready)) for (const k of [0, 1]) tell(k, { t: 'start', seed: 7, side: k, arena: 'presse', players: who.map(({ name, fighter, outfit }) => ({ name, fighter, outfit })), rules: { roundsToWin: 2, time: 99, finishers: true } }); }
      else if (m.t === 'input' || m.t === 'check') tell(1 - i, m);
    });
  });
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
