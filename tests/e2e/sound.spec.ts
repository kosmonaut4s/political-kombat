import { expect, type Page, test } from '@playwright/test';
// @ts-expect-error plain JavaScript of the server
import { DISTRICTS } from '../../server/src/revival.js';
import { finish, finishAtOnce, live, open, put, ready, SETTINGS_KEY, undrawn, wound, worldLive } from './helpers';
import { files, levels, nodes, note, played, sound } from './sound.kit';

const go = (page: Page, path: string) => page.evaluate((p) => { location.hash = p; }, path);
const menu = async (page: Page) => { await page.keyboard.press('Enter'); await expect(page.getByTestId('menu')).toBeVisible(); await expect.poll(async () => (await sound(page)).ready).toBe(true); };

test('sound: the music goes on from screen to screen and comes back where it was', async ({ page }) => {
  const heard = files(page), errors = await open(page); await menu(page);
  await expect.poll(async () => (await sound(page)).bar, { timeout: 60_000 }).toBeGreaterThan(2);
  expect(await sound(page)).toMatchObject({ music: 'menu', ambience: 'lobby' });
  // the same piece on four screens: its bars only ever count up
  let bar = (await sound(page)).bar;
  for (const path of ['#/einstellungen', '#/kampf', '#/online', '#/profil', '#/menue']) {
    await go(page, path); await page.waitForTimeout(700); const now = await sound(page);
    expect(now.music, path).toBe('menu'); expect(now.bar, path).toBeGreaterThanOrEqual(bar); expect(now.bar - bar, path).toBeLessThan(6); bar = now.bar;
  }
  // another piece takes over, and the first one does not begin again afterwards
  await go(page, '#/orte'); await expect.poll(async () => (await sound(page)).music).toBe('select'); await page.waitForTimeout(6000);
  await go(page, '#/menue'); await expect.poll(async () => (await sound(page)).music).toBe('menu');
  await expect.poll(async () => (await sound(page)).bar).toBeGreaterThanOrEqual(bar);
  expect(heard.missing).toEqual([]); expect(heard.asked.size).toBeGreaterThan(5); expect(errors).toEqual([]);
});

test('sound: every channel has its slider, silence is one switch, and all of it is still there after a restart', async ({ page }) => {
  const errors = await open(page); await menu(page); await go(page, '#/einstellungen');
  await page.getByRole('tab', { name: 'Ton' }).click();
  const before = await levels(page), channels = { Musik: null, Oberfläche: 'ui', Kampf: 'combat', Spezialeffekte: 'special', Umgebung: 'ambience', Stimmen: 'voice' } as const;
  for (const [label, way] of Object.entries(channels)) {
    const slider = page.getByRole('slider', { name: label, exact: true }); await slider.focus(); await page.keyboard.press('Home');
    if (way) await expect.poll(async () => (await levels(page))[way], { message: label }).toBeLessThan(0.001);
    for (const other of Object.values(channels)) if (other && other !== way && !Object.keys(channels).slice(0, Object.keys(channels).indexOf(label)).some((l) => channels[l as keyof typeof channels] === other)) expect((await levels(page))[other], `${label} leaves ${other} alone`).toBeCloseTo(before[other], 3);
  }
  const master = before.master; expect(master).toBeGreaterThan(0);
  const turn = (to: 'An' | 'Aus') => page.getByRole('group', { name: 'Ton', exact: true }).getByRole('button', { name: to, exact: true }).click(); await turn('Aus');
  await expect.poll(async () => (await levels(page)).master).toBeLessThan(0.001);
  const kept = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)!).audio, SETTINGS_KEY);
  await expect.poll(kept).toMatchObject({ muted: true, master: 0.2, music: 0, ui: 0, combat: 0, special: 0, ambience: 0, voice: 0 });
  await page.reload(); await go(page, '#/menue'); await page.keyboard.press('Tab');
  await expect.poll(async () => (await sound(page)).ready).toBe(true); expect((await sound(page)).volumes).toMatchObject({ muted: true, combat: 0 }); expect((await levels(page)).master).toBeLessThan(0.001);
  await go(page, '#/einstellungen'); await page.getByRole('tab', { name: 'Ton' }).click(); await turn('An');
  await expect.poll(async () => (await levels(page)).master).toBeCloseTo(master, 2);
  expect(errors).toEqual([]);
});

