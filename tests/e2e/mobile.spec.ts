import { expect, type Page, test } from '@playwright/test';
import { entered, entrance, finish, hurt, live, open, put, ready, SLOW, state, streetLive, undrawn, world, worldLive } from './helpers';

/** The touch buttons on whose middle, or halfway to the edge, something else lies. */
const covered = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.touch [data-id]')].flatMap((e) => {
  const b = e.getBoundingClientRect(), at = (dx: number, dy: number) => document.elementFromPoint(b.left + b.width * (0.5 + dx), b.top + b.height * (0.5 + dy));
  const other = [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].map(([x, y]) => at(x, y)).find((o) => !o?.closest('.touch'));
  return other === undefined ? [] : [`${e.dataset.id}: ${other?.closest('button')?.getAttribute('aria-label') ?? other?.className ?? 'outside'}`];
}));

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
    // it moves as soon as the page has noticed the turn, which takes a while on a slow computer
    await expect.poll(() => page.evaluate(() => {
      const line = document.querySelector('[data-testid=combo-hints]')!.getBoundingClientRect(), out: string[] = [];
      if (line.left < 0 || line.right > innerWidth || line.width < 90) out.push(`von ${line.left} bis ${line.right}`);
      for (const e of document.querySelectorAll<HTMLElement>('.touch [data-id]')) {
        const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
        const near = Math.hypot(x - Math.max(line.left, Math.min(x, line.right)), y - Math.max(line.top, Math.min(y, line.bottom)));
        if (near < b.width / 2) out.push(e.dataset.id!);
      }
      return out;
    }), { message: `${width} × ${height}` }).toEqual([]);

    // nothing lies on top of a button: in the browser, whose own bars leave little height, a tap on "Spezial" opened the pause
    expect(await covered(page), `${width} × ${height}`).toEqual([]);

    // every button answers with itself, also at the edge that faces the cross, and the cross with its arrow: on narrow phones they lay on each other
    expect(await page.evaluate(() => {
      const layer = document.querySelector<HTMLElement>('.touch')!, out: string[] = [];
      const press = (e: Element, dx: number) => {
        const b = e.getBoundingClientRect(), at = { pointerId: 9, clientX: b.left + b.width * (0.5 + dx), clientY: b.top + b.height / 2, bubbles: true, cancelable: true };
        layer.dispatchEvent(new PointerEvent('pointerdown', at));
        const on = [...layer.querySelectorAll<HTMLElement>('.tbtn[data-on=true]')].map((x) => x.dataset.id).join(), right = layer.querySelectorAll<HTMLElement>('.tpad i')[3].dataset.on === 'true';
        layer.dispatchEvent(new PointerEvent('pointerup', at));
        return { on, right };
      };
      for (const b of layer.querySelectorAll<HTMLElement>('.tbtn')) for (const dx of [0, -0.4]) { const { on } = press(b, dx); if (on !== b.dataset.id) out.push(`${b.dataset.id} bei ${dx}: ${on || 'nichts'}`); }
      const cross = press(layer.querySelector('.tpad')!, 0.45);
      if (cross.on || !cross.right) out.push(`Steuerkreuz rechts: ${cross.on || 'nichts'}`);
      return out;
    }), `${width} × ${height}`).toEqual([]);
  }
  await page.setViewportSize(held);
  expect(await page.evaluate(() => [scrollX, scrollY, visualViewport?.scale])).toEqual([0, 0, 1]);
  await page.getByTestId('pause').tap();
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  // the menu and its dialogs stay between the edges of a narrow phone, the wide table of the keys too: only its list moves sideways
  const outside = () => page.evaluate(() => [...[...document.querySelectorAll('[data-modal]')].at(-1)!.querySelectorAll('.title, .sheet, button')].filter((e) => { const b = e.getBoundingClientRect(); return !e.closest('.overflow-x-auto') && e.checkVisibility() && (b.left < 0 || b.right > innerWidth); }).map((e) => e.textContent!.slice(0, 30)));
  const narrow = async (what: string) => { for (const [width, height] of [[390, 844], [360, 640]]) { await page.setViewportSize({ width, height }); await page.waitForTimeout(150); expect(await outside(), `${what}, ${width} × ${height}`).toEqual([]); } };
  await narrow('Pause');
  await page.getByRole('button', { name: 'Einstellungen' }).tap();
  await page.getByRole('dialog').getByRole('tab', { name: 'Steuerung' }).tap();
  await narrow('Einstellungen');
  expect(await page.locator('[role=dialog] .overflow-x-auto').evaluate((e) => e.scrollWidth > e.clientWidth && e.getBoundingClientRect().right <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('phone: the buttons can be arranged for either hand, and stay where they were put when the phone is turned', async ({ page }) => {
  const errors = await open(page), cdp = await page.context().newCDPSession(page), touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: { x: number; y: number }) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at ? [{ ...at, id: 1 }] : [] });
  const spots = () => page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>('.touch [data-id]')].map((e) => { const b = e.getBoundingClientRect(); return [e.dataset.id!, { x: b.left + b.width / 2, y: b.top + b.height / 2, size: b.width }]; })));
  const drag = async (id: string, to: { x: number; y: number }) => {
    const from = (await spots())[id];
    await touch('touchStart', from);
    for (let i = 1; i <= 12; i++) await touch('touchMove', { x: from.x + ((to.x - from.x) * i) / 12, y: from.y + ((to.y - from.y) * i) / 12 });
    await touch('touchEnd');
    await expect.poll(async () => { const now = (await spots())[id]; return Math.hypot(now.x - to.x, now.y - to.y); }, id).toBeLessThan(2);
  };
  const editor = async () => {
    await page.getByRole('tab', { name: 'Touch' }).tap();
    await page.getByRole('button', { name: 'Anordnung ändern' }).tap();
    await expect(page.locator('.tpad')).toBeVisible();
  };
  await page.getByTestId('title').tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  await editor();
  for (const [width, height] of [[844, 390], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => (await spots()).pad.y).toBeGreaterThan(height - 200);
    const before = await spots();
    // into the free corner beside the cross: that made all of them shrink to dots
    await drag('dodge', { x: 27, y: height - 27 });
    const after = await spots();
    for (const id of Object.keys(before)) expect(after[id].size, `${id}, ${width} × ${height}`).toBeCloseTo(before[id].size, 0);
  }
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await spots()).dodge.x).toBeLessThan(32);

  // the cross for the right hand, the buttons for the left one
  const old = await spots();
  await drag('pad', { x: 844 - 92, y: 390 - 96 });
  for (const id of ['lp', 'hp', 'lk', 'hk', 'block', 'special', 'ultimate', 'grab']) await drag(id, { x: 844 - old[id].x, y: old[id].y });
  await drag('dodge', { x: 192, y: 390 - 26 });
  await page.reload();
  await editor();
  for (const [width, height] of [[844, 390], [390, 844], [360, 640]]) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => (await spots()).pad.x).toBeGreaterThan(width / 2);
    const now = await spots(), { pad, ...buttons } = now;
    for (const [id, b] of Object.entries(buttons)) {
      expect(b.x - b.size / 2, `${id}, ${width} × ${height}`).toBeGreaterThanOrEqual(0);
      expect(Math.hypot(b.x - pad.x, b.y - pad.y) - (b.size + pad.size) / 2, `${id} beside the cross, ${width} × ${height}`).toBeGreaterThan(0);
    }
    expect(now.hk.x, `${width} × ${height}`).toBeLessThan(width / 4);
  }

  // a notch takes a strip away at both sides: the finger stays on what it moves
  await page.setViewportSize({ width: 844, height: 390 });
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: 47, right: 47, bottom: 21 } });
  await expect.poll(async () => (await spots()).pad.x).toBeLessThan(844 - 92 - 40);
  await drag('lp', { x: 300, y: 200 });
  await drag('pad', { x: 560, y: 250 });
  await page.getByRole('button', { name: 'Fertig' }).tap();
  await expect(page.locator('.tpad')).toBeHidden();
  expect(errors).toEqual([]);
});

