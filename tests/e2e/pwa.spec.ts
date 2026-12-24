import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { live, open } from './helpers';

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
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('title')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('menu')).toBeVisible();
});

test('fighters and an arena that were loaded once also work without a connection', async ({ page, context }) => {
  await open(page);
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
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

test('a new version is offered in the menu, not at the first visit, and loads at a click', async ({ page }) => {
  // a server of its own, because its service worker has to change while the page is open
  const dist = path.resolve('dist'), types: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
  let build = 1;
  const server = createServer((q, r) => {
    const name = decodeURIComponent(new URL(q.url!, 'http://x').pathname), file = path.join(dist, name === '/' ? 'index.html' : name);
    if (!file.startsWith(dist) || !existsSync(file) || !statSync(file).isFile()) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-store' });
    if (name === '/sw.js') r.end(`${readFileSync(file, 'utf8')}\n// build ${build}`); else createReadStream(file).pipe(r);
  });
  await new Promise<void>((ok) => server.listen(0, 'localhost', ok));
  try {
    await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/#/menue`);
    await expect(page.getByTestId('menu')).toBeVisible();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    const notice = page.getByText('Eine neue Version ist da.');
    await page.waitForTimeout(800);
    await expect(notice).toHaveCount(0);

    build = 2;
    await page.evaluate(async () => { (window as unknown as { old: boolean }).old = true; await (await navigator.serviceWorker.ready).update(); });
    await expect(notice).toBeVisible();
    const box = (await page.locator('[role=status]', { has: notice }).boundingBox())!, view = page.viewportSize()!;
    expect(box.x).toBeGreaterThan(view.width / 2); expect(box.y).toBeGreaterThan(view.height / 2);
    expect(box.x + box.width).toBeLessThanOrEqual(view.width); expect(box.y + box.height).toBeLessThanOrEqual(view.height);

    await page.getByRole('button', { name: 'Neu laden' }).click();
    await expect.poll(() => page.evaluate(() => 'old' in window).catch(() => true)).toBe(false);
    await expect(page.getByTestId('menu')).toBeVisible();
    await page.waitForTimeout(800);
    await expect(notice).toHaveCount(0);
  } finally { server.closeAllConnections(); server.close(); }
});