test('sound: moving, choosing, confirming, going back and choosing people and places all answer', async ({ page }) => {
  const heard = files(page), errors = await open(page); await menu(page); await note(page);
  await page.keyboard.press('ArrowRight'); await expect.poll(() => played(page)).toContain('uiMove');
  await page.getByTestId('menu').locator('.menu-row').first().click(); await expect(page.getByText('Einzeldebatte')).toBeVisible(); expect(await played(page)).toEqual(expect.arrayContaining(['uiPage']));
  await page.getByText('Einzeldebatte').click(); await page.locator('[data-char=habeck]').click(); await page.getByTestId('confirm').click();
  await page.locator('[data-char=scholz]').click(); await page.getByTestId('confirm').click(); expect(await played(page)).toEqual(expect.arrayContaining(['uiLock']));
  await page.locator('[data-arena=tvstudio]').click(); expect(await played(page)).toContain('uiArena');
  await page.keyboard.press('Escape'); await expect.poll(() => played(page)).toContain('uiBack');
  expect(heard.missing).toEqual([]); expect(errors).toEqual([]);
});

test('sound: every blow, block, technique, fall and end of a fight is heard, and three fights leave nothing behind', async ({ page }) => {
  test.setTimeout(600_000);
  const count = await nodes(page), heard = files(page), errors = await open(page); await menu(page); await note(page);
  await page.getByTestId('menu').locator('.menu-row').first().click(); await page.getByText('Einzeldebatte').click();
  await page.locator('[data-char=habeck]').click(); await page.getByTestId('confirm').click(); await page.locator('[data-char=scholz]').click(); await page.getByTestId('confirm').click();
  await page.locator('[data-arena=tvstudio]').click(); await page.getByTestId('confirm-arena').click(); await live(page); await ready(page);
  await expect.poll(async () => (await sound(page)).music).toBe('studio'); /* the room comes from a file of its own */ await expect.poll(() => sound(page)).toMatchObject({ ready: true, ambience: 'studio' });
  const all = new Set<string>(), act = async (keys: string[], hold = 60) => { await ready(page, 0.9); for (const k of keys) await page.keyboard.down(k); await page.waitForTimeout(hold); for (const k of keys) await page.keyboard.up(k); await page.waitForTimeout(1100); for (const id of await played(page)) all.add(id); expect((await sound(page)).voices).toBeLessThanOrEqual(18); };
  for (const k of ['KeyJ', 'KeyK', 'KeyU', 'KeyI', 'KeyO', 'KeyP', 'Space']) await act([k]);
  await act(['KeyD', 'KeyJ']); await act(['KeyS', 'KeyK']); await act(['KeyS', 'KeyU']); await act(['KeyD', 'KeyO']); await act(['KeyS', 'KeyO']);
  // whoever is still in the middle of another move does not hear the key
  await expect(async () => {
    await page.evaluate(() => { (window as unknown as { __fight: { state: { f: { energy: number }[] } } }).__fight.state.f[0].energy = 100; });
    await act(['KeyE'], 150); expect([...all]).toContain('ultimate');
  }).toPass({ timeout: 40_000 });
  await page.waitForTimeout(3000); for (const id of await played(page)) all.add(id);
  // the partner blocks; on a slow computer a blow may need more than one try, like the ultimate above
  await expect(async () => {
    await ready(page, 0.9); await page.evaluate(() => { (window as unknown as { __fight: { dummy: string } }).__fight.dummy = 'block'; });
    for (const k of ['KeyJ', 'KeyK']) { await page.keyboard.press(k, { delay: 60 }); await page.waitForTimeout(900); } for (const id of await played(page)) all.add(id);
    expect([...all].some((x) => /^block/.test(x))).toBe(true);
  }).toPass({ timeout: 60_000 });
  console.log('[sound]', [...all].sort().join(' '));
  expect([...all].some((x) => /^hit(Light|Heavy)$/.test(x))).toBe(true); expect([...all].some((x) => /^hitKick/.test(x))).toBe(true); expect([...all].some((x) => /^block/.test(x))).toBe(true);
  expect([...all].some((x) => /^whiffKick$|^whoosh/.test(x))).toBe(true); expect([...all].some((x) => /^habeck:cast/.test(x))).toBe(true); expect([...all]).toEqual(expect.arrayContaining(['ultimate', 'habeck:ult', 'knockdown']));
  await wound(page, 1, 0.1); await finish(page, 0); await expect.poll(async () => (await played(page)).join(' '), { timeout: 60_000 }).toContain('ko');
  const sizes: number[] = [], takes: number[] = [];
  for (let i = 0; i < 3; i++) {
    await expect(page.getByTestId('results')).toBeVisible({ timeout: 90_000 }); await page.waitForTimeout(5000);
    sizes.push(await count()); takes.push((await sound(page)).takes);
    if (i === 2) break;
    await page.getByTestId('rematch').click(); await live(page); await ready(page); await finishAtOnce(page, 0);
  }
  console.log('[sound] nodes after each fight', sizes, 'takes', takes);
  expect(sizes[2]).toBeLessThan(sizes[0] * 1.15 + 20); expect(takes[2]).toBeLessThanOrEqual(takes[0] + 4);
  expect(heard.missing).toEqual([]); expect(errors).toEqual([]);
});

