import { expect, type Locator, type Page, test } from '@playwright/test';
import { open, serverless, wideFont } from './helpers';

const menu = async (page: Page) => { await page.keyboard.press('Enter'); await expect(page.getByTestId('menu')).toBeVisible(); };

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
  // from its last line, where down has nothing left to do, it leads on to the button
  await page.keyboard.press('End'); await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Senden' })).toBeFocused();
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
  await expect(page.getByTestId('select')).toBeVisible(); // a key pressed before belongs to the page that is still there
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

test('without a mouse: outfits and moves have a key of their own, and Escape and Tab belong to the window that is open', async ({ page }) => {
  await open(page);
  await menu(page);
  await page.evaluate(() => { location.hash = '#/kandidaten'; });
  const chosen = page.locator('.tile[data-active=true]'), outfit = page.locator('.swatch[aria-pressed=true]'), dialog = page.getByRole('dialog');
  await expect(page.getByTestId('select')).toBeVisible();
  await page.locator('[data-char=merz]').click();
  // Safari does not mark what a script gives the focus to after a click with the mouse, so the page has to do it
  await page.keyboard.press('ArrowRight');
  await expect(chosen).toHaveAttribute('data-char', 'habeck');
  expect(await page.evaluate(() => document.activeElement!.matches('[data-pad] :focus'))).toBe(true);
  // from here every arrow leads to another figure
  const worn = await outfit.getAttribute('aria-label');
  await page.keyboard.press('o');
  await expect(outfit).not.toHaveAttribute('aria-label', worn!);
  await expect(chosen).toHaveAttribute('data-char', 'habeck');
  await page.keyboard.press('t');
  await expect(dialog).toContainText('Heizhammer');
  for (const key of ['Tab', 'Tab', 'Shift+Tab', 'Tab']) {
    await page.keyboard.press(key);
    expect(await page.evaluate(() => !!document.activeElement!.closest('[role=dialog]')), key).toBe(true);
  }
  await expect(dialog).toContainText('Heizhammer');
  // however long Escape is held it closes one level, and at the title it does not count as the key that starts
  const held = async () => { for (let i = 0; i < 8; i++) { await page.keyboard.down('Escape'); await page.waitForTimeout(60); } await page.keyboard.up('Escape'); };
  await held();
  await expect(dialog).toBeHidden(); await expect(page.getByTestId('select')).toBeVisible();
  await held();
  await expect(page.getByTestId('menu')).toBeVisible();
  await held();
  await expect(page.getByTestId('title')).toBeVisible();
  await menu(page);
  // the same with a window over the settings
  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  const touch = page.getByRole('tab', { name: 'Touch' }), done = page.getByRole('button', { name: 'Fertig' });
  await touch.click();
  await page.getByRole('button', { name: 'Anordnung ändern' }).click();
  await expect(done).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(done).toBeHidden(); await expect(touch).toBeVisible();
  // it takes the focus and gives it back: whoever has no mouse goes on where they were
  await page.getByRole('button', { name: 'Anordnung ändern' }).press('Enter');
  await expect(done).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: 'Anordnung ändern' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('menu')).toBeVisible();
});

