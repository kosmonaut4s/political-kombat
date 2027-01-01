import { expect, type Page, test } from '@playwright/test';
import { film, finish, live, open, ready, state, worldLive } from './helpers';

/** Buttons of a controller with the standard mapping. */
const A = 0, B = 1, X = 2, Y = 3, RT = 7, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15;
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
/**
 * Down and up again, each for two pictures, one button after the other without a pause. A direction is let go after the first one:
 * on a slow computer two can take so long that it counts as held, and then it rightly goes on by itself. Every other button stays down for 40 ms
 * at least: with 180 pictures a second two of them are over before the fight, which looks 60 times a second, has seen it.
 */
const press = (page: Page, ...buttons: number[]) => page.evaluate(async ([list, directions]) => {
  const pad = (window as unknown as { __pad: Held }).__pad, pictures = async (n: number) => { for (; n > 0; n--) await new Promise((done) => { requestAnimationFrame(done); }); };
  for (const b of list) { const t = performance.now(); pad.set(b, true); do await pictures(b < directions ? 2 : 1); while (b < directions && performance.now() - t < 40); pad.set(b, false); await pictures(2); }
}, [buttons, UP] as const);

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
  // the outfits and the moves have a button of their own: every direction leads to another figure
  const outfit = page.locator('.swatch[aria-pressed=true]'), worn = await outfit.getAttribute('aria-label'), who = await chosen.getAttribute('data-char');
  await press(page, Y); await expect(outfit).not.toHaveAttribute('aria-label', worn!); await expect(chosen).toHaveAttribute('data-char', who!);
  await press(page, X); await expect(page.getByRole('dialog')).toBeVisible();
  // the figure has the focus again in the very step in which the window goes: in a picture between the two the menu would take the next button for a first touch and pass over it
  const back = page.evaluate(() => new Promise<boolean>((done) => { new MutationObserver((_, o) => { if (!document.querySelector('[role=dialog]')) { o.disconnect(); done(!!document.activeElement?.matches('.tile[data-active=true]')); } }).observe(document.body, { childList: true, subtree: true }); }));
  await press(page, B); await expect(page.getByRole('dialog')).toBeHidden(); expect(await back).toBe(true);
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
  // the list of moves holds nothing to stand on: a direction that is held moves the text
  await press(page, DOWN); await page.waitForTimeout(400); await press(page, A);
  const moves = page.getByRole('dialog').locator('.scroll'), left = () => moves.evaluate((e) => e.scrollHeight - e.clientHeight - e.scrollTop);
  await expect(moves).toBeVisible(); expect(await left()).toBeGreaterThan(100);
  await hold(page, DOWN, true); await expect.poll(left).toBeLessThanOrEqual(1); await hold(page, DOWN, false);
  await press(page, B); await expect(moves).toBeHidden();
  // the button that closes the pause is still down when the fight goes on, and does not strike as well
  await hold(page, B, true);
  await expect(page.getByTestId('pause-menu')).toBeHidden();
  for (let i = 0; i < 8; i++) { expect((await state(page)).f[0].state).not.toBe('ATTACKING'); await page.waitForTimeout(60); }
  await hold(page, B, false);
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

test('gamepad: the figure of the story is made with the controller as well', async ({ page }) => {
  await plug(page);
  const errors = await open(page, { graphics: { quality: 'LOW', reducedMotion: true } }, { path: '#/story', shows: 'story-editor' }), editor = page.getByTestId('story-editor'), name = page.getByTestId('avatar-name');
  const ready = () => expect(editor).toHaveAttribute('data-ready', 'true', { timeout: process.env.CI ? 120_000 : 60_000 });
  await ready();
  await press(page, DOWN);
  await expect(page.getByRole('button', { name: 'Männlich' })).toBeFocused();
  await press(page, RIGHT); await expect(page.getByRole('button', { name: 'Weiblich' })).toBeFocused();
  await press(page, A); await expect(page.getByRole('button', { name: 'Weiblich' })).toHaveAttribute('aria-pressed', 'true');
  // over the field for the name, which keeps what is written in it, down to the start
  await press(page, DOWN); await expect(name).toBeFocused();
  await press(page, DOWN); await expect(name).not.toBeFocused();
  for (let i = 0; i < 12 && !await page.getByTestId('story-avatar-confirm').evaluate((e) => e === document.activeElement); i++) await press(page, DOWN);
  await expect(page.getByTestId('story-avatar-confirm')).toBeFocused();
  await ready();
  // somebody who writes ends that with Escape, and only that
  await name.fill('Mika'); await page.keyboard.press('Escape');
  await expect(name).not.toBeFocused(); await expect(editor).toBeVisible(); await expect(name).toHaveValue('Mika');
  await page.getByTestId('story-avatar-confirm').focus(); await press(page, A);
  await expect(page.getByTestId('story-hero-name')).toHaveText('Mika');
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
    const pad = (window as unknown as { __pad: Held }).__pad;
    new MutationObserver((_, o) => { if (document.querySelector('.menu-row')) { o.disconnect(); pad.set(b, true); requestAnimationFrame(() => pad.set(b, false)); } }).observe(document.body, { childList: true, subtree: true });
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

test('gamepad: the film in front of Berlin is not left by a button that was meant for the menu', async ({ page }) => {
  await plug(page);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' });
  // the only control there is the way back, and only B takes it
  await press(page, A, A, RIGHT, A);
  await worldLive(page); expect(await page.evaluate(() => location.hash)).toBe('#/berlin');
  expect(errors).toEqual([]);
});
