import { expect, test } from '@playwright/test';
import { entered, entrance, live, open, ready, state } from './helpers';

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

  // the line with the combos lies in nobody's way, however the phone is held
  await expect(page.getByTestId('combo-hints')).toBeVisible();
  const held = page.viewportSize()!;
  for (const [width, height] of [[844, 390], [640, 300], [390, 844], [360, 640]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => {
      const line = document.querySelector('[data-testid=combo-hints]')!.getBoundingClientRect(), out: string[] = [];
      if (line.left < 0 || line.right > innerWidth || line.width < 90) out.push(`von ${line.left} bis ${line.right}`);
      for (const e of document.querySelectorAll<HTMLElement>('.touch [data-id]')) {
        const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        const near = Math.hypot(x - Math.max(line.left, Math.min(x, line.right)), y - Math.max(line.top, Math.min(y, line.bottom)));
        if (near < b.width / 2) out.push(e.dataset.id!);
      }
      return out;
    }), `${width} × ${height}`).toEqual([]);
  }
  await page.setViewportSize(held);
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
    await page.waitForTimeout(700); // the names arrive with a short animation
    await expect(page.getByRole('button', { name: /^Techniken/ }), `${width} × ${height}`).toBeVisible();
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
  await expect(page.getByText('Satire', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Hinweise und Quellen' })).toBeVisible();
  await expect(page.getByText(/Version 0\./)).toBeVisible();
  await expect(page.locator('.menu-hints')).toBeHidden();
});

test('phone held sideways: the editor of the story figure shows that there is more to choose', async ({ page }) => {
  await open(page, { graphics: { quality: 'LOW', reducedMotion: true } }, { path: '#/story', shows: 'story-editor' });
  for (const [width, height] of [[844, 390], [740, 340]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const seen = await page.evaluate(() => {
      const box = document.querySelector('.se-controls')!.getBoundingClientRect(), rows = [...document.querySelectorAll('.se-controls > .se-row')].map((e) => e.getBoundingClientRect());
      return { whole: rows.filter((r) => r.bottom <= box.bottom).length, cut: rows.some((r) => r.top < box.bottom && r.bottom > box.bottom) || rows.at(-1)!.bottom <= box.bottom, start: document.querySelector('.se-start')!.getBoundingClientRect().bottom <= innerHeight };
    });
    expect(seen.whole, `${width} × ${height}: Zeilen unter Vorlage und Name`).toBeGreaterThanOrEqual(2);
    expect(seen.start, `${width} × ${height}: Startknopf im Bild`).toBe(true);
  }
  // the last row can be reached
  await page.locator('.se-controls > .se-row').last().scrollIntoViewIfNeeded();
  await page.getByRole('group', { name: 'Outfit-Farbe' }).getByRole('button', { name: 'Petrol' }).click();
  await expect(page.getByRole('group', { name: 'Outfit-Farbe' }).getByRole('button', { name: 'Petrol' })).toHaveAttribute('aria-pressed', 'true');
});