test('sound: Berlin sounds like where one is, and the music opens and closes with it', async ({ page }) => {
  test.setTimeout(420_000);
  // Potsdamer Platz is repaired, Alexanderplatz is still dark
  const light = Object.fromEntries(Object.keys((DISTRICTS as Record<string, { spots: object }>).potsdamer.spots).map((id) => [`potsdamer:${id}`, 1]));
  await page.addInitScript((g) => { if (!localStorage.getItem('political-kombat/guide/1')) localStorage.setItem('political-kombat/guide/1', g); }, JSON.stringify({ light }));
  const heard = files(page), errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await worldLive(page); await undrawn(page); await page.keyboard.press('KeyW');
  await expect.poll(async () => (await sound(page)).ready).toBe(true);
  type Inside = { __world: { sound: { loops: Map<string, { level: number }>; mood: Record<string, number>; shots: unknown[] } }; __audio: { intensity: number } };
  const here = () => page.evaluate(() => { const w = window as unknown as Inside, { loops, mood, shots } = w.__world.sound; return { loops: [...loops].filter(([, l]) => l.level > 0).map(([n]) => n).sort(), voices: loops.size + shots.length, mood: { ...mood }, music: w.__audio.intensity }; });
  await expect.poll(async () => (await here()).loops, { timeout: 90_000 }).toEqual(expect.arrayContaining(['rain', 'traffic', 'wind'])); await expect.poll(async () => (await sound(page)).music).toBe('berlin');
  // the wide middle of the Tiergarten, a square full of people, and a workshop quarter
  await put(page, -503, 460, 0.6); await expect.poll(async () => (await here()).mood.throng, { timeout: 60_000 }).toBeLessThan(0.2);
  await put(page, -170, 1040, 0.6); await expect.poll(async () => (await here()).loops, { timeout: 120_000 }).toContain('throng'); await expect.poll(async () => (await here()).music, { timeout: 60_000 }).toBeGreaterThan(0.7); expect((await here()).voices).toBeLessThanOrEqual(14);
  await put(page, 2447, 1946, 0.6); await expect.poll(async () => (await here()).loops, { timeout: 120_000 }).toContain('factory');
  // where nobody has repaired anything there is only the weather, however many people belong there. Whoever comes brings light and voices with them, sooner or later: that is left out here
  await put(page, 2300, -290, 0.6); await page.evaluate(() => { (window as unknown as { __world: { view: { districts: { recall(walked: object, asleep: boolean): void } } } }).__world.view.districts.recall({}, true); }); await expect.poll(async () => { const { mood, loops } = await here(); return mood.throng > 0.8 ? loops.filter((l) => !['rain', 'wind', 'leaves', 'roof'].includes(l)) : null; }, { timeout: 120_000 }).toEqual([]);
  // the memorial: rain and wind, and no music
  await put(page, -60, 560, 0.6); await expect.poll(async () => (await here()).loops.filter((l) => !['rain', 'wind', 'leaves', 'roof'].includes(l)), { timeout: 120_000 }).toEqual([]); await expect.poll(async () => (await sound(page)).music, { timeout: 30_000 }).toBe(null);
  expect(heard.missing).toEqual([]); expect(errors).toEqual([]);
});