test('the answers to a message can be read with the arrow keys, and the names in the plan stay in their boxes', async ({ page }) => {
  await page.route(/localhost:8080\/feedback\//, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, json: { id: r.request().url(), category: 'bug', text: 'Der Knopf klemmt. '.repeat(12), status: 'done', at: '2026-12-28T10:00:00Z', reply: 'Danke, das ist behoben. '.repeat(6) } }));
  await page.addInitScript(() => localStorage.setItem('pk-feedback-receipts', JSON.stringify(Array.from({ length: 8 }, (_, i) => `r${i}`))));
  await open(page, { game: { fictional: true } });
  await menu(page);
  await page.evaluate(() => { location.hash = '#/feedback'; });
  await expect(page.getByText('Danke, das ist behoben.').first()).toBeAttached();
  const left = () => page.evaluate(() => { const l = document.querySelector('.scroll')!; return l.scrollHeight - l.clientHeight - l.scrollTop; });
  expect(await left()).toBeGreaterThan(300);
  for (let i = 0; i < 60 && await left() > 1; i++) { await page.keyboard.press('ArrowDown'); await page.waitForTimeout(60); }
  expect(await left(), 'die Pfeiltasten kommen bis zur letzten Nachricht').toBeLessThanOrEqual(1);
  await wideFont(page);
  for (const [mode, sizes] of [['Parteitag', [[768, 1024], [1024, 576], [1366, 650], [960, 600], [800, 600], [320, 568]]], ['Dauersitzung', [[768, 1024], [320, 568]]], ['Wahlkampf', [[768, 1024], [320, 568]]]] as const) {
    await page.evaluate(() => { location.hash = '#/kampf'; });
    await page.getByText(mode, { exact: true }).click();
    const trump = page.locator('[data-char=trump]'); // „Golfplatzbesitzer“, the longest of all
    if (await trump.getAttribute('data-active') !== 'true') await trump.click();
    await page.getByTestId('confirm').click();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await expect(page.getByTestId('plan')).toBeVisible();
      await page.waitForTimeout(500); // the rows slide in
      expect(await page.evaluate(() => [...document.querySelectorAll('[data-testid=plan] .title')].flatMap((e) => {
        const r = document.createRange(); r.selectNodeContents(e);
        const ink = r.getBoundingClientRect(), box = (e.closest('.slab') ?? e.parentElement!).getBoundingClientRect(), size = parseFloat(getComputedStyle(e).fontSize);
        return ink.width && (ink.right > box.right - (e.closest('.slab') ? 14 : -1) || ink.left < box.left - 1 || size < 10) ? [`${e.textContent}: bis ${Math.round(ink.right)} von ${Math.round(box.right)}, ${size} px`] : [];
      })), `${mode} ${width} × ${height}`).toEqual([]);
      // on a small screen the poster stands above the list, not on it
      expect(await page.evaluate(() => { const poster = document.querySelector('[data-testid=plan] aside')!.getBoundingClientRect(), list = document.querySelector('[data-testid=plan] > .scroll')!.getBoundingClientRect(); return poster.top < list.top - 5 ? poster.bottom - list.top : 0; }), `${mode} ${width} × ${height}: Plakat auf der Liste`).toBeLessThanOrEqual(0);
    }
    // where there is no room for the poster, the plan takes it all, and the own pairing is in sight as soon as it opens
    if (mode === 'Parteitag') for (const [width, height] of [[960, 600], [800, 600], [667, 375]]) {
      await page.setViewportSize({ width, height });
      await page.evaluate(() => { location.hash = '#/kampf'; }); await expect(page.getByTestId('plan')).toHaveCount(0);
      await page.evaluate(() => { location.hash = '#/plan'; }); await expect(page.getByTestId('plan')).toBeVisible();
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => {
        const own = [...document.querySelectorAll<HTMLElement>('[data-testid=plan] .slab')].find((e) => e.style.boxShadow)!, a = own.getBoundingClientRect(), list = own.closest('.scroll')!.getBoundingClientRect();
        return { seen: a.top >= list.top - 1 && a.bottom <= Math.min(list.bottom, innerHeight) + 1, room: list.height > innerHeight * 0.5 };
      }), `${width} × ${height}`).toEqual({ seen: true, room: true });
    }
  }
});

