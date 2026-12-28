import { expect, test } from '@playwright/test';
import { film, finish, finishAtOnce, live, open, ready, state, wideFont, wound } from './helpers';

test('character select, arena select, fight with the keyboard, result and rematch', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').locator('.menu-row').first().click();
  await page.getByText('Einzeldebatte').click();
  await page.locator('[data-char=habeck]').click();
  await page.getByTestId('confirm').click();
  await page.locator('[data-char=scholz]').click();
  await page.getByTestId('confirm').click();
  await page.locator('[data-arena=tvstudio]').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  await ready(page, 2.4);

  // walking
  const x0 = (await state(page)).f[0].x;
  await page.keyboard.down('KeyD');
  await expect.poll(async () => (await state(page)).f[0].x).toBeGreaterThan(x0 + 0.3);
  await page.keyboard.up('KeyD');
  // jumping
  await page.keyboard.press('Space');
  await expect.poll(async () => (await state(page)).f[0].y).toBeGreaterThan(0.1);
  await expect.poll(async () => (await state(page)).f[0].y).toBe(0);
  // hitting
  await ready(page);
  const hp = (await state(page)).f[1].hp;
  await page.keyboard.press('KeyK');
  await expect.poll(async () => (await state(page)).f[1].hp).toBeLessThan(hp);
  // blocking
  await page.keyboard.down('KeyL');
  await expect.poll(async () => (await state(page)).f[0].state).toBe('BLOCKING');
  await page.keyboard.up('KeyL');

  await finish(page, 0);
  // the film with winner and loser ends by itself
  await expect(page.getByTestId('results')).toContainText('Mehrheit für Habeck', { timeout: 60_000 });
  await page.getByTestId('rematch').click();
  await live(page);
  expect((await state(page)).wins).toEqual([0, 0]);
  // whoever leaves the fight is in the main menu, not in the choice of modes
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Kampf verlassen' }).click();
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(await page.evaluate(() => location.hash)).toBe('#/menue');
  expect(errors).toEqual([]);
});

test('pause stops the fight, the menu inside it works', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').getByText('Training', { exact: true }).click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  const f = (await state(page)).frame;
  await page.waitForTimeout(600);
  expect((await state(page)).frame).toBe(f);
  await page.getByRole('button', { name: 'Techniken' }).click();
  await expect(page.getByText('Alternativlos', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('pause-menu')).toBeHidden();
  await expect.poll(async () => (await state(page)).frame).toBeGreaterThan(f);
  expect(errors).toEqual([]);
});

test('skill lab: the moves of the effect lab run in the training, stop at their contact and give the fight back', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').getByText('Training', { exact: true }).click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  await ready(page);
  await page.getByTestId('open-lab').click();
  const lab = page.getByTestId('skill-lab'), phase = page.getByTestId('lab-phase');
  await expect(lab).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('.hud')).toBeHidden(); await expect(page.getByTestId('training')).toBeHidden();
  await expect(lab.locator('[data-move]')).toHaveCount(16);
  // on the smallest phones every name stays in its button, and the heading does not lie under the buttons beside it
  const size = page.viewportSize()!;
  for (const [width, height] of [[568, 320], [320, 568]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => {
      const ink = (e: Element) => { const r = document.createRange(); r.selectNodeContents(e); return r.getBoundingClientRect(); }, out: string[] = [];
      for (const e of document.querySelectorAll('[data-move]')) { const b = e.getBoundingClientRect(), i = ink(e); if (i.right > b.right || i.bottom > b.bottom + 1) out.push(`${e.textContent} ist angeschnitten`); }
      const head = ink(document.querySelector('[data-testid=lab-move]')!), play = document.querySelector('.lab-play')!.getBoundingClientRect();
      if (head.right > play.left && head.left < play.right && head.bottom > play.top && head.top < play.bottom) out.push('die Überschrift liegt unter den Knöpfen');
      return out;
    }), `${width} × ${height}`).toEqual([]);
  }
  await page.setViewportSize(size);
  // a key starts its move, and it runs through all three phases to the end
  await page.keyboard.press('3');
  await expect(page.getByTestId('lab-move')).toHaveText('Schwarzfels-Schlag');
  await expect(phase).toHaveText('Kontakt'); await expect(phase).toHaveText('Bereit', { timeout: 30_000 });
  // a button does the same; the picture of the contact stands still
  await page.getByRole('button', { name: 'Regler' }).click({ trial: true });
  if (!(await page.getByRole('button', { name: 'Kontaktbild halten' }).isVisible())) await page.getByRole('button', { name: 'Regler' }).click();
  await page.getByRole('button', { name: 'Kontaktbild halten' }).click();
  await lab.locator('[data-move=torDerEinheit]').click();
  await expect(phase).toHaveText('Kontaktbild');
  const still = await state(page); await page.waitForTimeout(400); expect((await state(page)).frame).toBe(still.frame);
  await page.getByTestId('lab-pause').click();
  await expect(phase).toHaveText('Bereit', { timeout: 30_000 });
  // both buttons for the lengths of the phases can be reached with the arrow keys
  await page.getByRole('button', { name: 'Zeiten im Kampf' }).focus(); await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('button', { name: 'Zeiten des Labors' })).toBeFocused();
  // Escape leads back to the training, not to the pause menu, and the fighters obey again
  await page.keyboard.press('Escape');
  await expect(lab).toBeHidden(); await expect(page.getByTestId('pause-menu')).toBeHidden(); await expect(page.getByTestId('training')).toBeVisible();
  await ready(page); const hp = (await state(page)).f[1].hp;
  await page.keyboard.press('KeyK');
  await expect.poll(async () => (await state(page)).f[1].hp).toBeLessThan(hp);
  expect(errors).toEqual([]);
});

