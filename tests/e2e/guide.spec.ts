import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, worldLive as ready } from './helpers';

interface Bot { x: number; z: number; there: boolean }
interface W { __world: { ground: unknown; mover: { x: number; z: number; heading: number }; camera: { yaw: number }; view: { life: { taxi: { phase: string; x: number; z: number; update(dt: number, ground: unknown, mover: unknown): void }; robots: { all: Bot[]; lead: { who: Bot } | null; talk(b: Bot): void } } } } }
const berlin = (page: Page) => open(page, {}, { path: '#/berlin', shows: 'world' });
/** Next to a robot that waits, as soon as one is there. */
const meet = async (page: Page) => {
  const some = () => page.evaluate(() => (window as unknown as W).__world.view.life.robots.all.some((b) => b.there));
  await expect.poll(some, { timeout: 60_000 * SLOW }).toBe(true);
  await page.evaluate(() => { const w = (window as unknown as W).__world, { robots } = w.view.life, b = robots.all.find((e) => e.there)!; robots.talk(b); Object.assign(w.mover, { x: b.x + 1.2, z: b.z + 0.5 }); });
  await expect(page.getByTestId('world-use')).toContainText(/Roboter fragen/i); await page.keyboard.press('KeyE'); await expect(page.getByTestId('guide')).toBeVisible();
};
/** What the taxi does now. Five seconds of its way go by with every question, without a picture for each: a browser without a graphics card would need minutes for them. */
const phase = (page: Page) => page.evaluate(() => { const w = (window as unknown as W).__world, { taxi } = w.view.life, was = taxi.phase; for (let i = 0; i < 100 && was !== 'wait' && taxi.phase === was; i++) taxi.update(0.05, w.ground, w.mover); return taxi.phase; });

test('guide: a robot gives tips, fills up energy and leads the way, for credits', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  await page.addInitScript(() => { if (!localStorage.getItem('political-kombat/energy/1')) localStorage.setItem('political-kombat/energy/1', JSON.stringify({ energy: 4, at: Date.now() })); });
  const errors = await berlin(page), credits = page.getByTestId('world-credits'), energy = page.getByTestId('world-energy'); await ready(page);
  await expect(credits).toContainText('100'); expect(Number(await energy.getAttribute('data-energy'))).toBeLessThan(10);
  await meet(page); const said = page.getByTestId('guide-said'), first = await said.innerText();
  await page.getByTestId('guide-tip').click(); await expect(said).not.toHaveText(first);
  await page.getByTestId('guide-energy').click(); await expect(energy).toHaveAttribute('data-energy', '100'); await expect(page.getByTestId('guide-energy')).toBeDisabled();
  await page.getByTestId('guide-rival').click(); await expect(page.getByTestId('guide')).toBeHidden(); await expect(page.getByTestId('guide-way')).toBeVisible({ timeout: 30_000 * SLOW });
  await expect(credits).toContainText('55');
  expect(errors).toEqual([]);
});

test('guide: a job from a robot is done by reaching its goal, brings credits, and may be given up', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  const errors = await berlin(page), credits = page.getByTestId('world-credits'), job = page.getByTestId('job'); await ready(page);
  await meet(page); await expect(page.getByTestId('guide-job')).toContainText('Eilpost'); await page.getByTestId('guide-job').click(); await expect(job).toHaveAttribute('data-left', '1');
  await page.evaluate(() => { const w = (window as unknown as { __world: { mover: object; extras: { job?: { left: { x: number; z: number }[] } }[] } }).__world; Object.assign(w.mover, w.extras.find((e) => e.job)!.job!.left[0]); });
  await expect(job).toHaveCount(0, { timeout: 30_000 * SLOW }); await expect(credits).toContainText('130');
  await meet(page); await expect(page.getByTestId('guide-job')).toContainText('Amtsrallye'); await page.getByTestId('guide-job').click(); await expect(job).toBeVisible({ timeout: 30_000 * SLOW }); // another kind where there is no room for a race
  await meet(page); await page.getByTestId('guide-job').click(); await expect(job).toHaveCount(0); await expect(credits).toContainText('130');
  expect(errors).toEqual([]);
});