for (const hand of ['right', 'left', 'left, enlarged']) test(`phone: the bar of the training opens when asked for and lies on no button, neither before nor after (${hand})`, async ({ page }) => {
  const errors = await open(page, hand === 'right' ? {} : { touch: { scale: hand === 'left' ? 1 : 1.25, spots: { pad: { left: false }, ...Object.fromEntries(['lp', 'hp', 'lk', 'hk', 'block', 'special', 'ultimate', 'grab', 'dodge', 'up'].map((id) => [id, { left: true }])) } } }), cdp = await page.context().newCDPSession(page);
  await page.getByTestId('title').tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  await page.locator('.menu-row').filter({ hasText: 'Training' }).tap();
  await page.getByTestId('confirm').tap();
  await page.getByTestId('confirm').tap();
  await page.getByTestId('confirm-arena').tap();
  await live(page);
  await ready(page, 2.6);
  const unfold = page.getByRole('button', { name: 'Training einstellen' }), fold = page.getByRole('button', { name: 'Leiste einklappen' });
  // with a notch and in a browser with its bars, on smaller and older phones, and upright
  const sizes = [[844, 340, 47, 21], [740, 304, 0, 0], [667, 375, 0, 0], [640, 360, 0, 0], [568, 320, 0, 0], [568, 284, 0, 0], [667, 290, 0, 0], [390, 844, 0, 0], [320, 568, 0, 0]];
  for (const [width, height, side, low] of hand === 'right' ? sizes : sizes.slice(1, 6)) {
    const what = `${width} × ${height}`;
    await page.setViewportSize({ width, height });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { left: side, right: side, bottom: low } });
    await expect(unfold).toBeVisible();
    await page.waitForTimeout(300);
    expect(await covered(page), what).toEqual([]);
    // the button that unfolds it does not even touch the rim of another one
    expect(await unfold.evaluate((e) => {
      const o = e.getBoundingClientRect(), on = [...document.querySelectorAll<HTMLElement>('.touch [data-id], [data-testid=pause]')].filter((x) => { const r = x.getBoundingClientRect(); return o.left < r.right && o.right > r.left && o.top < r.bottom && o.bottom > r.top; });
      return [...on.map((x) => x.dataset.id ?? 'pause'), ...(o.left < 0 || o.right > innerWidth || o.top < 0 ? ['outside'] : [])];
    }), what).toEqual([]);
    if (hand !== 'right') continue;
    const b = (await page.locator('.touch [data-id=special]').boundingBox())!, at = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
    await expect(page.locator('.touch [data-id=special]'), what).toHaveAttribute('data-on', 'true');
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.getByTestId('pause-menu'), what).toBeHidden();
    // open, it leaves every button of the fight free as well, however low the screen is
    await unfold.tap();
    expect(await covered(page), `${what}, geöffnet`).toEqual([]);
    // open: all of it is on the screen and can be hit, beside the pause and, on a phone held sideways, in a single row
    expect(await page.evaluate(() => {
      const bar = document.querySelector('.tuning')!, pause = document.querySelector('[data-testid=pause]')!.getBoundingClientRect(), box = bar.getBoundingClientRect(), out: string[] = [];
      if (box.left < 0 || box.right > innerWidth || (box.left < pause.right && box.right > pause.left && box.top < pause.bottom && box.bottom > pause.top)) out.push(`${box.left} … ${box.right}`);
      if (innerWidth > innerHeight && box.height > 50) out.push(`${box.height} high`);
      for (const e of bar.querySelectorAll('button')) {
        const r = e.getBoundingClientRect();
        if (r.width < 24 || r.height < 24 || e.scrollWidth > e.clientWidth || [0.1, 0.5, 0.9].some((k) => !e.contains(document.elementFromPoint(r.left + r.width * k, r.top + r.height / 2)))) out.push(e.textContent!);
      }
      return out;
    }), what).toEqual([]);
    await fold.tap();
  }
  expect(errors).toEqual([]);
});