test('training shows hit boxes and skeleton while the fight goes on', async ({ page }) => {
  const errors = await open(page);
  await page.keyboard.press('Enter');
  await page.getByTestId('menu').getByText('Training', { exact: true }).click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  await ready(page);
  const key = page.getByTestId('debug-key'), boxes = page.getByRole('button', { name: 'Trefferzonen' }), bones = page.getByRole('button', { name: 'Skelett' });
  await expect(key).toBeHidden();
  await boxes.click();
  await expect(key).toContainText('Geschoss');
  await expect(key).not.toContainText('Gelenk');
  await bones.click();
  await expect(key).toContainText('Gelenk');
  await expect(key).toContainText('IK-Ziel');
  // both views follow a blow that lands
  const hp = (await state(page)).f[1].hp;
  await page.keyboard.press('KeyK');
  await expect.poll(async () => (await state(page)).f[1].hp).toBeLessThan(hp);
  await boxes.click(); await bones.click();
  await expect(key).toBeHidden();
  // on a small phone the bar needs two rows, and its last button must not end up under the one for the pause
  for (const [width, height] of [[667, 375], [568, 320], [844, 390]]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => [...document.querySelectorAll('.tuning button')].flatMap((b) => { const r = b.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return b.contains(hit) && r.left >= 0 && r.right <= innerWidth ? [] : [`${b.textContent}: ${hit?.closest('button')?.getAttribute('aria-label') ?? 'nichts'}`]; })), `${width} × ${height}`).toEqual([]);
  }
  await page.setViewportSize({ width: 1024, height: 576 });
  const { frame } = await state(page);
  await expect.poll(async () => (await state(page)).frame).toBeGreaterThan(frame);
  expect(errors).toEqual([]);
});

test('arcade: win, next station, defeat, try again', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Wahlkampf', { exact: true }).click();
  await page.locator('[data-char=lauterbach]').click();
  await page.getByTestId('confirm').click();
  await expect(page.getByText('Station 1 von 8')).toBeVisible();
  await page.getByTestId('next-fight').click();
  await live(page);
  await finishAtOnce(page, 0);
  await page.getByTestId('to-plan').click();
  await expect(page.getByText('Station 2 von 8')).toBeVisible();
  await page.getByTestId('next-fight').click();
  await live(page);
  await finishAtOnce(page, 1);
  await page.getByTestId('to-plan').click();
  await expect(page.getByText('Station 2 von 8')).toBeVisible();
  await expect(page.getByTestId('next-fight')).toHaveText(/erneut/i);
  expect(errors).toEqual([]);
});

test('story: the next chapter opens after a win', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { location.hash = '#/story'; });
  await page.getByTestId('story-avatar-confirm').click({ timeout: 60_000 });
  const rows = page.getByTestId('story').locator('.agenda-row');
  await expect(rows.nth(1)).toBeDisabled();
  await rows.first().click();
  await page.getByTestId('story-fight').click();
  await live(page);
  await finishAtOnce(page, 0);
  await page.getByRole('button', { name: 'Weiter' }).click();
  await page.getByRole('button', { name: 'Nächstes Kapitel' }).click();
  await expect(page.getByTestId('story-fight')).toBeVisible();
  await page.getByRole('button', { name: 'Zurück' }).click();
  await expect(rows.nth(1)).toBeEnabled();
  expect(errors).toEqual([]);
});