test('guide: a robot becomes a taxi and flies to a place that is chosen on the map', async ({ page }) => {
  test.setTimeout(200_000 * SLOW);
  const errors = await berlin(page), credits = page.getByTestId('world-credits'); await ready(page); await meet(page);
  await page.getByTestId('guide-taxi').click(); await expect.poll(() => phase(page), { timeout: 60_000 * SLOW }).toBe('wait');
  // nothing is paid before it flies
  await expect(credits).toContainText('100');
  await page.evaluate(() => { const { mover: m, view: { life: { taxi: t } } } = (window as unknown as W).__world, a = Math.atan2(m.x - t.x, m.z - t.z); Object.assign(m, { x: t.x + Math.sin(a) * 3.6, z: t.z + Math.cos(a) * 3.6 }); });
  await expect(page.getByTestId('world-use')).toContainText(/Ins Taxi steigen/i); await page.keyboard.press('KeyE');
  const map = page.getByTestId('world-map'); await expect(map).toHaveAttribute('data-ready', 'true', { timeout: 60_000 * SLOW }); await expect(page.getByTestId('map-go')).toBeHidden();
  const box = (await map.boundingBox())!; await page.mouse.click(box.x + box.width * 0.6, box.y + box.height * 0.62); await expect(page.getByTestId('map-goal')).toBeVisible();
  const from = await page.evaluate(() => { const { x, z } = (window as unknown as W).__world.mover; return { x, z }; });
  // E in the same moment, before the next picture: the map stays closed and it hurries
  await page.evaluate(() => { (document.querySelector('[data-testid=map-go]') as HTMLElement).click(); dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyE' })); dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyE' })); });
  await expect(map).toBeHidden(); await expect(credits).toContainText('60'); await expect.poll(() => phase(page), { timeout: 90_000 * SLOW }).toMatch(/back|none/);
  const to = await page.evaluate(() => { const { x, z } = (window as unknown as W).__world.mover; return { x, z }; }); expect(Math.hypot(to.x - from.x, to.z - from.z)).toBeGreaterThan(25);
  // and it can be asked again
  await expect.poll(() => phase(page), { timeout: 60_000 * SLOW }).toBe('none');
  expect(errors).toEqual([]);
});

test('Berlin: Escape opens the settings, not the main menu, and from there one goes on or leaves', async ({ page }) => {
  test.slow();
  const errors = await berlin(page), sheet = page.getByTestId('world-menu'), at = () => page.evaluate(() => { const { x, z } = (window as unknown as W).__world.mover; return [x, z]; }); await ready(page);
  await page.keyboard.press('Escape'); await expect(sheet).toBeVisible(); await expect(page.getByTestId('menu')).toHaveCount(0);
  // nobody walks behind it, and a setting can be changed
  const from = await at(); await page.keyboard.down('KeyW'); await page.waitForTimeout(400); await page.keyboard.up('KeyW'); expect(await at()).toEqual(from);
  await page.getByRole('tab', { name: 'Ton' }).click(); await expect(page.getByText('Gesamt', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape'); await expect(sheet).toHaveCount(0); await expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live');
  await page.keyboard.down('KeyW'); await expect.poll(async () => { const [x, z] = await at(); return Math.hypot(x - from[0], z - from[1]); }, { timeout: 30_000 * SLOW }).toBeGreaterThan(0.5); await page.keyboard.up('KeyW');
  await page.keyboard.press('Escape'); await page.getByTestId('world-stay').click(); await expect(sheet).toHaveCount(0);
  await page.keyboard.press('Escape'); await page.getByTestId('world-leave').click(); await expect(page.getByTestId('menu')).toBeVisible();
  expect(errors).toEqual([]);
});
test('Berlin: whoever is hit in the street hits back or runs, at once and without a question', async ({ page }) => {
  test.slow();
  interface P { x: number; y: number; z: number; own: number; there: number; guest: number; role: string }
  interface B { __world: { mover: { x: number; y: number; z: number; heading: number }; brawl: { hp: number; crowd: { people: P[] }; host: { shows(p: P): boolean } } }; __hit: P }
  const errors = await berlin(page); await ready(page);
  await expect.poll(() => page.evaluate(() => { const { crowd, host } = (window as unknown as B).__world.brawl; return crowd.people.some((p) => p.there > 0.9 && p.guest < 0 && host.shows(p)); }), { timeout: 60_000 * SLOW }).toBe(true);
  await page.evaluate(() => { const w = window as unknown as B, { mover: m, brawl } = w.__world, p = w.__hit = brawl.crowd.people.filter((e) => e.there > 0.9 && e.guest < 0 && brawl.host.shows(e)).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0]; Object.assign(m, { x: p.x + 1.1, y: p.y, z: p.z, heading: -Math.PI / 2 }); });
  await page.keyboard.press('KeyF');
  await expect.poll(() => page.evaluate(() => (window as unknown as B).__hit.role), { timeout: 20_000 * SLOW }).toMatch(/brawl|panic|down/);
  await expect(page.getByTestId('brawl')).toBeVisible(); await expect(page.getByTestId(/^challenge/)).toHaveCount(0); await expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live');
  expect(errors).toEqual([]);
});