for (const [language, foe] of [['en', 'Golf Course Owner'], ['lt', 'Golfo laukų savininkas'], ['ru', 'Хозяин гольф-клуба']]) test(`phone: long names do not push the marks of the rounds under the clock (${language})`, async ({ page }) => {
  await open(page, { general: { language }, game: { fictional: true } });
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.locator('.agenda-row').first().tap();
  for (const id of ['habeck', 'trump']) { await page.locator(`[data-char=${id}]`).tap(); await page.getByTestId('confirm').tap(); }
  await page.getByTestId('confirm-arena').tap();
  await live(page);
  await expect(page.locator('.hud-side[data-boss] .hud-name')).toHaveText(foe);
  for (const [width, height] of [[320, 568], [360, 640], [390, 844], [640, 300], [844, 390]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => {
      const clock = document.querySelector('.hud-time')!.getBoundingClientRect(), out: string[] = [];
      for (const side of document.querySelectorAll('.hud-side')) {
        const [name, marks, row] = ['.hud-name', '.hud-marks', '.hud-row'].map((s) => side.querySelector(s)!.getBoundingClientRect()), who = side.querySelector('.hud-name')!.textContent;
        if (marks.left < clock.right && marks.right > clock.left) out.push(`${who}: die Zeichen der Runden liegen unter der Uhr`);
        if (name.left < row.left - 1 || name.right > row.right + 1) out.push(`${who}: der Name ragt aus der Zeile`);
      }
      return out;
    }), `${width} × ${height}`).toEqual([]);
  }
});