test('a boss is marked, tears loose once in the last third and can be beaten', async ({ page }) => {
  const errors = await open(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  await page.locator('[data-char=gysi]').click();
  await page.getByTestId('confirm').click();
  await page.locator('[data-char=trump]').click();
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  const boss = page.locator('.hud-side[data-side="1"]');
  await expect(boss).toHaveAttribute('data-boss', 'true');
  await expect(page.locator('.hud-side[data-side="0"]')).not.toHaveAttribute('data-boss', 'true');
  await ready(page, 2.4);
  await wound(page, 1, 0.3);
  await expect(boss).toHaveAttribute('data-state', 'fury');
  expect((await state(page)).f[1].energy).toBeGreaterThan(50);
  await finishAtOnce(page, 0);
  await expect(page.getByTestId('results')).toContainText('Mehrheit für Gysi');
  expect(errors).toEqual([]);
});

test('the longest closing word stays on the screen, and nothing of the display is left over when the result is there', async ({ page }) => {
  const errors = await open(page);
  await wideFont(page);
  await page.evaluate(() => { location.hash = '#/kampf'; });
  await page.getByText('Einzeldebatte').click();
  // a click on the figure that is already chosen would confirm it
  await expect(page.locator('.tile[data-active=true]')).toHaveAttribute('data-char', 'merkel');
  await page.getByTestId('confirm').click();
  await expect(page.getByTestId('select')).toHaveAttribute('data-step', '1');
  await page.getByTestId('confirm').click();
  await page.getByTestId('confirm-arena').click();
  await live(page);
  await ready(page);
  // the time runs out and somebody has more left: that is said, although nobody has fallen
  const words = page.locator('[data-hud=bannerText]');
  await page.evaluate(() => { const { state } = (window as unknown as { __fight: { state: { timer: number; f: { hp: number }[] } } }).__fight; state.f[1].hp -= 50; state.timer = 2; });
  await expect(words).toHaveText('Redezeit abgelaufen');
  // the last round is won, and the key is pressed as soon as the loser sways: SPECIAL and RIGHT is the second of the three
  const phase = await page.evaluate(() => {
    const s = (window as unknown as { __fight: { state: { phase: string; wins: number[]; f: { x: number; hp: number; facing: number; state: string }[] }; config: { players: { control: string }[] }; tick(m: [number, number]): void } }).__fight, c = s.config.players, old = c.map((x) => x.control), [a, b] = s.state.f;
    c[0].control = c[1].control = 'human';
    for (let n = 0; s.state.phase !== 'finish' && n < 9000; n++) { if (s.state.phase === 'fight') { b.hp = Math.min(b.hp, 1); if (Math.abs(a.x - b.x) > 1) b.x = a.x + a.facing * 0.8; } s.tick([s.state.phase === 'fight' && n % 16 < 2 ? 16 : 0, 0]); }
    for (let n = 0; s.state.phase === 'finish' && n < 200; n++) s.tick([s.state.f[1].state === 'DIZZY' ? 1024 + 2 : 0, 0]);
    c.forEach((x, i) => { x.control = old[i]; });
    return s.state.phase;
  });
  expect(phase).toBe('finisher');
  await expect(words).toHaveText('Endgültiger Kanzler-Konter');
  const seen = await words.evaluate((e) => { const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(); return [b.left, innerWidth - b.right]; });
  expect(Math.min(...seen)).toBeGreaterThanOrEqual(0);
  await page.waitForFunction(() => { const s = (window as unknown as { __fight: { state: { phase: string; pf: number } } }).__fight.state; return s.phase === 'finisher' && s.pf > 75; });
  const strength = (name: string) => page.evaluate((name) => [...document.querySelectorAll(name)].map((e) => Number(getComputedStyle(e).opacity)), name);
  expect(await strength('.hud-prompt')).toEqual([0]);
  // on to the film with the winner, at the point where their name and the hint how to leave are shown
  await page.evaluate(() => { const s = (window as unknown as { __fight: { state: { phase: string; pf: number }; tick(m: [number, number]): void } }).__fight; for (let n = 0; n < 600 && (s.state.phase !== 'over' || s.state.pf < 60); n++) s.tick([0, 0]); });
  // it begins with the next picture that is drawn
  await expect.poll(() => film(page)).toMatchObject({ phase: 'over', finale: true });
  await page.keyboard.press('KeyJ');
  await expect(page.getByTestId('results')).toBeVisible();
  await expect.poll(() => strength('.hud-intro, .hud-skip, .hud-prompt')).toEqual([0, 0, 0, 0]);
  expect(errors).toEqual([]);
});
