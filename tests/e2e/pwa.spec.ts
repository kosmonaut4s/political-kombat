import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { live, open, PLAYER } from './helpers';

// these tests bring a server of their own, whose address knows no player yet
test.beforeEach(({ page }) => page.addInitScript(({ key, value }) => { if (!localStorage.getItem(key)) localStorage.setItem(key, value); }, PLAYER));

test('manifest and icons are delivered', async ({ page, request }) => {
  await page.goto('./');
  const href = await page.locator('link[rel=manifest]').getAttribute('href'), m = await (await request.get(href!)).json() as { icons: { src: string }[]; display: string };
  expect(m.display).toBe('fullscreen');
  for (const i of m.icons) expect((await request.get(i.src)).headers()['content-type']).toContain('image/png');
});

test('the menu works without a connection after the first visit', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(async () => { const names = await caches.keys(); let n = 0; for (const k of names) n += (await (await caches.open(k)).keys()).length; return n; }), { timeout: 30_000 }).toBeGreaterThan(30);
  await page.reload();
  await controlled(page);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('title')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu')).toBeVisible();
});

test('a language is fetched only by whoever chooses it, and then works without a connection', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await controlled(page);
  const books = () => page.evaluate(async () => { const all: string[] = []; for (const k of await caches.keys()) for (const r of await (await caches.open(k)).keys()) if (/i18n\.|latin-ext|cyrillic/.test(r.url)) all.push(r.url); return all; });
  expect(await books()).toEqual([]);
  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  await page.getByRole('button', { name: 'Русский', exact: true }).click();
  await expect(page.locator('h1')).toHaveText('Настройки');
  await expect.poll(async () => (await books()).filter((u) => /i18n\.ru|cyrillic/.test(u)).length).toBe(4);
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('h1')).toHaveText('Настройки');
});

test('fighters and an arena that were loaded once also work without a connection', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await controlled(page);
  const fight = async () => {
    await page.keyboard.press('Enter');
    await page.getByTestId('menu').getByText('Training', { exact: true }).click();
    await page.getByTestId('confirm').click();
    await page.getByTestId('confirm').click();
    await page.getByTestId('confirm-arena').click();
    await live(page);
  };
  await fight();
  await page.waitForTimeout(500);
  await context.setOffline(true);
  await page.goto('./?debug');
  await expect(page.getByTestId('title')).toBeVisible();
  await fight();
});

/**
 * A server of its own, because what it delivers has to change while the page is open. Build 1 is `dist` as it is, build 2 the same with another
 * page and a service worker that knows it. While `stale`, the page of build 1 is still handed out beside the worker of build 2, as GitHub's servers do
 * for some minutes. Build 0 stands for a version up to 0.5.0: a worker that keeps everything and a page that knows nothing of an update.
 */
async function deploy() {
  const dist = path.resolve('dist'), types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  const page1 = readFileSync(path.join(dist, 'index.html'), 'utf8'), page2 = `${page1}\n<!-- build 2 -->`, entry = (t: string) => `revision:"${createHash('md5').update(t).digest('hex')}",integrity:"sha256-${createHash('sha256').update(t).digest('base64')}"`;
  const sw1 = readFileSync(path.join(dist, 'sw.js'), 'utf8'), sw2 = sw1.replace(entry(page1), entry(page2));
  const page0 = `<title>alt</title><h1>alt</h1><script>navigator.serviceWorker.register('./sw.js')</script>`;
  const sw0 = `self.addEventListener('install', (e) => e.waitUntil(caches.open('pk-game-assets').then((c) => c.addAll(['./']))));
    self.addEventListener('activate', (e) => e.waitUntil(clients.claim())); self.addEventListener('fetch', (e) => e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request))));`;
  const state = { build: 1, stale: false };
  const server = createServer((q, r) => {
    const name = decodeURIComponent(new URL(q.url!, 'http://x').pathname).replace(/^\/$/, '/index.html'), file = path.join(dist, name);
    const text = name === '/index.html' ? [page0, page1, state.stale ? page1 : page2][state.build] : name === '/sw.js' ? [sw0, sw1, sw2][state.build] : undefined;
    if (text === undefined && (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile())) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    if (text === undefined) createReadStream(file).pipe(r); else r.end(text);
  });
  await new Promise<void>((ok) => server.listen(0, 'localhost', ok));
  return { state, changed: sw1 !== sw2, url: `http://localhost:${(server.address() as AddressInfo).port}/`, close() { server.closeAllConnections(); server.close(); } };
}
/** The copy for later waits until the living menu is loaded, for up to 24 seconds, and is fetched only then. */
const PATIENT = { timeout: 60_000 };
const controlled = (page: Page) => expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller).catch(() => false), PATIENT).toBe(true);
/** Marks the page that is open; the mark is gone once it has been loaded anew. */
const mark = (page: Page) => page.evaluate(() => { (window as unknown as { old: boolean }).old = true; });
const marked = (page: Page) => page.evaluate(() => 'old' in window).catch(() => true);
const look = (page: Page) => page.evaluate(async () => { await (await navigator.serviceWorker.ready).update().catch(() => undefined); });

