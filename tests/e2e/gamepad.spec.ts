import { expect, type Page, test } from '@playwright/test';
import { film, finish, live, open, ready, state } from './helpers';

/** Buttons of a controller with the standard mapping. */
const A = 0, B = 1, Y = 3, RT = 7, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
interface Held { set(button: number, on: boolean): void; stick(x: number, y: number): void }
/** A controller that only the test holds. As in every browser it is not there before something on it has been pressed. */
const plug = (page: Page) => page.addInitScript(() => {
  const up = { pressed: false, touched: false, value: 0 }, pad = { id: 'Test (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => up) };
  let used = false;
  navigator.getGamepads = () => (used ? [pad, null, null, null] : [null, null, null, null]) as unknown as (Gamepad | null)[];
  const held: Held = { set(b, on) { used = true; pad.buttons[b] = on ? { pressed: true, touched: true, value: 1 } : up; }, stick(x, y) { used = true; pad.axes = [x, y, 0, 0]; } };
  Object.assign(window, { __pad: held });
});
const hold = (page: Page, button: number, on: boolean) => page.evaluate(([b, on]) => (window as unknown as { __pad: Held }).__pad.set(b as number, on as boolean), [button, on] as const);
const stick = (page: Page, x: number, y = 0) => page.evaluate(([x, y]) => (window as unknown as { __pad: Held }).__pad.stick(x, y), [x, y] as const);
/** Down and up again, each for two pictures, one button after the other without a pause. */
const press = (page: Page, ...buttons: number[]) => page.evaluate(async (list) => {
  const pad = (window as unknown as { __pad: Held }).__pad, pictures = () => new Promise<void>((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done())); });
  for (const b of list) { pad.set(b, true); await pictures(); pad.set(b, false); await pictures(); }
}, buttons);

test('gamepad: from the title through both selections into a fight, pause and rematch', async ({ page }) => {
  await plug(page);
  const errors = await open(page), rows = page.locator('.menu-row'), modeRows = page.locator('.agenda-row');
  // somebody who has used the mouse until now sees where they are as well
  await page.mouse.move(400, 300);
  await press(page, START);
  await expect(page.getByTestId('menu')).toBeVisible();
  await expect(rows.first()).toBeFocused();
  await press(page, RIGHT); await expect(rows.nth(1)).toBeFocused();
  await press(page, LEFT); await expect(rows.first()).toBeFocused();
  await page.waitForTimeout(400); await press(page, A);
  await expect(page.getByText('Einzeldebatte')).toBeVisible();
  await expect(modeRows.first()).toBeFocused();
  await page.waitForTimeout(400); await press(page, A);
  // the cursor stands on the figure that is proposed, and whoever it moves to is shown at once
  const select = page.getByTestId('select'), chosen = page.locator('.tile[data-active=true]');
  await expect(chosen).toBeFocused();
  const first = await chosen.getAttribute('data-char');
  await press(page, RIGHT);
  await expect(chosen).toBeFocused(); expect(await chosen.getAttribute('data-char')).not.toBe(first);
  await press(page, A);
  await expect(select).toHaveAttribute('data-step', '1');
  await expect(chosen).toBeFocused();
  await press(page, B); await expect(select).toHaveAttribute('data-step', '0');
  await press(page, A); await expect(select).toHaveAttribute('data-step', '1');
  await press(page, A);
  await expect(page.locator('.arena-card[aria-pressed=true]')).toBeFocused();
  await page.waitForTimeout(400); await press(page, A);
  await live(page);

  await ready(page, 2.4);
  const x = (await state(page)).f[0].x;
  await stick(page, 1); await expect.poll(async () => (await state(page)).f[0].x).toBeGreaterThan(x + 0.3); await stick(page, 0);
  await ready(page);
  const hp = (await state(page)).f[1].hp;
  await press(page, Y); await expect.poll(async () => (await state(page)).f[1].hp).toBeLessThan(hp);
  await hold(page, RT, true); await expect.poll(async () => (await state(page)).f[0].state).toBe('BLOCKING'); await hold(page, RT, false);
  await press(page, START);
  await expect(page.getByTestId('pause-menu')).toBeVisible();
  await press(page, B);
  await expect(page.getByTestId('pause-menu')).toBeHidden();
  // an attack cuts the film at the end short, and does not start the next fight as well
  await finish(page, 0);
  await expect.poll(async () => (await film(page)).pf, { timeout: 30_000 }).toBeGreaterThan(22);
  await press(page, Y);
  await expect(page.getByTestId('rematch')).toBeFocused();
  expect(errors).toEqual([]);
});