test('phone: a tap beside a window only closes it', async ({ page }) => {
  await open(page);
  await page.getByTestId('title').tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').tap();
  const select = page.getByTestId('select'), dialog = page.getByRole('dialog');
  await expect(select).toBeVisible();
  // the buttons for the next step reach out from under the window at its left and right
  for (const [width, height] of [[844, 390], [1180, 820]]) {
    await page.setViewportSize({ width, height });
    await page.getByRole('button', { name: 'Techniken' }).tap();
    await expect(dialog).toBeVisible();
    const beside = await page.evaluate(() => {
      const sheet = document.querySelector('[role=dialog] > .sheet')!.getBoundingClientRect(), b = document.querySelector('[data-testid=confirm]')!.getBoundingClientRect(), all = [...document.querySelectorAll('.select-foot button')].map((e) => e.getBoundingClientRect());
      const under = [b, ...all].map((r) => ({ x: r.left < sheet.left - 24 ? r.left + 12 : r.right - 12, y: r.top + r.height / 2 })).find((p) => p.x < sheet.left - 6 || p.x > sheet.right + 6);
      return under && { ...under, onWindow: document.elementFromPoint(under.x, under.y) === document.querySelector('[role=dialog]') };
    });
    expect(beside, `${width} × ${height}`).toMatchObject({ onWindow: true });
    await page.touchscreen.tap(beside!.x, beside!.y);
    await expect(dialog).toBeHidden();
    await page.waitForTimeout(400);
    await expect(select).toHaveAttribute('data-step', '0');
  }
});

test('phone: the whole logo is on the screen, however the phone is held', async ({ page }) => {
  await open(page);
  for (const [width, height] of [[844, 390], [667, 375], [740, 360], [667, 331], [390, 844], [360, 640]]) {
    await page.setViewportSize({ width, height });
    await page.waitForTimeout(150);
    const seen = await page.evaluate(() => {
      const [logo, start, words] = [...document.querySelectorAll('[data-testid=title] button > *')].map((e) => e.getBoundingClientRect());
      return { inside: logo.top >= 0 && logo.left >= 0 && logo.right <= innerWidth, large: Math.min(logo.width, logo.height), order: logo.bottom <= start.top && start.bottom <= words.top && words.bottom <= innerHeight };
    });
    expect(seen, `${width} × ${height}`).toMatchObject({ inside: true, order: true });
    expect(seen.large, `${width} × ${height}`).toBeGreaterThan(150);
  }
});

