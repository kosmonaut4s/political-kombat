import { expect, test } from '@playwright/test';
import { entered, entrance, finish, hurt, live, open, put, ready, state, streetLive, world, worldLive } from './helpers';

test('phone: a fight with touch buttons, several fingers at once', async ({ page }) => {
  const errors = await open(page);
  await page.getByTestId('title').tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').tap();
  await page.getByTestId('confirm').tap();
  await page.getByTestId('confirm').tap();
  await page.getByTestId('confirm-arena').tap();
  await live(page);
  await expect(page.getByTestId('touch-controls')).toBeVisible();
  // a tap anywhere cuts the entrance short, which would take almost 600 frames; the first 20 cannot be skipped by accident
  await entrance(page);
  await expect.poll(() => entered(page)).toBeLessThan(-22);
  await page.touchscreen.tap(420, 150);
  await expect.poll(() => entered(page)).toBeGreaterThan(0);
  expect(await entered(page)).toBeLessThan(500);
  await ready(page, 2.6);
  const cdp = await page.context().newCDPSession(page), at = async (id: string, dx = 0) => { const b = (await page.locator(`.touch [data-id=${id}]`).boundingBox())!; return { x: b.x + b.width / 2 + dx * b.width, y: b.y + b.height / 2 }; };
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', touchPoints: { x: number; y: number; id: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });

  // one thumb walks ...
  const pad = { ...(await at('pad', 0.4)), id: 1 }, x = (await state(page)).f[0].x;
  await touch('touchStart', [pad]);
  await expect.poll(async () => (await state(page)).f[0].x).toBeGreaterThan(x + 0.3);
  // ... while the other one hits
  await ready(page);
  const hp = (await state(page)).f[1].hp;
  await touch('touchStart', [pad, { ...(await at('hp')), id: 2 }]);
  await expect.poll(async () => (await state(page)).f[1].hp).toBeLessThan(hp);
  await touch('touchEnd', []);
  expect(await page.evaluate(() => [scrollX, scrollY, visualViewport?.scale])).toEqual([0, 0, 1]);
  await page.getByTestId('pause').tap();
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('phone: no page is wider than the screen', async ({ page }) => {
  await open(page);
  for (const path of ['/', '/menue', '/kampf', '/auswahl', '/ort', '/story', '/online', '/einstellungen', '/impressum']) {
    await page.evaluate((p) => { location.hash = p; }, path);
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});

test('phone: in the selection no name lies under a button, on small screens too', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').tap();
  await page.getByTestId('confirm').tap();
  await page.locator('[data-char=wagenknecht]').tap(); // the longest name
  for (const [width, height] of [[640, 300], [640, 360], [667, 375], [844, 390], [360, 640], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(1300); // the names arrive with a short animation
    const wrong = await page.evaluate(() => {
      const root = document.querySelector('[data-testid=select]')!, buttons = [...root.querySelectorAll('button')].filter((b) => b.checkVisibility()), out: string[] = [];
      const over = (a: DOMRect, b: DOMRect) => a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2;
      const words = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), range = document.createRange();
      while (words.nextNode()) {
        const n = words.currentNode, own = n.parentElement!, text = n.textContent!.trim(), box = own.closest('.sheet')?.getBoundingClientRect();
        if (!text || !own.checkVisibility()) continue;
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) {
          if (r.width < 2 || (box && (r.top >= box.bottom - 2 || r.bottom <= box.top + 2))) continue; // scrolled away
          if (r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`„${text}“ ragt aus dem Bild`);
          for (const b of buttons) if (!b.contains(n) && over(r, b.getBoundingClientRect())) out.push(`„${text}“ liegt unter „${b.textContent || b.title}“`);
        }
      }
      const sheet = root.querySelector('.select-sheet')!.getBoundingClientRect();
      for (const s of root.querySelectorAll('.swatch')) { const r = s.getBoundingClientRect(); if (r.top < sheet.top || r.bottom > sheet.bottom + 1) out.push('Outfits sind verdeckt'); }
      return [...new Set(out)];
    });
    expect(wrong, `${width} × ${height}`).toEqual([]);
  }
});

test('phone: main menu labels fit inside their slanted plates', async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await open(page);
  await page.getByTestId('title').tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  await page.waitForTimeout(1600); // slide-in and HUD intro finished
  const out = await page.evaluate(() => {
    const bad: string[] = [], range = document.createRange();
    for (const b of document.querySelectorAll('.menu-row')) {
      const name = b.querySelector('.name')!, br = b.getBoundingClientRect();
      range.selectNodeContents(name);
      const r = range.getBoundingClientRect();
      // 10px clear of each plate edge, so the slant cannot cut the text
      if (r.left < br.left + 10 || r.right > br.right - 10) bad.push(`${name.textContent}: ${Math.round(r.left - br.left)}..${Math.round(br.right - r.right)}`);
      // and exactly centred in its plate, not pushed to the right
      const off = (r.left + r.width / 2) - (br.left + br.width / 2);
      if (Math.abs(off) > 2) bad.push(`${name.textContent}: Mitte ${Math.round(off)}px daneben`);
    }
    return bad;
  });
  expect(out).toEqual([]);
});

