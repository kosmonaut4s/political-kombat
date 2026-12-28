import { expect, test } from '@playwright/test';
import { open, serverless } from './helpers';

const menu = async (page: Parameters<typeof open>[0]) => { await page.keyboard.press('Enter'); await expect(page.getByTestId('menu')).toBeVisible(); };

test('arrow keys stay in the field somebody is writing in', async ({ page }) => {
  await open(page);
  await menu(page);
  await page.evaluate(() => { location.hash = '#/feedback'; });
  const text = page.getByRole('textbox', { name: 'Nachricht' });
  await text.click();
  await page.keyboard.type('Hallo');
  await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowDown');
  await expect(text).toBeFocused();
  await page.keyboard.press('End'); await page.keyboard.press('ArrowLeft'); await page.keyboard.type('X');
  await expect(text).toHaveValue('HallXo');
  await page.evaluate(() => { location.hash = '#/online'; });
  const code = page.getByRole('textbox', { name: 'Raumcode' });
  await code.click();
  await page.keyboard.type('ABC'); await page.keyboard.press('ArrowLeft'); await page.keyboard.type('X');
  await expect(code).toHaveValue('ABXC');
  // up and down have no other use in a single line and still lead on
  await page.keyboard.press('ArrowUp');
  await expect(code).not.toBeFocused();
});

test('whoever has left the menu is not pulled into the fight, not even while the next page is still loading', async ({ page }) => {
  await open(page);
  await menu(page);
  // the editor is loaded when it is needed; here it takes longer than the shockwave after the click on Fight
  await page.route(/StoryEditor/, async (r) => { await new Promise((done) => setTimeout(done, 1300)); await r.continue(); });
  await page.evaluate(() => { document.querySelector<HTMLElement>('.menu-row')!.click(); location.hash = '#/story/figur'; });
  await page.waitForTimeout(900);
  await expect(page.getByTestId('menu'), 'das Menü wartet noch auf die Seite').toBeVisible();
  await expect(page.getByTestId('story-editor')).toBeVisible();
  await page.waitForTimeout(900);
  expect(await page.evaluate(() => location.hash)).toBe('#/story/figur');
});

test('a figure chosen at random with the key is the one that Enter confirms', async ({ page }) => {
  await open(page);
  await menu(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await page.keyboard.press('ArrowRight');
  const active = () => page.locator('.tile[data-active=true]').getAttribute('data-char');
  for (let i = 0; i < 4; i++) {
    const before = await active();
    await page.keyboard.press('r');
    await expect.poll(active).not.toBe(before);
    expect(await page.evaluate(() => (document.activeElement as HTMLElement).dataset.char)).toBe(await active());
  }
  const chosen = await active();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('select')).toHaveAttribute('data-step', '1');
  await expect(page.locator('.tile', { has: page.locator('.tile-p1') })).toHaveAttribute('data-char', chosen!);
});

test('names fit on their tiles on the usual screens', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { location.hash = '#/kandidaten'; });
  for (const [width, height] of [[1024, 576], [1280, 720], [1366, 768], [1920, 1080]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => { const r = document.createRange(); return [...document.querySelectorAll('.tile .title')].filter((e) => { r.selectNodeContents(e); return r.getBoundingClientRect().width > e.getBoundingClientRect().width; }).map((e) => e.textContent); }), `${width} × ${height}`).toEqual([]);
  }
});

test('coming back to the menu twenty times leaves the picture of the game alive', async ({ page }) => {
  await page.addInitScript(() => {
    const all: WebGL2RenderingContext[] = [], get = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => RenderingContext | null;
    (window as unknown as { __gl: typeof all }).__gl = all;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...a: unknown[]) { const c = get.apply(this, a); if (c instanceof WebGL2RenderingContext && !all.includes(c)) all.push(c); return c; } as never;
  });
  await open(page);
  await menu(page);
  // whichever has loaded first comes first, the bar of the menu or the game: only the class of the canvas tells them apart
  const alive = () => page.evaluate(() => (window as unknown as { __gl: WebGL2RenderingContext[] }).__gl.map((c) => ({ bar: (c.canvas as HTMLCanvasElement).classList.contains('menu-hud-canvas'), lives: !c.isContextLost() })));
  await expect.poll(async () => (await alive()).length).toBeGreaterThan(1);
  for (let i = 0; i < 20; i++) {
    await page.evaluate(() => { location.hash = '#/einstellungen'; });
    await expect(page.getByTestId('menu')).toBeHidden();
    await page.evaluate(() => { location.hash = '#/menue'; });
    await expect(page.locator('.menu-hud-canvas')).toHaveCount(1);
  }
  const all = await alive(), bars = all.filter((c) => c.bar);
  expect(bars.length, 'jeder Besuch legt eine eigene Leinwand an').toBeGreaterThan(18);
  expect(bars.filter((c) => c.lives).length, 'die Leinwände früherer Besuche sind freigegeben').toBeLessThanOrEqual(1);
  expect(all.filter((c) => !c.bar), 'die Leinwand des Spiels').toEqual([{ bar: false, lives: true }]);
});