for (const language of ['de', 'lt', 'ru']) test(`phone: no page is wider than the screen (${language})`, async ({ page }) => {
  await open(page, { general: { language } });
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
  // held upright, even the tallest has their whole head below the title, alone and beside an opponent
  const free = () => page.evaluate(() => {
    interface Point { setY(y: number): Point; project(c: unknown): Point; y: number }
    const { cam, slots: [{ show }] } = (window as unknown as { __preview: { cam: unknown; slots: { show: { who: { cfg: { id: string }; view: { height: number; group: { position: { clone(): Point } } } } } | null }[] } }).__preview;
    if (show?.who.cfg.id !== 'merz') return null;
    return Math.round((1 - show.who.view.group.position.clone().setY(show.who.view.height).project(cam).y) / 2 * innerHeight - document.querySelector('.select-banner')!.getBoundingClientRect().bottom);
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('[data-char=merz]').tap();
  await expect.poll(free).toBeGreaterThan(4);
  await page.getByTestId('confirm').tap();
  await expect(page.getByTestId('select')).toHaveAttribute('data-step', '1');
  await page.setViewportSize({ width: 360, height: 640 });
  await page.waitForTimeout(600); // the picture gives way slowly
  await expect.poll(free).toBeGreaterThan(4);
  await page.locator('[data-char=wagenknecht]').tap(); // the longest name
  for (const [width, height] of [[568, 320], [640, 300], [640, 360], [667, 375], [844, 390], [360, 640], [390, 844], [820, 1180]]) {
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
      const list = root.querySelector('.select-sheet')!, sheet = list.getBoundingClientRect();
      // all eight values are there without scrolling, except on the very lowest screens, and on a tablet everything is
      const values = [...root.querySelectorAll('.select-sheet dl > div')].filter((s) => s.checkVisibility());
      if (values.length !== (innerHeight === 300 ? 0 : 8)) out.push(`${values.length} Werte zu sehen`);
      for (const v of values) if ([...v.children].some((c) => c.scrollWidth > c.clientWidth + 1) || v.getBoundingClientRect().right > sheet.right) out.push(`${v.textContent} ragt hinaus: ${[...v.children].map((c) => `${c.scrollWidth} von ${c.clientWidth}`)}`);
      for (const s of root.querySelectorAll('.select-sheet dd')) if (s.checkVisibility() && s.getBoundingClientRect().bottom > sheet.bottom) out.push('Werte sind verdeckt');
      if (innerWidth > 800 && innerHeight > innerWidth && list.scrollHeight > list.clientHeight + 1) out.push('das Blatt ist abgeschnitten');
      for (const s of root.querySelectorAll('.swatch')) { const r = s.getBoundingClientRect(); if (r.top < sheet.top || r.bottom > sheet.bottom + 1 || r.right > sheet.right - 4) out.push('Outfits sind verdeckt'); if (r.width < 24 || r.height < 24) out.push(`Outfit ist nur ${r.width} × ${r.height} groß`); }
      return [...new Set(out)];
    });
    expect(wrong, `${width} × ${height}`).toEqual([]);
    // where the sheet has no room for them they head the list of the moves
    if (height !== 300) continue;
    await page.getByRole('button', { name: /^Techniken/ }).tap();
    await expect(page.getByRole('dialog').locator('dd').first()).toBeInViewport();
    await expect(page.getByRole('dialog').locator('dd')).toHaveCount(8);
    await page.getByRole('button', { name: 'Schließen' }).tap();
  }
});