test('a new version loads by itself in the menu, but not while something is chosen or played', async ({ page }) => {
  const site = await deploy();
  try {
    expect(site.changed).toBe(true);
    await page.goto(`${site.url}#/menue`);
    await expect(page.getByTestId('menu')).toBeVisible();
    await controlled(page);
    const notice = page.getByText('Eine neue Version wird geladen.');
    await page.waitForTimeout(800);
    await expect(notice).toHaveCount(0);

    await mark(page);
    await page.getByTestId('menu').getByText('Training', { exact: true }).click();
    await expect(page.getByTestId('confirm')).toBeVisible();
    // an old copy of the page beside the new worker is refused, the version on the device stays whole
    site.state.build = 2; site.state.stale = true;
    await look(page);
    await page.waitForTimeout(1500);
    expect(await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; return !!r.waiting || !!r.installing; })).toBe(false);
    site.state.stale = false;
    await look(page);
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting)).toBe(true);
    await page.waitForTimeout(1500);
    await expect(notice).toHaveCount(0);
    expect(await marked(page)).toBe(true);

    // where the notice was is remembered beyond the moment it is there
    await page.evaluate(() => { new MutationObserver(() => { const b = document.querySelector('.sheet[role=status]')?.getBoundingClientRect(); if (b) sessionStorage.setItem('box', JSON.stringify([b.left / innerWidth, b.top / innerHeight, b.right / innerWidth, b.bottom / innerHeight])); }).observe(document.body, { childList: true, subtree: true }); });
    await page.goBack();
    await expect.poll(() => marked(page), PATIENT).toBe(false);
    await expect(page.getByTestId('menu')).toBeVisible();
    const [left, top, right, bottom] = JSON.parse(await page.evaluate(() => sessionStorage.getItem('box') ?? '[]')) as number[];
    expect(left).toBeGreaterThan(0.5); expect(top).toBeGreaterThan(0.5); expect(right).toBeLessThanOrEqual(1); expect(bottom).toBeLessThanOrEqual(1);
    expect(await page.evaluate(async () => (await (await caches.match('index.html', { ignoreSearch: true }))?.text())?.includes('build 2'))).toBe(true);
    await mark(page);
    await page.waitForTimeout(1500);
    await expect(notice).toHaveCount(0);
    expect(await marked(page)).toBe(true);
  } finally { site.close(); }
});

test('a page that is too busy to answer the worker is never loaded anew by it', async ({ page }) => {
  const site = await deploy();
  try {
    await page.addInitScript(() => navigator.serviceWorker.addEventListener('message', (e) => e.stopImmediatePropagation()));
    // on the first visit there is nothing to replace
    await page.goto(`${site.url}#/kampf`);
    await mark(page);
    await controlled(page);
    await page.waitForTimeout(2500);
    expect(await marked(page)).toBe(true);
    // and later on the page decides for itself when to change over
    site.state.build = 2;
    await look(page);
    await expect.poll(() => page.evaluate(async () => !!(await navigator.serviceWorker.ready).waiting)).toBe(true);
    await page.waitForTimeout(2500);
    expect(await marked(page)).toBe(true);
  } finally { site.close(); }
});

test('an installation up to version 0.5.0 is replaced without a click', async ({ page }) => {
  const site = await deploy();
  try {
    site.state.build = 0;
    await page.goto(site.url);
    await controlled(page);
    site.state.build = 1;
    // the old worker still answers with the old page, which asks for a new worker like the real one did
    await page.goto(site.url);
    await expect(page.getByTestId('title')).toBeVisible({ timeout: 20_000 });
    expect(await page.evaluate(() => caches.keys())).not.toContain('pk-game-assets');
    await mark(page);
    await page.waitForTimeout(1500);
    expect(await marked(page)).toBe(true);
  } finally { site.close(); }
});