test('guide: the robots that work are asked with E, do what they are asked to, and give a stamp each', async ({ page }) => {
  test.setTimeout(180_000 * SLOW);
  interface At { x: number; z: number; there: boolean; held: boolean; act: number; yaw: number; round: { trade: string } }
  const errors = await berlin(page); await ready(page); const said = page.getByTestId('worker-said'), stamps = page.getByTestId('worker-stamps');
  const ask = async (trade: string) => {
    const find = `window.__world.view.life.workers.all.find((w) => w.round.trade === '${trade}')`, spot = await page.evaluate<At>(`(({ x, z }) => ({ x, z }))(${find})`);
    await page.evaluate(({ x, z }) => (window as unknown as { __world: { jumpTo(x: number, z: number, h: number): Promise<boolean> } }).__world.jumpTo(x + 2, z + 2, 0), spot); await expect.poll(() => page.evaluate(`${find}.there`), { timeout: 60_000 * SLOW }).toBe(true);
    // it goes on while nobody talks to it, so whoever wants something walks beside it
    await expect(async () => { await page.evaluate(`{ const w = ${find}; Object.assign(window.__world.mover, { x: w.x + Math.cos(w.yaw) * 1.6, z: w.z - Math.sin(w.yaw) * 1.6 }); }`); await expect(page.getByTestId('world-use')).toContainText(/ansprechen/i, { timeout: 2000 }); await page.keyboard.press('KeyE'); await expect(page.getByTestId('worker')).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 60_000 * SLOW });
    expect(await page.evaluate(`${find}.held`)).toBe(true); return find;
  };
  const vote = await ask('vote'); await page.getByTestId('worker-yes').click(); await expect(said).toContainText(/Ergebnis: \d+ % gegen \d+ %/); await expect(stamps).toHaveAttribute('data-stamps', '1'); expect(await page.evaluate(`${vote}.act`)).toBe(1);
  await page.getByTestId('worker-close').click(); await expect(page.getByTestId('worker')).toBeHidden(); expect(await page.evaluate(`${vote}.held`)).toBe(false); await expect(page.getByTestId('world-credits')).toContainText('100');
  await ask('office'); await expect(page.getByTestId('worker-slip')).toBeDisabled(); await page.getByTestId('worker-number').click(); await expect(said).toContainText(/Deine Nummer ist die \d{3}/); await expect(page.getByTestId('worker-number')).toBeDisabled();
  await page.getByTestId('worker-form2').click({ timeout: 40_000 }); await expect(said).toContainText('Genehmigt'); await expect(stamps).toHaveAttribute('data-stamps', '2');
  expect(errors).toEqual([]);
});
test('guide: a drone port lends a camera to steer, brings a gift, calls the press and draws a picture of light', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  const errors = await berlin(page); await ready(page); const said = page.getByTestId('port-said'), drones = 'window.__world.view.life.drones', p = await page.evaluate<{ x: number; z: number; yaw: number }>(`${drones}.ports[0]`), at = { x: p.x + Math.sin(p.yaw) * 3.2, z: p.z + Math.cos(p.yaw) * 3.2 };
  await page.evaluate(({ x, z }) => (window as unknown as { __world: { jumpTo(x: number, z: number, h: number): Promise<boolean> } }).__world.jumpTo(x, z, 0), at);
  const desk = () => expect(async () => { await page.evaluate(`Object.assign(window.__world.mover, ${JSON.stringify(at)})`); await expect(page.getByTestId('world-use')).toContainText('Drohnenport benutzen', { timeout: 2000, ignoreCase: true }); await page.keyboard.press('KeyE'); await expect(page.getByTestId('port')).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 60_000 * SLOW });  // the drone with the camera: they steer it, it reads what is on the roof, and it comes back when it is called
  await desk(); await page.getByTestId('port-film').click(); await expect(page.getByTestId('scout')).toBeVisible(); await expect(page.getByTestId('port')).toBeHidden(); const scout = 'window.__world.scout'; await page.waitForFunction(`${scout}?.phase === 'flies' && ${scout}.roof`, null, { timeout: 30_000 * SLOW });
  const stood = await page.evaluate<number[]>('[window.__world.mover.x, window.__world.mover.z]'); await page.keyboard.down('KeyW'); await page.waitForFunction(`${scout}.away > 4`, null, { timeout: 30_000 * SLOW }); await page.keyboard.up('KeyW'); expect(await page.evaluate<number[]>('[window.__world.mover.x, window.__world.mover.z]')).toEqual(stood);
  await expect(async () => { await page.evaluate(`{ const w = window.__world, { m, roof: r } = w.scout; Object.assign(m, { x: r.x - 15, z: r.z, y: r.y + 16, vx: 0, vz: 0 }); w.camera.yaw = Math.PI / 2; w.camera.pitch = -0.77; }`); await expect(page.getByTestId('scout-note')).toContainText(/Dachnotiz 1 von 12/i, { timeout: 2500 }); }).toPass({ timeout: 40_000 * SLOW });
  expect(await page.evaluate(() => localStorage.getItem('political-kombat/guide/1'))).toContain('notiz-tor'); await page.keyboard.press('KeyE'); await expect(page.getByTestId('scout')).toBeHidden(); await page.waitForFunction(`!${scout}`, null, { timeout: 30_000 * SLOW });
  await desk(); await expect(page.getByTestId('port-notes')).toContainText('1 von 12');
  // a browser that draws without a graphics card would wait for minutes until they have come and gone
  const later = (what: 'age' | 'open', seconds: number) => page.evaluate(`${drones}.jobs.get(0).${what} += ${seconds}`);
  await page.getByTestId('port-order').click(); await expect(said).toHaveAttribute('data-state', 'comes'); await expect(page.getByTestId('port-order')).toBeDisabled(); await later('age', 9);
  await page.getByTestId('port-open').click({ timeout: 60_000 * SLOW }); await expect(said).toHaveAttribute('data-state', 'open'); await expect(page.getByTestId('port-gifts')).toHaveAttribute('data-gifts', '1'); expect(await page.evaluate(() => localStorage.getItem('political-kombat/guide/1'))).toContain('geschenk-'); await later('open', 30);
  // the press comes to the same desk, and makes something of its own of what one says
  await page.getByTestId('port-press').click({ timeout: 60_000 * SLOW }); await expect(said).toHaveAttribute('data-state', 'press'); await later('age', 4); await page.getByTestId('port-say-1').click({ timeout: 60_000 * SLOW }); await expect(page.getByTestId('port-headline')).toHaveText('ALLES LÄUFT EXAKT NACH PLAN'); await later('open', 30);
  // and a swarm draws a picture of light over the square
  await page.getByTestId('port-light').click({ timeout: 60_000 * SLOW }); await page.getByTestId('port-light-0').click(); await expect(said).toHaveAttribute('data-state', 'light'); await page.waitForFunction('window.__world.view.life.flies.picture.mesh.visible', null, { timeout: 40_000 * SLOW });
  await page.getByTestId('port-close').click(); await expect(page.getByTestId('port')).toBeHidden(); await expect(page.getByTestId('world-credits')).toContainText('100'); expect(errors).toEqual([]);
});