for (const language of ['de', 'lt', 'ru']) test(`phone: main menu labels fit inside their slanted plates (${language})`, async ({ page }) => {
  await page.setViewportSize({ width: 915, height: 412 });
  await open(page, { general: { language } });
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

test('phone: in the open world the left thumb walks, the right one looks around, and there are buttons for the rest', async ({ page }) => {
  const errors = await open(page, {}, { path: '#/berlin/test', shows: 'world' });
  await worldLive(page);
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
  // the stick lies there to be seen, comes to the thumb, and a tap on the runner makes it faster
  const at = async () => { const b = (await page.getByTestId('world-stick').boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2]; }, rest = await at(), run = page.getByRole('button', { name: 'Rennen' });
  expect(rest[0]).toBeLessThan(width / 3); expect(rest[1]).toBeGreaterThan(height * 0.6);
  // however many signs hang on the left, none of them lies under it
  expect(await page.evaluate(() => {
    const column = document.querySelector('[data-testid=world-figure]')!.closest('header')!.parentElement!, stick = document.querySelector('[data-testid=world-stick]')!.getBoundingClientRect();
    const signs = [290, 290, 170, 90].map((w) => { const e = document.createElement('p'); e.style.cssText = `width: ${w}px; height: 44px`; column.append(e); return e; }), low = Math.max(...signs.map((e) => e.getBoundingClientRect()).filter((b) => b.left < stick.right && b.right > stick.left).map((b) => b.bottom));
    signs.forEach((e) => e.remove()); return low - stick.top;
  })).toBeLessThan(0);
  await touch('touchStart', [1, ...l]); await touch('touchMove', [1, l[0], l[1] + 40]);
  await expect.poll(async () => { const [x, y] = await at(); return Math.hypot(x - l[0], y - l[1]); }).toBeLessThan(2);
  const b = (await run.boundingBox())!, tap: [number, number] = [b.x + b.width / 2, b.y + b.height / 2], thumb: [number, number, number] = [1, l[0], l[1] + 40];
  await touch('touchStart', thumb, [2, ...tap]); /* the finger that is named goes up, the thumb stays */ await touch('touchEnd', [2, ...tap]); await expect(run).toHaveAttribute('aria-pressed', 'true');
  await touch('touchEnd'); await expect(run).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(async () => Math.hypot((await at())[0] - rest[0], (await at())[1] - rest[1])).toBeLessThan(2);
  await page.getByRole('button', { name: 'Perspektive' }).tap();
  await expect.poll(async () => (await read()).view).toBe('first');
  await page.getByRole('button', { name: 'Zurück' }).tap(); await page.getByTestId('world-leave').tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('phone: the mini map opens the large one, two fingers make it larger, and there is a button to close it', async ({ page }) => {
  test.slow();
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), map = page.getByTestId('world-map'), mini = page.getByTestId('mini-map');
  await worldLive(page);
  await expect(mini).toHaveAttribute('data-ready', 'true', { timeout: 60_000 });
  // it takes no room from the buttons
  const round = (await mini.boundingBox())!;
  for (const name of ['Zurück', 'Perspektive', 'Springen', 'Rennen']) { const b = (await page.getByRole('button', { name }).boundingBox())!; expect(b.x + b.width <= round.x || b.x >= round.x + round.width || b.y >= round.y + round.height, name).toBe(true); }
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
  // over the city itself the same fingers do the same, and the stick still walks
  await page.getByTestId('map-live').tap(); await expect(map).toHaveAttribute('data-live', 'true'); const stick = (await page.getByTestId('world-stick').boundingBox())!, sx = stick.x + stick.width / 2, sy = stick.y + stick.height / 2, over = await apart();
  await touch('touchStart', [1, m - 100, y], [2, m + 100, y]); for (const d of [80, 65, 50]) await touch('touchMove', [1, m - d, y], [2, m + d, y]); await touch('touchEnd'); await expect.poll(apart).toBeLessThan(over * 0.7);
  const at = () => page.evaluate(() => { const { mover: p } = (window as unknown as { __world: { mover: { x: number; z: number } } }).__world; return [p.x, p.z]; }), from = await at();
  await touch('touchStart', [1, sx, sy]); await touch('touchMove', [1, sx + 5, sy - 45]); await expect.poll(async () => { const p = await at(); return Math.hypot(p[0] - from[0], p[1] - from[1]); }, { timeout: 30_000 }).toBeGreaterThan(1); await touch('touchEnd');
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
  await page.getByRole('button', { name: 'Zurück' }).tap(); await page.getByTestId('world-leave').tap();
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(errors).toEqual([]);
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

test('phone: the lift to a party on a roof goes up and down with the same button as everything else', async ({ page }) => {
  test.slow(); await page.addInitScript(() => localStorage.setItem('political-kombat/guide/1', '{"seen":["dach-planwirtschaft"]}'));
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), use = page.getByTestId('world-use'), high = () => page.evaluate(() => (window as unknown as { __world: { mover: { y: number } } }).__world.mover.y);
  await worldLive(page);
  await page.evaluate(() => (window as unknown as { __world: { jumpTo(x: number, z: number, h: number): Promise<boolean> } }).__world.jumpTo(2482.77, -211.2, -2.18));
  await expect(use).toHaveAccessibleName(/Mit dem Aufzug zur Party/, { timeout: 60_000 }); await use.tap();
  await expect(use).toHaveAccessibleName('Mit dem Aufzug nach unten', { timeout: 60_000 }); expect(await high()).toBeCloseTo(27.99, 1); await use.tap();
  await expect(use).toHaveAccessibleName(/Mit dem Aufzug zur Party/, { timeout: 60_000 }); expect(await high()).toBeLessThan(5);
  expect(errors).toEqual([]);
});

test('touch: a duel of phrases is held with three large buttons', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  interface Phrase { lane: number; at: number; fact: boolean; mark: string | null }
  interface W { __world: { ground: { height(x: number, z: number): number | null }; mover: object; camera: { yaw: number }; extras: { touches?: EventTarget; duel: { phase: string; t: number; now: { all: Phrase[] }; update(dt: number): void } | null }[] } }
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), act = page.getByTestId('world-use'); await worldLive(page);
  await page.evaluate(() => { const w = (window as unknown as W).__world, [x, z, h] = [-272.5, 45.7, 1.54]; Object.assign(w.mover, { x, z, y: w.ground.height(x, z) ?? 1, vx: 0, vy: 0, vz: 0, heading: h }); w.camera.yaw = h; });
  await expect(act).toContainText(/Auftrag annehmen: Phrasen-Duell/i, { timeout: 60_000 * SLOW }); await act.tap(); await expect(page.getByTestId('speech')).toBeVisible({ timeout: 30_000 * SLOW }); await undrawn(page);
  for (const lane of [0, 1, 2]) { const box = (await page.getByTestId(`speech-${lane}`).boundingBox())!; expect(Math.min(box.width, box.height)).toBeGreaterThan(44); expect(box.y + box.height).toBeLessThanOrEqual(page.viewportSize()!.height); }
  // the first piece of the first answer is there, and stays there until a finger has come
  const lane = await page.evaluate(() => { const d = (window as unknown as W).__world.extras.find((e) => e.touches)!.duel!; while (d.phase !== 'speak') d.update(0.1); const [p] = d.now.all; d.t = p.at; d.update = () => undefined; return p.lane; });
  await page.getByTestId(`speech-${lane}`).tap(); await expect.poll(() => page.evaluate(() => (window as unknown as W).__world.extras.find((e) => e.touches)!.duel!.now.all[0].mark), { timeout: 20_000 * SLOW }).toMatch(/perfect|good/);
  await page.getByTestId('speech-leave').tap(); await expect(page.getByTestId('speech')).toHaveCount(0); expect(errors).toEqual([]);
});

test('touch: at the desk a finger gives what somebody needs, on the button and on the thing itself', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  interface Hours { phase: string; open: boolean; done: number; at: number; line: number[]; who: { long: number; wish: { needs: string | null } } | null; update(dt: number): void }
  interface W { __world: { ground: { height(x: number, z: number): number | null }; mover: object; camera: { yaw: number }; extras: { gave?: unknown; ready: boolean; hours: Hours | null; pick(x: number, y: number): string | null }[] } }
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), act = page.getByTestId('world-use'); await worldLive(page);
  await page.evaluate(() => { const w = (window as unknown as W).__world, [x, z, h] = [926.2, 601.6, -2.4]; Object.assign(w.mover, { x, z, y: w.ground.height(x, z) ?? 1, vx: 0, vy: 0, vz: 0, heading: h }); w.camera.yaw = h; });
  await expect(act).toContainText(/Auftrag annehmen: Bürgersprechstunde/i, { timeout: 60_000 * SLOW }); await act.tap(); await expect(page.getByTestId('hours')).toBeVisible({ timeout: 30_000 * SLOW }); await undrawn(page);
  /** Time goes on until somebody has said all and needs something, and stands still then. */
  const next = () => page.evaluate(() => { const h = (window as unknown as W).__world.extras.find((e) => e.gave)!.hours!; Reflect.deleteProperty(h, 'update'); for (let i = 0; i < 4000 && !(h.open && h.who?.wish.needs && h.at > h.who.long); i++) h.update(0.05); h.update = () => undefined; return { needs: h.who!.wish.needs!, done: h.done }; }), done = () => page.evaluate(() => (window as unknown as W).__world.extras.find((e) => e.gave)!.hours!.done);
  const one = await next();
  const size = page.viewportSize()!; for (const id of ['can', 'wrench', 'cake', 'duck', 'horn', 'stamp', 'send']) { const box = (await page.getByTestId(`hours-${id}`).boundingBox())!; expect(Math.min(box.width, box.height)).toBeGreaterThan(44); expect(box.y + box.height).toBeLessThanOrEqual(size.height); }
  await page.getByTestId(`hours-${one.needs}`).tap(); await expect.poll(done, { timeout: 20_000 * SLOW }).toBe(one.done + 1);
  // and the thing itself, where it lies in the picture
  const two = await next(); let spot: { x: number; y: number } | null = null;
  await expect.poll(async () => (spot = await page.evaluate((needs) => { const show = (window as unknown as W).__world.extras.find((e) => e.gave)!; for (let y = 0.3; y < 0.8; y += 0.01) for (let x = 0.02; x < 1; x += 0.02) if (show.pick(x, y) === needs && document.elementFromPoint(x * innerWidth, y * innerHeight)?.getAttribute('data-testid') === 'hours') return { x: x * innerWidth, y: y * innerHeight }; return null; }, two.needs)), { timeout: 20_000 * SLOW }).not.toBeNull();
  await page.touchscreen.tap(spot!.x, spot!.y); await expect.poll(done, { timeout: 20_000 * SLOW }).toBe(two.done + 1);
  await page.getByTestId('hours-leave').tap(); await expect(page.getByTestId('hours')).toHaveCount(0); expect(errors).toEqual([]);
});