test('gamepad: a scene of the story goes on with A and ends with B', async ({ page }) => {
  await plug(page);
  const errors = await open(page, { graphics: { quality: 'LOW', reducedMotion: false, liveMenu: 'ON' } }, { path: '#/story', shows: 'story' }), view = page.getByTestId('cutscene');
  const beat = () => page.evaluate(() => (window as unknown as { __scene?: { scene: { beat: number } } | null }).__scene?.scene.beat);
  await press(page, DOWN);
  await expect(page.getByTestId('story').locator('.agenda-row').first()).toBeFocused();
  await page.waitForTimeout(400); await press(page, A);
  await expect(view).toHaveAttribute('data-state', 'playing', { timeout: process.env.CI ? 120_000 : 60_000 });
  expect(await beat()).toBe(0);
  await press(page, A); await expect.poll(beat).toBe(1);
  await press(page, B);
  await expect(view).toHaveAttribute('data-state', 'over');
  await expect(page.getByTestId('story-fight')).toBeFocused();
  expect(errors).toEqual([]);
});

test('gamepad: a button is given another task with the controller itself, B and A included', async ({ page }) => {
  await plug(page);
  const errors = await open(page), field = (action: string) => page.getByRole('button', { name: `${action}, Gamepad` });
  await page.evaluate(() => { location.hash = '#/einstellungen'; });
  await page.getByRole('tab', { name: 'Steuerung' }).click();
  for (const [action, button, name] of [['Blocken', B, 'B / ○'], ['Ausweichen', A, 'A / ✕']] as const) {
    await field(action).click();
    await expect(field(action)).toHaveText('Knopf drücken');
    await press(page, button);
    await expect(field(action)).toHaveText(name);
  }
  // on a slow device a button can be down before the next picture: it counts all the same, and the one that has opened the field does not
  await page.evaluate(([open, taken]) => {
    const pad = (window as unknown as { __pad: Held }).__pad, field = document.querySelector<HTMLElement>('[aria-label^="Spezialangriff, Gamepad"]')!;
    pad.set(open, true); field.click(); pad.set(taken, true);
  }, [A, Y] as const);
  await expect(field('Spezialangriff')).toHaveText('Y / △');
  await hold(page, A, false); await hold(page, Y, false);
  // B was not taken for the way back, and leads there again now
  await expect(page).toHaveURL(/einstellungen/);
  await press(page, B);
  await expect(page.getByTestId('menu')).toBeVisible();
  expect(errors).toEqual([]);
});

test('gamepad: whoever knows the way does not have to wait for the menu', async ({ page }) => {
  await plug(page);
  const errors = await open(page), rows = page.locator('.menu-row');
  // a direction that is pressed in the very picture in which the menu appears is not lost
  await page.evaluate((b) => {
    const pad = (window as unknown as { __pad: Held }).__pad, later = (n: number, f: () => void): void => { requestAnimationFrame(() => (n > 1 ? later(n - 1, f) : f())); };
    new MutationObserver((_, o) => { if (document.querySelector('.menu-row')) { o.disconnect(); pad.set(b, true); later(2, () => pad.set(b, false)); } }).observe(document.body, { childList: true, subtree: true });
  }, RIGHT);
  await press(page, START);
  await expect(rows.nth(1)).toBeFocused();
  await page.waitForFunction(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(() => done(navigator.getGamepads()[0]?.buttons.every((b) => !b.pressed)))); }));
  // back to the first entry, and in at once
  await press(page, LEFT, A);
  await expect(page.getByText('Einzeldebatte')).toBeVisible();
  await press(page, DOWN, UP, A);
  await expect(page.getByTestId('select')).toBeVisible();
  await press(page, RIGHT, A);
  await expect(page.getByTestId('select')).toHaveAttribute('data-step', '1');
  expect(errors).toEqual([]);
});