/** What is cut off, covered or out of its place in the selection with these figures. */
const faults = (page: Page, figures = ['merkel', 'merz', 'wagenknecht', 'zelensky', 'trump']) => page.evaluate(async (figures) => {
  const box = (s: string) => document.querySelector(s)!.getBoundingClientRect(), out = new Set<string>(), tops = new Set<number>();
  /** what the letters themselves take up, whatever the box around them says */
  const ink = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); };
  for (const id of figures) {
    document.querySelector(`.tile[data-char=${id}]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const sheet = document.querySelector('.select-sheet')!, r = box('.select-sheet'), tile = box('.tile'), own = document.querySelector('.select-name')!, name = ink(own), moves = document.querySelector('.select-specials')!, button = box('.select-sheet button.label');
    if (document.querySelector<HTMLElement>('.tile[data-active=true]')!.dataset.char !== id) out.add(`${id} lässt sich nicht wählen`);
    if (sheet.scrollHeight > sheet.clientHeight + 1) out.add(`${id}: ${sheet.scrollHeight - sheet.clientHeight} Pixel abgeschnitten`);
    if (own.scrollWidth > own.clientWidth + 1) out.add(`${id}: der Name ist gekürzt`);
    if (getComputedStyle(own).overflow === 'hidden' && parseFloat(getComputedStyle(own).paddingTop) < parseFloat(getComputedStyle(own).fontSize) * 0.2) out.add('die Punkte über Ö und Ä sind abgeschnitten');
    for (const s of document.querySelectorAll('.swatch')) { const b = s.getBoundingClientRect(); if (b.top < r.top || b.bottom > r.bottom || b.right > r.right) out.add(`${id}: Outfits sind verdeckt`); }
    if (name.right > r.right || (name.right > button.left && name.bottom > button.top + 4 && name.top < button.bottom - 4)) out.add(`${id}: der Name läuft unter den Knopf`);
    if (moves.checkVisibility() && ink(moves).right > r.right - 4) out.add(`${id}: die Techniken laufen aus dem Blatt`);
    if (r.bottom > box('.select-foot').top + 1) out.add('das Blatt liegt auf den Knöpfen');
    if (tile.top < box('.select-banner').bottom) out.add('die Kacheln liegen unter dem Titel');
    tops.add(Math.round(tile.top));
  }
  if (tops.size > 1) out.add(`die Kacheln springen: ${[...tops].join(', ')}`);
  for (const e of document.querySelectorAll('.tile .title')) if (ink(e).width > e.getBoundingClientRect().width) out.add(`Kachel ${e.textContent}: Name zu breit`);
  return [...out];
}, figures);

/** Low windows that are higher than wide: the sheet may be scrolled there, but the title, the names, the tiles and the first values each keep their place. */
const piled = (page: Page) => page.evaluate(() => {
  const box = (e: Element | string) => (typeof e === 'string' ? document.querySelector(e)! : e).getBoundingClientRect(), title = box('.select-banner').bottom, sheet = box('.select-sheet'), out: string[] = [];
  for (const e of document.querySelectorAll('.tile, .card > .title')) if (box(e).top < title - 1) out.push(`${e.textContent} liegt auf dem Titel`);
  if (sheet.top < Math.max(...[...document.querySelectorAll('.tile')].map((e) => box(e).bottom)) - 1) out.push('das Blatt liegt auf den Kacheln');
  if (sheet.bottom > box('.select-foot').top + 1) out.push('das Blatt liegt auf den Knöpfen');
  if (box('.select-sheet dd').bottom > sheet.bottom) out.push('kein Wert ist zu sehen');
  return out;
});

test('nothing of a candidate is cut off in the windows people really have, and the tiles keep their place', async ({ page }) => {
  await open(page);
  await menu(page);
  // what is left of common screens below the bars of the browser, a tablet held sideways and the whole screen; windows between two arrangements of the sheet, low ones and narrow ones
  const windows = [[1024, 576], [1180, 700], [1280, 650], [1366, 650], [1366, 768], [1536, 730], [1920, 950], [1920, 1080], [1139, 620], [1575, 720], [1024, 487], [829, 620]];
  const check = async (where: string) => {
    for (const [width, height] of windows) { await page.setViewportSize({ width, height }); expect(await faults(page), `${where}, ${width} × ${height}`).toEqual([]); }
    // the browser on one half of a laptop's screen; the names come in with a short animation
    for (const [width, height] of [[600, 560], [640, 600], [683, 650], [720, 660], [768, 730]]) { await page.setViewportSize({ width, height }); await expect.poll(() => piled(page), `${where}, ${width} × ${height}`).toEqual([]); }
  };
  await page.evaluate(() => { location.hash = '#/kandidaten'; });
  await expect(page.getByTestId('select')).toBeVisible();
  await expect(page.locator('.select-actions button'), 'jeder Knopf tut etwas anderes').toHaveText([/^Mit dieser Figur kämpfen$/, /Zurück$/, /Zufall$/]);
  await check('Kandidatenliste');
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await page.getByTestId('confirm').click();
  await expect(page.getByTestId('select')).toHaveAttribute('data-step', '1');
  await check('Wahl des Gegners');
});

for (const wide of [false, true]) test(`with larger letters set in the browser every value of a candidate can be read, with the wheel and with the keys${wide ? ' (wider letters)' : ''}`, async ({ page }) => {
  await open(page);
  await menu(page);
  if (wide) await wideFont(page);
  const cdp = await page.context().newCDPSession(page);
  /** Which rows of the sheet are whole on the screen, and what lies over something else. */
  const look = () => page.evaluate(() => {
    const box = (q: string) => document.querySelector(q)!.getBoundingClientRect(), sheet = box('.select-sheet'), out: string[] = [];
    if (box('.select-banner').bottom > box('.tiles').top + 1) out.push('die Kacheln liegen auf dem Titel');
    if (box('.tiles').bottom > sheet.top + 1) out.push('das Blatt liegt auf den Kacheln');
    if (sheet.bottom > box('.select-foot').top + 1) out.push('das Blatt liegt auf den Knöpfen');
    for (const e of document.querySelectorAll('.card, .tiles, .select-foot .seg button')) { const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1 || r.top < 0) out.push(`${e.textContent} ragt hinaus`); }
    return { out, rows: [...document.querySelectorAll('.select-sheet dl > div')].map((e) => { const r = e.getBoundingClientRect(); return r.height > 0 && r.top >= sheet.top - 1 && r.bottom <= sheet.bottom + 1; }) };
  });
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await page.getByTestId('confirm').click();
  await expect(page.getByTestId('select')).toHaveAttribute('data-step', '1');
  for (const [width, height, sizes] of [[1024, 576, [16, 20, 24, 32]], [1280, 720, [20, 24, 32]], [844, 390, [16, 24, 32]], [390, 844, [16, 20, 24, 32]], [360, 640, [24, 32]]] as const) for (const size of sizes) {
    await page.setViewportSize({ width, height });
    await cdp.send('Page.setFontSizes', { fontSizes: { standard: size } });
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe(`${size}px`);
    const sheet = page.locator('.select-sheet'); await sheet.evaluate((e) => { e.scrollTop = 0; });
    const where = `${width} × ${height}, ${size} px`;
    await expect.poll(async () => (await look()).out, where).toEqual([]); // turned to its side, the page is arranged anew a moment later
    const first = await look();
    // a phone held sideways has room for the name and the outfits only once the letters are larger: the values head the list of the moves then
    if (height === 390 && size > 16) {
      await page.keyboard.press('KeyT');
      await expect(page.getByRole('dialog').locator('dd'), where).toHaveCount(8);
      await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0);
      continue;
    }
    // every button keeps its label on one line
    expect(await page.evaluate(() => [...document.querySelectorAll('.select-act')].filter((b) => { const text = document.createRange(), o = b.getBoundingClientRect(); text.selectNodeContents(b.querySelector('span')!); const lines = [...text.getClientRects()]; return lines.length !== 1 || lines[0].left < o.left || lines[0].right > o.right; }).map((b) => b.textContent)), `${where}, Knöpfe`).toEqual([]);
    // where the tiles and the sheet stand side by side with the figures, nothing has to be scrolled
    if (width > height) { expect(first.rows, where).toEqual(Array(8).fill(true)); continue; }
    // from the tile down to the buttons: on the way everything has been on the screen
    const seen = first.rows;
    await page.locator('.tile[data-active=true]').focus();
    for (let n = 0; n < 40 && !(await page.evaluate(() => !!document.activeElement?.closest('.select-foot'))); n++) { await page.keyboard.press('ArrowDown'); (await look()).rows.forEach((r, i) => { seen[i] ||= r; }); }
    expect(seen, `${where}, Tasten`).toEqual(Array(8).fill(true));
    expect(await sheet.evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop), `${where}, Ende des Blatts`).toBeLessThanOrEqual(1);
    await sheet.evaluate((e) => { e.scrollTop = 0; });
    await sheet.hover(); await page.mouse.wheel(0, 3000);
    await expect.poll(() => sheet.evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop), `${where}, Rad`).toBeLessThanOrEqual(1);
  }
});

for (const language of ['de', 'en', 'lt', 'ru']) test(`the same with invented names and the wider letters of many computers (${language})`, async ({ page }) => {
  await open(page, { general: { language }, game: { fictional: true } });
  await menu(page);
  await wideFont(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.locator('.agenda-row').first().click();
  for (const step of ['0', '1']) {
    if (step === '1') { await page.setViewportSize({ width: 1280, height: 720 }); await page.getByTestId('confirm').click(); }
    await expect(page.getByTestId('select')).toHaveAttribute('data-step', step);
    // the last one: a small laptop with the page enlarged to twice its size
    for (const [width, height] of [[1024, 576], [1280, 720], [1366, 650], [1536, 730], [1920, 950], [683, 325]]) {
      await page.setViewportSize({ width, height });
      expect(await faults(page, ['merkel', 'habeck', 'zelensky', 'trump']), `Schritt ${step}, ${width} × ${height}`).toEqual([]);
    }
  }
});

/** Presses a key again and again, until the text does not move any more. The answer: where it stood after every single time. */
const leaf = (list: Locator, key: string) => list.evaluate((e, key) => {
  const at = [e.scrollTop], end = () => (key === 'ArrowDown' ? e.scrollHeight - e.clientHeight - e.scrollTop : e.scrollTop) <= 1;
  for (let n = 0; n < 200 && !end(); n++) { (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })); at.push(e.scrollTop); }
  return { at, end: end(), height: e.clientHeight };
}, key);

test('a dialog stays on the screen, and its text can be read to the end with the wheel and with the keys', async ({ page }) => {
  await open(page);
  await menu(page);
  await page.evaluate(() => { location.hash = '#/kandidaten'; });
  await expect(page.getByTestId('select')).toBeVisible();
  await page.keyboard.press('KeyT');
  const dialog = page.getByRole('dialog'), list = dialog.locator('.scroll'), left = () => list.evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop);
  await expect(dialog).toBeVisible();
  // it glides in from below; what counts is where it stays
  await expect.poll(async () => { const f = (await dialog.locator('.sheet').boundingBox())!; return f.y >= 0 && f.y + f.height <= 576; }).toBe(true);
  expect(await left()).toBeGreaterThan(100);
  const start = await left();
  await page.keyboard.press('ArrowDown');
  expect(await left()).toBeLessThan(start);
  expect((await leaf(list, 'ArrowDown')).end).toBe(true);
  expect((await leaf(list, 'ArrowUp')).end).toBe(true);
  await page.mouse.move(512, 300); await page.mouse.wheel(0, 3000);
  await expect.poll(left).toBeLessThanOrEqual(1);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  // where a text stands between two controls it is shown before the next one is reached
  await page.evaluate(() => { location.hash = '#/impressum'; });
  await expect(page.getByTestId('select')).toHaveCount(0); // its list goes by the same name
  const text = page.locator('.scroll');
  await expect(text).toBeVisible();
  const { at, end, height } = await leaf(text, 'ArrowDown');
  expect(end).toBe(true);
  expect(Math.max(...at.map((y, i) => y - (at[i - 1] ?? 0)))).toBeLessThan(height * 0.8);
});

test('headings keep the dots of their umlauts, with the font of the game and with a wider one', async ({ page }) => {
  await open(page);
  for (const font of ['Barlow Condensed', 'Arial Narrow']) {
    if (font === 'Arial Narrow') await wideFont(page);
    // letters cut out of a gradient are drawn only inside their own box
    expect(await page.evaluate(async () => {
      const room = document.createElement('div'), out: string[] = [], pen = document.createElement('canvas').getContext('2d')!;
      room.style.cssText = 'position:fixed;inset:0;visibility:hidden'; document.body.append(room);
      for (const [what, html] of [['Überschrift', '<div class="title metal">ÄÖÜ,</div>'], ['rote Ansage', '<div class="hud hud-banner" data-tone="red"><div class="title">ÄÖÜ,</div></div>'], ['goldene Ansage', '<div class="hud hud-banner" data-tone="gold"><div class="title">ÄÖÜ,</div></div>']]) {
        room.innerHTML = html;
        const e = room.querySelector<HTMLElement>('.title')!, line = document.createElement('i'); e.style.fontSize = '100px';
        line.style.cssText = 'display:inline-block;width:1px;height:0'; e.append(line);
        const style = getComputedStyle(e); await document.fonts.load(`italic 800 100px ${style.fontFamily}`); pen.font = `italic 800 100px ${style.fontFamily}`;
        const base = line.getBoundingClientRect().bottom, box = e.getBoundingClientRect(), m = pen.measureText('ÄÖÜ,');
        // one value for each of the two gradients, or a single one for both: that depends on the browser
        if (!/^text(, text)*$/.test(style.backgroundClip || style.webkitBackgroundClip)) out.push(`${what}: nicht aus einem Verlauf geschnitten`);
        if (base - m.actualBoundingBoxAscent < box.top - 0.5) out.push(`${what}: oben fehlen ${Math.round(box.top - base + m.actualBoundingBoxAscent)} %`);
        if (base + m.actualBoundingBoxDescent > box.bottom + 0.5) out.push(`${what}: unten fehlen ${Math.round(base + m.actualBoundingBoxDescent - box.bottom)} %`);
      }
      room.remove(); return out;
    }), font).toEqual([]);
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

test('a visit is counted once per start and leaves nothing in the browser, not even what older versions have left', async ({ page }) => {
  // the first page of the tab only: what comes afterwards has to stay away
  await page.addInitScript(() => { if (!sessionStorage.getItem('seen')) { sessionStorage.setItem('seen', '1'); localStorage.setItem('pk-visitor', '8c5d6a1e-0000-4000-8000-000000000000'); sessionStorage.setItem('pk-visit', '1'); } });
  const sent: unknown[] = [], left = () => page.evaluate(() => [...Object.keys(localStorage), ...Object.keys(sessionStorage)].filter((k) => k.startsWith('pk-')));
  page.on('request', (r) => { if (r.url().endsWith('/stats') && r.method() === 'POST') sent.push(r.postDataJSON()); });
  await open(page);
  expect(await left(), 'gelöscht, bevor irgendetwas gezählt wird').toEqual([]);
  await menu(page);
  await expect.poll(() => sent.length).toBe(1);
  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  await expect(page.getByTestId('menu')).toBeHidden();
  const asked = page.waitForResponse(/\/config$/);
  await page.evaluate(() => { location.hash = '#/menue'; });
  await asked; await expect(page.getByTestId('menu')).toBeVisible();
  expect(sent, 'wer das Menü noch einmal öffnet, kommt nicht noch einmal').toEqual([{ event: 'visit', fighter: '' }]);
  expect(await left()).toEqual([]);
});

test('everything the game keeps in the browser can be deleted', async ({ page }) => {
  await open(page);
  await menu(page);
  await page.evaluate(() => { localStorage.setItem('political-kombat/online-name', 'Anna'); localStorage.setItem('pk-feedback-receipts', '["x"]'); localStorage.setItem('fremd', '1'); location.hash = '#/einstellungen'; });
  await page.getByRole('button', { name: 'Alle Daten löschen' }).click();
  expect(await page.evaluate(() => localStorage.getItem('political-kombat/online-name')), 'erst nach der Rückfrage').toBe('Anna');
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Wirklich löschen' }).click()]);
  // the settings are written again by the test itself, before the page starts; the opening of the menu has not been played with reduced motion
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => /^(political-kombat\/|pk-)/.test(k)).sort())).toEqual(['political-kombat/settings/1']);
  expect(await page.evaluate(() => localStorage.getItem('fremd'))).toBe('1');
});

/** A server for the admin page. `broken`: these requests fail, `over`: all logins have ended, as after a restart. */
async function adminServer(page: Page) {
  const at = { storage: 'disk', broken: [] as string[], slow: 0, wrong: false, over: false, config: { announcement: 'x', announcementFrom: '2026-12-28T09:00:00.000Z', announcementUntil: '' } as Record<string, unknown>, sent: [] as { method: string; path: string; body: string | null }[] };
  await page.route(/^http:\/\/localhost:8080\/admin\//, async (r) => {
    const q = r.request(), path = new URL(q.url()).pathname, head = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type, authorization', 'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS' };
    if (q.method() === 'OPTIONS') { await r.fulfill({ status: 204, headers: head }); return; }
    if (at.broken.includes(q.method() === 'GET' ? path : `${q.method()} ${path}`)) { await r.fulfill({ status: 502, headers: head, body: 'Bad gateway' }); return; }
    if (path === '/admin/login' ? at.wrong : at.over) { await r.fulfill({ status: 401, headers: head, json: { ok: false } }); return; }
    if (q.method() !== 'GET') at.sent.push({ method: q.method(), path, body: q.postData() });
    if (q.method() === 'PUT' && path === '/admin/config') Object.assign(at.config, JSON.parse(q.postData()!));
    const json = path === '/admin/login' ? { ok: true, token: '1.x' }
      : path === '/admin/status' ? { ok: true, serverVersion: '0.3.2', uptimeSeconds: 60, rooms: 0, storage: at.storage, feedback: 2, feedbackNew: 2, now: '2026-12-28T10:00:00Z' }
      : path === '/admin/feedback' ? { items: [{ id: 'a', category: 'bug', text: 'W'.repeat(1000), lang: 'de', version: '0', at: '2026-12-28T10:00:00Z', status: 'new' }, { id: 'b', category: 'add', text: 'z\n'.repeat(500), lang: 'de', version: '0', at: '2026-12-28T10:00:00Z', status: 'new' }] }
      : path === '/admin/places' ? { ok: true, ideas: [], places: [] }
      : path === '/admin/config' ? { config: { ...at.config } } : { ok: true, stats: { visits: 1, fights: 1, onlineRooms: 0, likes: 7, fighters: {}, days: {} } };
    // a slow answer carries what was true when it was asked for
    if (at.slow && q.method() === 'GET') await new Promise((done) => { setTimeout(done, at.slow); });
    await r.fulfill({ status: 200, headers: head, json });
  });
  return at;
}
const part = (page: Page, id: string) => page.getByTestId(`admin-tab-${id}`).click();
async function login(page: Page) {
  await page.getByLabel(/passwort/i).fill('x');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByText('Feedback (2)')).toBeVisible();
}

test('admin: long messages stay in their place, deleting asks first, times go out in UTC, and a full disk is no "saved"', async ({ page }) => {
  await open(page);
  const server = await adminServer(page), { sent } = server;
  await page.evaluate(() => { location.hash = '#/admin'; });
  await login(page); await part(page, 'feedback');
  expect(await page.evaluate(() => { const s = [...document.querySelectorAll<HTMLElement>('.scroll')].find((e) => e.textContent!.includes('Feedback (2)'))!; return s.scrollWidth - s.clientWidth; })).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('p.whitespace-pre-wrap')].map((e) => e.offsetHeight <= 240))).toEqual([true, true]);
  // what somebody is just writing into the form is still there after a message has been deleted
  await part(page, 'settings'); await page.locator('input[maxlength="280"]').first().fill('Halb getippt'); await expect(page.getByText('Nicht gespeicherte Einstellungen.')).toBeVisible(); await part(page, 'feedback');
  const del = page.getByRole('button', { name: 'Löschen', exact: true });
  await del.first().click();
  expect(sent.filter((q) => q.method === 'DELETE')).toEqual([]);
  await page.getByRole('button', { name: 'Wirklich löschen' }).click();
  await expect.poll(() => sent.filter((q) => q.method === 'DELETE').map((q) => q.path)).toEqual(['/admin/feedback/a']);
  await page.waitForTimeout(300);
  await part(page, 'settings'); await expect(page.locator('input[maxlength="280"]').first()).toHaveValue('Halb getippt');
  const from = page.getByLabel('Ankündigung ab');
  expect(await from.inputValue()).toBe(await page.evaluate(() => { const d = new Date('2026-12-28T09:00:00Z'); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); }));
  await from.fill('2026-12-31T20:15');
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect.poll(() => sent.filter((q) => q.path === '/admin/config').map((q) => (JSON.parse(q.body!) as { announcementFrom: string }).announcementFrom)).toEqual([await page.evaluate(() => new Date('2026-12-31T20:15').toISOString())]);
  const said = page.getByText('Gespeichert.', { exact: true }), only = page.getByText('nur bis zum nächsten Neustart'), warning = page.getByRole('alert');
  await expect(said).toBeVisible(); await expect(warning).toHaveCount(0);
  server.storage = 'failed';
  await page.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(only).toBeVisible(); await expect(said).toHaveCount(0); await expect(warning).toContainText('nicht beschreibbar');
  server.storage = 'disk'; await part(page, 'feedback');
  await page.getByRole('tab', { name: 'In Arbeit' }).first().click();
  await expect(said).toBeVisible(); await expect(warning).toHaveCount(0);
  // at the end of the page the arrow key does not leaf through a message that nobody sees
  await page.setViewportSize({ width: 1024, height: 380 });
  await del.last().focus();
  for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowDown');
  expect(await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('p.whitespace-pre-wrap')].filter((e) => { const b = e.getBoundingClientRect(); return b.bottom < 0 && e.scrollTop > 0; }).length)).toBe(0);
  expect(await page.evaluate(() => document.querySelector<HTMLElement>('p.whitespace-pre-wrap')!.getBoundingClientRect().bottom)).toBeLessThan(0);
});

test('admin: only what was changed is sent, and no answer that comes late takes it back', async ({ page }) => {
  await open(page);
  const server = await adminServer(page), notes = page.locator('input[maxlength="280"]'), word = notes.first(), care = notes.nth(1), again = page.getByRole('button', { name: 'Aktualisieren' }), save = page.getByRole('button', { name: 'Speichern', exact: true });
  const puts = () => server.sent.filter((q) => q.path === '/admin/config').map((q) => JSON.parse(q.body!) as Record<string, unknown>);
  await page.evaluate(() => { location.hash = '#/admin'; });
  // the word about the wrong password goes with the right one, and not only when the answers have come
  const enter = async () => { await page.getByLabel(/passwort/i).fill('x'); await page.getByRole('button', { name: 'Anmelden' }).click(); }, wrong = page.getByText('Falsches Passwort');
  server.wrong = true; await enter(); await expect(wrong).toBeVisible();
  server.wrong = false; server.slow = 3000; await enter(); await expect(again).toBeVisible();
  expect(await wrong.count()).toBe(0);
  await expect(page.getByText('Feedback (2)')).toBeVisible(); await part(page, 'settings'); await expect(word).toHaveValue('x'); server.slow = 0;
  // something is typed here, and meanwhile another device saves something else: both are kept
  await word.fill('xy'); server.config.maintenance = 'Wartung um 20 Uhr';
  await again.click();
  await expect(care).toHaveValue('Wartung um 20 Uhr'); await expect(word).toHaveValue('xy');
  await page.getByLabel('Statistik eingeschaltet').uncheck(); server.config.maintenance = 'Wartung um 21 Uhr';
  await save.click();
  await expect.poll(puts).toEqual([{ announcement: 'xy', statsEnabled: false }]);
  expect(server.config).toMatchObject({ announcement: 'xy', maintenance: 'Wartung um 21 Uhr', statsEnabled: false });
  // an answer that was asked for before the save and comes after it
  const said = page.getByText('Gespeichert.', { exact: true }), failed = page.getByText('Speichern fehlgeschlagen.');
  await expect(said).toBeVisible();
  // Berlin opens with the click alone, and what is typed elsewhere stays unsaved
  await word.fill('offen'); await page.getByLabel(/Berlin für alle offen/).check();
  await expect.poll(() => puts().at(-1)).toEqual({ berlinFree: true }); await expect(word).toHaveValue('offen');
  await page.getByLabel(/Berlin für alle offen/).uncheck(); await expect.poll(() => puts().at(-1)).toEqual({ berlinFree: false });
  server.broken = ['PUT /admin/config']; await page.getByLabel(/Berlin für alle offen/).click();
  await expect(failed).toBeVisible(); await expect(page.getByLabel(/Berlin für alle offen/)).not.toBeChecked(); server.broken = [];
  server.slow = 1200; await again.click(); await word.fill('Neu'); await save.click();
  await expect(said).toBeVisible(); await page.waitForTimeout(1500);
  await expect(word).toHaveValue('Neu'); expect(server.config.announcement).toBe('Neu');
  // and when the save has failed, neither the text nor the word about it is lost
  server.broken = ['PUT /admin/config']; await again.click(); await word.fill('Neuer'); await save.click();
  await expect(failed).toBeVisible(); await page.waitForTimeout(3000);
  await expect(failed).toBeVisible(); await expect(word).toHaveValue('Neuer');
});

test('admin: what could not be fetched is not shown as empty, and only a login that has ended leads back to the password', async ({ page }) => {
  await open(page);
  const server = await adminServer(page), field = page.locator('input[maxlength="280"]').first(), save = page.getByRole('button', { name: 'Speichern', exact: true }), word = page.getByLabel(/passwort/i);
  // the settings do not arrive: an empty form with a button to save would wipe out the real ones
  server.broken = ['/admin/config'];
  await page.evaluate(() => { location.hash = '#/admin'; });
  await login(page); await part(page, 'settings');
  await expect(page.getByText('Noch nicht geladen')).toBeVisible(); await expect(field).toHaveCount(0); await expect(save).toHaveCount(0);
  server.broken = [];
  await page.getByRole('button', { name: 'Aktualisieren' }).click();
  await expect(field).toHaveValue('x'); await expect(save).toBeVisible();
  // one answer goes missing: it is saved all the same, and nobody has to log in again
  server.broken = ['/admin/feedback', '/admin/status']; await part(page, 'feedback');
  await page.getByRole('tab', { name: 'In Arbeit' }).first().click();
  await expect(page.getByText('Gespeichert.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Aktualisieren' }).click();
  await expect(page.getByText('Der Server antwortet nicht.')).toBeVisible(); await expect(page.getByText('Feedback (2)')).toBeVisible(); await expect(word).toHaveCount(0);
  server.broken = [];
  await page.getByRole('button', { name: 'Aktualisieren' }).click();
  await expect(page.getByText('Der Server antwortet nicht.')).toHaveCount(0);
  // the server has been restarted: that is said instead of "deleting failed", the password is gone from the field, and what was half written is still there afterwards
  await part(page, 'settings'); await field.fill('Halb getippt'); await part(page, 'feedback');
  server.over = true;
  await page.getByRole('button', { name: 'Löschen', exact: true }).first().click(); await page.getByRole('button', { name: 'Wirklich löschen' }).click();
  await expect(page.getByText('Anmeldung abgelaufen.')).toBeVisible(); await expect(word).toHaveValue('');
  server.over = false;
  await login(page);
  await expect(field).toHaveValue('Halb getippt'); expect(server.sent.filter((q) => q.path !== '/admin/login').map((q) => q.method)).toEqual(['PUT']);
});

test('admin: feedback is found by its state and by a word in it', async ({ page }) => {
  await open(page); await adminServer(page); await page.evaluate(() => { location.hash = '#/admin'; }); await login(page);
  await page.getByRole('button', { name: 'Neues Feedback: 2' }).click();
  const all = page.locator('p.whitespace-pre-wrap'), find = page.getByRole('searchbox'); await expect(all).toHaveCount(2);
  await find.fill('www'); await expect(all).toHaveCount(1); await find.fill('gibt es nicht'); await expect(page.getByText('Nichts passt zu dieser Auswahl.')).toBeVisible(); await find.fill('');
  await page.getByRole('button', { name: 'Erledigt', exact: true }).click(); await expect(all).toHaveCount(0);
});