test('phone: footer stays compact but keeps Feedback, Hinweise and version', async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await open(page);
  await page.getByTestId('title').tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Feedback' })).toBeVisible();
  await expect(page.getByText('Fiktive politische Satire')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Hinweise und Quellen' })).toBeVisible();
  await expect(page.getByText(/Version 0\./)).toBeVisible();
  await expect(page.locator('.menu-hints')).toBeHidden();
});

test('phone: in the open world the left thumb walks, the right one looks around, and there are buttons for the rest', async ({ page }) => {
  const errors = await open(page, {}, { path: '#/berlin/test', shows: 'world' });
  await expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live', { timeout: 60_000 });
  const read = () => page.evaluate(() => { const w = (window as unknown as { __world: { mover: { z: number; y: number; vz: number }; camera: { yaw: number; perspective: string } } }).__world; return { z: w.mover.z, y: w.mover.y, yaw: w.camera.yaw, view: w.camera.perspective }; });
  const before = await read(), cdp = await page.context().newCDPSession(page), { width, height } = page.viewportSize()!, touch = (type: string, ...points: [number, number, number][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  const l: [number, number] = [width * 0.2, height * 0.6], r: [number, number] = [width * 0.7, height * 0.4];
  await touch('touchStart', [1, ...l]); await touch('touchMove', [1, l[0], l[1] - 60]);
  await expect.poll(async () => before.z - (await read()).z, { timeout: 30_000 }).toBeGreaterThan(0.8);
  await touch('touchStart', [1, l[0], l[1] - 60], [2, ...r]); await touch('touchMove', [1, l[0], l[1] - 60], [2, r[0] - 80, r[1]]);
  await expect.poll(async () => (await read()).yaw - before.yaw).toBeGreaterThan(0.3);
  await touch('touchEnd');
  await page.evaluate(() => { Object.assign((window as unknown as { __world: { mover: object } }).__world.mover, { x: 128.2, z: 143.4, vx: 0, vz: 0, heading: Math.PI }); });
  // the other thumb still walks on the spot
  const button = (await page.getByTestId('world-use').boundingBox())!, on: [number, number] = [button.x + button.width * 0.7, button.y + button.height / 2];
  await touch('touchStart', [1, ...l]); await touch('touchStart', [1, ...l], [2, ...on]); await touch('touchEnd', [1, ...l]); await touch('touchEnd');
  await expect(page.getByTestId('world-text')).toBeVisible();
  await page.getByRole('button', { name: 'Schließen' }).tap();
  await expect(page.getByTestId('world-text')).toBeHidden();
  await page.getByRole('button', { name: 'Perspektive' }).tap();
  await expect.poll(async () => (await read()).view).toBe('first');
  await page.getByRole('button', { name: 'Zurück' }).tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('phone: the mini map opens the large one, two fingers make it larger, and there is a button to close it', async ({ page }) => {
  test.slow();
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), map = page.getByTestId('world-map'), mini = page.getByTestId('mini-map');
  await expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live', { timeout: 60_000 });
  await expect(mini).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  // it takes no room from the buttons
  const round = (await mini.boundingBox())!;
  for (const name of ['Zurück', 'Perspektive', 'Springen']) { const b = (await page.getByRole('button', { name }).boundingBox())!; expect(b.x + b.width <= round.x || b.x >= round.x + round.width || b.y >= round.y + round.height, name).toBe(true); }
  await mini.tap();
  await expect(map).toHaveAttribute('data-ready', 'true');
  const cdp = await page.context().newCDPSession(page), { width, height } = page.viewportSize()!, touch = (type: string, ...points: [number, number, number][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  const apart = () => map.locator('.map-place').evaluateAll((e) => Math.abs(e[0].getBoundingClientRect().x - e[1].getBoundingClientRect().x)), y = height * 0.55, m = width / 2;
  await expect.poll(apart).toBeGreaterThan(10);
  const before = await apart();
  await touch('touchStart', [1, m - 60, y], [2, m + 60, y]);
  for (const d of [80, 105, 130]) await touch('touchMove', [1, m - d, y], [2, m + d, y]);
  await touch('touchEnd');
  await expect.poll(apart).toBeGreaterThan(before * 1.6);
  expect(await page.evaluate(() => visualViewport?.scale)).toBe(1);
  await page.getByTestId('map-close').tap();
  await expect(map).toBeHidden();
  await expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live');
  expect(errors).toEqual([]);
});

test('phone: a street fight from the challenge to the walk afterwards, with nothing but taps', async ({ page }) => {
  test.slow();
  const errors = await open(page, {}, { path: '#/berlin/test', shows: 'world' }), use = page.getByTestId('world-use'), result = page.getByTestId('street-result'), pause = page.getByTestId('pause-menu'), controls = page.getByTestId('touch-controls');
  await worldLive(page);
  await put(page, 114.4, 148, -Math.PI / 2);
  await expect(use).toHaveText(/Scholz herausfordern/, { timeout: 60_000 });
  await use.tap();
  // whoever goes back from the first style finds the last one
  await page.getByRole('button', { name: 'Vorheriger Stil' }).tap();
  await expect(page.getByTestId('challenge-style')).toHaveText('Trump');
  await expect(page.getByTestId('challenge-leave')).toBeInViewport({ ratio: 1 });
  await page.getByTestId('challenge-fight').tap();
  await streetLive(page);
  await ready(page);
  const cdp = await page.context().newCDPSession(page), touch = (type: string, ...points: [number, number, number][]) => cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: points.map(([id, x, y]) => ({ id, x, y })) });
  const blow = (await page.locator('.touch [data-id=hp]').boundingBox())!, { hp } = (await state(page)).f[1];
  await touch('touchStart', [1, blow.x + blow.width / 2, blow.y + blow.height / 2]);
  await hurt(page, hp);
  await touch('touchEnd');
  await page.getByTestId('pause').tap();
  await expect(pause).toBeVisible(); await expect(controls).toBeHidden();
  await page.getByRole('button', { name: 'Weiter', exact: true }).tap();
  await expect(pause).toBeHidden(); await expect(controls).toBeVisible();
  await finish(page, 1);
  await expect(result).toContainText('Verloren', { timeout: 60_000 });
  await expect(page.getByTestId('result-next')).toBeInViewport({ ratio: 1 });
  await page.getByTestId('result-again').tap();
  await streetLive(page);
  await page.getByTestId('pause').tap();
  await page.getByTestId('leave-fight').tap();
  await expect(page.getByTestId('street-fight')).toHaveCount(0);
  // the buttons of the world are there again, and so is the thumb that walks
  await expect(use).toHaveText(/Scholz herausfordern/);
  const from = await world(page), { width, height } = page.viewportSize()!, l: [number, number] = [width * 0.2, height * 0.6];
  await touch('touchStart', [1, ...l]); await touch('touchMove', [1, l[0], l[1] - 60]);
  await expect.poll(async () => { const at = await world(page); return Math.hypot(at.x - from.x, at.z - from.z); }, { timeout: 30_000 }).toBeGreaterThan(0.8);
  await touch('touchEnd');
  await page.getByRole('button', { name: 'Zurück' }).tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(errors).toEqual([]);
});