test('an announcement does not take the place of the satire notice', async ({ page }) => {
  await open(page);
  await serverless(page, { announcement: 'Heute Abend Turnier' });
  await menu(page);
  await expect(page.getByText('Heute Abend Turnier')).toBeVisible();
  await expect(page.getByText('Fiktive politische Satire')).toBeVisible();
});

test('everything the game keeps in the browser can be deleted', async ({ page }) => {
  await open(page);
  await menu(page);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('pk-visitor'))).not.toBeNull();
  await page.evaluate(() => { localStorage.setItem('political-kombat/online-name', 'Anna'); localStorage.setItem('fremd', '1'); location.hash = '#/einstellungen'; });
  await page.getByRole('button', { name: 'Alle Daten löschen' }).click();
  expect(await page.evaluate(() => localStorage.getItem('political-kombat/online-name')), 'erst nach der Rückfrage').toBe('Anna');
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Wirklich löschen' }).click()]);
  // the settings are written again by the test itself, before the page starts; the opening of the menu has not been played with reduced motion
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^(political-kombat\/|pk-)/.test(k)).sort())).toEqual(['political-kombat/settings/1']);
  expect(await page.evaluate(() => localStorage.getItem('fremd'))).toBe('1');
});

test('admin: long messages stay in their place, deleting asks first, times go out in UTC', async ({ page }) => {
  await open(page);
  const sent: { method: string; path: string; body: string | null }[] = [];
  await page.route(/^http:\/\/localhost:8080\/admin\//, async (r) => {
    const q = r.request(), path = new URL(q.url()).pathname, head = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    if (q.method() === 'OPTIONS') { await r.fulfill({ status: 204, headers: head }); return; }
    if (q.method() !== 'GET') sent.push({ method: q.method(), path, body: q.postData() });
    const json = path === '/admin/login' ? { ok: true, token: '1.x' }
      : path === '/admin/feedback' ? { items: [{ id: 'a', category: 'bug', text: 'W'.repeat(1000), lang: 'de', version: '0', at: '2026-12-28T10:00:00Z', status: 'new' }, { id: 'b', category: 'add', text: 'z\n'.repeat(500), lang: 'de', version: '0', at: '2026-12-28T10:00:00Z', status: 'new' }] }
      : path === '/admin/config' ? { config: { announcement: 'x', announcementFrom: '2026-12-28T09:00:00.000Z', announcementUntil: '' } } : { ok: true, stats: { visits: 1, fights: 1, onlineRooms: 0, likes: 7, fighters: {}, days: {} } };
    await r.fulfill({ status: 200, headers: head, json });
  });
  await page.evaluate(() => { location.hash = '#/admin'; });
  await page.getByLabel(/passwort/i).fill('x');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByText('Feedback (2)')).toBeVisible();
  expect(await page.evaluate(() => { const s = [...document.querySelectorAll<HTMLElement>('.scroll')].find((e) => e.textContent!.includes('Feedback (2)'))!; return s.scrollWidth - s.clientWidth; })).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('p.whitespace-pre-wrap')].map((e) => e.offsetHeight <= 240))).toEqual([true, true]);
  // what somebody is just writing into the form is still there after a message has been deleted
  await page.locator('input[maxlength="280"]').first().fill('Halb getippt');
  const del = page.getByRole('button', { name: 'Löschen', exact: true });
  await del.first().click();
  expect(sent.filter((q) => q.method === 'DELETE')).toEqual([]);
  await page.getByRole('button', { name: 'Wirklich löschen' }).click();
  await expect.poll(() => sent.filter((q) => q.method === 'DELETE').map((q) => q.path)).toEqual(['/admin/feedback/a']);
  await page.waitForTimeout(300);
  await expect(page.locator('input[maxlength="280"]').first()).toHaveValue('Halb getippt');
  const from = page.getByLabel('Ankündigung ab');
  expect(await from.inputValue()).toBe(await page.evaluate(() => { const d = new Date('2026-12-28T09:00:00Z'); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }));
  await from.fill('2026-12-31T20:15');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect.poll(() => sent.filter((q) => q.path === '/admin/config').map((q) => (JSON.parse(q.body!) as { announcementFrom: string }).announcementFrom)).toEqual([await page.evaluate(() => new Date('2026-12-31T20:15').toISOString())]);
});
