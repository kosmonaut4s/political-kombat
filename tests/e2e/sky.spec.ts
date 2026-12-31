import { type Browser, expect, type Page, test } from '@playwright/test';
import { serve } from './economy.kit';
import { SLOW, undrawn } from './helpers';

interface Offer { kind: string; car: number; x: number; y: number; z: number; flies: boolean }
interface Flown { kind: string; n: number; x: number; y: number; z: number; held?: object | null }
interface W { __world: {
  seated: string | null; coming: boolean; thing: { title: string } | null; dials: { speed: number } | null; hail(high: boolean): Offer | null; jumpTo(x: number, z: number, h: number): Promise<boolean>;
  mover: { x: number; y: number; z: number; vx: number; vz: number; grounded: boolean }; camera: { yaw: number; pitch: number }; ground: { height(x: number, z: number): number | null };
  view: { sky: { nearest(x: number, z: number): Offer | null; ship: { now: Flown }; taken: { own: Flown | null; lent: Set<Flown>; gone(n: number): boolean; all(): Iterable<Flown> } } };
} }
const state = (page: Page) => page.evaluate(() => { const { __world: w } = window as unknown as W, { taken, ship } = w.view.sky, some = (o: Flown) => ({ kind: o.kind, n: o.n, x: o.x, y: o.y, z: o.z, driver: !!o.held }); return { seated: w.seated, coming: w.coming, grounded: w.mover.grounded, me: { x: w.mover.x, y: w.mover.y, z: w.mover.z }, high: w.mover.y - (w.ground.height(w.mover.x, w.mover.z) ?? 0), own: taken.own && some(taken.own), all: [...taken.all()].map(some), lent: [...taken.lent].map(some), ship: some(ship.now) }; });
const pic = async (page: Page, name: string, wait = 0) => { if (!process.env.PICS) return; await page.waitForTimeout(wait); await page.screenshot({ path: `${process.env.PICS}/${name}.png` }); };
const watch = async (page: Page) => { for (let i = 0; i < (process.env.PICS ? 12 : 1); i++) { await page.evaluate(() => { const { __world: w } = window as unknown as W, [o] = w.view.sky.taken.lent; if (o) { const dx = o.x - w.mover.x, dz = o.z - w.mover.z; w.camera.yaw = Math.atan2(dx, dz) + 0.25; w.camera.pitch = Math.min(0.9, Math.atan2(o.y - w.mover.y, Math.hypot(dx, dz))); } }); await page.waitForTimeout(80); } };
/** Two cities at once, drawn by the processor on GitHub: small pictures, and more time to load. */
const SMALL = { width: 480, height: 270 }, live = (page: Page) => expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live', { timeout: 60_000 * SLOW });
const two = async (browser: Browser, page: Page) => {
  if (!process.env.PICS) await page.setViewportSize(SMALL);
  const kit = await serve(), other = await (await browser.newContext(process.env.PICS ? {} : { viewport: SMALL })).newPage(), errors = [await kit.lead(page, await kit.join('Anna')), await kit.lead(other, await kit.join('Boris'))];
  for (const p of [page, other]) { await p.goto('./?debug#/berlin'); await live(p); await undrawn(p); }
  return { kit, other, errors };
};
/** Stands below one of that kind, where it can come down, and gets in: the key is pressed in the very picture in which the button names it, or with few pictures a second another one has taken its place. */
const NAMES: Record<string, string> = { 'sky-car': 'Schwebewagen', 'sky-parcel': 'Paketdrohne', 'sky-ship': 'Luftschiff' };
const call = async (page: Page, kind: string) => {
  const below = () => page.evaluate(([kind, name]) => {
    const { __world: w } = window as unknown as W; if (w.seated) return w.seated; if (w.thing?.title.includes(name)) { for (const t of ['keydown', 'keyup']) dispatchEvent(new KeyboardEvent(t, { code: 'KeyE', key: 'e', cancelable: true })); return 'ready'; }
    // a little beside the way of the traffic below, below the next one of the sky
    const t = kind === 'sky-ship' ? w.view.sky.ship.now : w.view.sky.nearest(w.mover.x, w.mover.z); if (kind === 'sky-ship' && t) { w.mover.x = t.x; w.mover.z = t.z; w.mover.y = w.ground.height(t.x, t.z) ?? 0; } return '';
  }, [kind, NAMES[kind]] as const);
  // with few pictures a second it has often flown on before the key is heard: then once more for the next one
  await expect(async () => {
    // when it had flown on somebody who was standing there may have been spoken to instead
    if (await page.getByRole('dialog').isVisible()) await page.keyboard.press('Escape');
    await expect.poll(below, { timeout: 20_000 * SLOW, intervals: [60] }).toMatch(/^(ready|sky-)/);
    await expect.poll(async () => (await state(page)).seated, { timeout: 2000 * SLOW }).toBe(kind);
  }).toPass({ timeout: 60_000 * SLOW });
};

for (const [kind, x, z, name] of [['sky-car', 700, 243, 'wagen'], ['sky-parcel', -258, 85, 'drohne'], ['sky-ship', -800, 380, 'schiff']] as const) test(`Berlin: ${kind} is called, flown and left, and somebody else sees it`, async ({ browser, page }) => {
  test.setTimeout(170_000 * SLOW); const { kit, other, errors } = await two(browser, page);
  try {
    for (const [p, dx] of [[page, 0], [other, 14]] as const) { await p.evaluate(([x, z]) => (window as unknown as W).__world.jumpTo(x, z, 1.6), [x + dx, z] as const); await live(p); }
    await call(page, kind); await pic(page, `${name}-1-kommt`, 700); await expect.poll(async () => (await state(page)).coming, { timeout: 20_000 * SLOW }).toBe(false); await pic(page, `${name}-2-drin`, 900);
    const n = (await state(page)).own!.n, ground = kind === 'sky-ship' ? 0 : 12; await page.keyboard.down('Space'); await expect.poll(async () => (await state(page)).high, { timeout: 40_000 * SLOW }).toBeGreaterThan(kind === 'sky-ship' ? 150 : ground); await page.keyboard.up('Space');
    const from = await state(page); await page.keyboard.down('KeyW'); await expect.poll(async () => { const { me } = await state(page); return Math.hypot(me.x - from.me.x, me.z - from.me.z); }, { timeout: 40_000 * SLOW }).toBeGreaterThan(20); await pic(page, `${name}-3-fliegt`); await page.keyboard.up('KeyW');
    await expect.poll(async () => (await state(other)).lent.map((o) => o.n), { timeout: 10_000 * SLOW }).toEqual([n]); await page.waitForTimeout(1500);
    if (process.env.PICS) { await other.evaluate(() => { const { __world: w } = window as unknown as W, [o] = w.view.sky.taken.lent; return o.y > 100 ? w.jumpTo(-258, 85, 0) : w.jumpTo(o.x - 24, o.z + 2, 0); }); await live(other); } await watch(other); await pic(other, `${name}-4-zuschauer`);
    const seen = await state(other), here = await state(page); expect(seen.all.filter((o) => o.n === n)).toHaveLength(1); expect(Math.abs(seen.lent[0].y - here.me.y)).toBeLessThan(3);
    // it still rolls out, and the others are shown it a moment late: once it hangs still both have to be at the same place
    await expect.poll(async () => { const [{ lent: [o] }, { me }] = await Promise.all([state(other), state(page)]); return o ? Math.hypot(o.x - me.x, o.z - me.z) : Infinity; }, { timeout: 15_000 * SLOW }).toBeLessThan(12);
    // whoever flies a hover car or the airship is to be seen in it, by themselves and by others
    if (kind !== 'sky-parcel') expect(here.own!.driver).toBe(true);
    // the airship is so high that nobody below sees who steers it
    if (kind === 'sky-car') await expect.poll(async () => (await state(other)).lent[0]?.driver, { timeout: 10_000 * SLOW }).toBe(true);
    // out of it up there: the way down is a gentle one, and it is back in the sky
    await page.keyboard.press('KeyE'); await expect.poll(async () => (await state(page)).seated).toBeNull(); await pic(page, `${name}-5-schwebt`, 900);
    await expect.poll(async () => { const s = await state(page); return s.grounded && s.high < 3; }, { timeout: 30_000 * SLOW }).toBe(true); await expect.poll(async () => (await state(other)).lent.length, { timeout: 10_000 * SLOW }).toBe(0); expect((await state(other)).all).toEqual([]);
    if (kind === 'sky-car') {
      // once more, and out of it on the ground: there it stays for everybody
      await call(page, kind); await expect.poll(async () => (await state(page)).coming, { timeout: 20_000 * SLOW }).toBe(false); await page.keyboard.press('KeyE'); await expect.poll(async () => (await state(page)).seated).toBeNull();
      await expect.poll(async () => (await state(other)).all.length, { timeout: 10_000 * SLOW }).toBe(1); await pic(page, `${name}-6-steht`, 900);
    }
    expect(errors.flat()).toEqual([]);
  } finally { await other.close(); await kit.close(); }
});

interface Ride { __world: { along: boolean; mover: { x: number; y: number; z: number; grounded: boolean }; mate: { climb: object | null; host: { sits: boolean } } | null; view: { sky: { traffic: { flyers: { kind: number }[] }; taken: { lent: Set<{ held?: object | null; mine?: boolean; gate?: number }> } } } } }
test('Berlin: somebody gets in beside whoever has a hover car, flies along and is set down gently up there', async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(303, 286), seats = () => (boris.heard.filter((m) => m.t === 'with').at(-1)?.all ?? []).length;
    await page.goto('./?debug#/berlin'); await live(page); await undrawn(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(300, 286, 1.6));
    const [y, n] = await page.evaluate(() => { const { __world: w } = window as unknown as W & Ride; return [w.ground.height(303, 286)!, w.view.sky.traffic.flyers.findIndex((f) => f.kind === 0)]; }), ride = 23 + 20 * n;
    boris.say({ t: 'at', at: [303, y, 286, 0, 0, 1] }); boris.say({ t: 'hull', take: [3, n] }); let rises = 0;
    const tells = setInterval(() => { const h = rises && Math.min(32, ((Date.now() - rises) / 1000) * 5); boris.say({ t: 'at', at: [303, y + h, 286, 0, 0, rises ? 0 : 1, ride] }); }, 100);
    try {
      const me = () => page.evaluate(() => { const { __world: w } = window as unknown as Ride, [o] = w.view.sky.taken.lent; return { along: w.along, sits: !!w.mate?.host.sits, climbs: !!w.mate?.climb, y: w.mover.y, grounded: w.mover.grounded, driver: !!o?.held, mine: !!o?.mine }; });
      await expect(page.getByText('Bei Boris mitfahren')).toBeVisible({ timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE');
      await expect.poll(async () => { const s = await me(); return s.sits && !s.climbs; }, { timeout: 40_000 * SLOW }).toBe(true); expect(seats()).toBe(1); await pic(page, 'mitflug-1-sitzt', 500);
      rises = Date.now(); await expect.poll(async () => (await me()).y - y, { timeout: 30_000 * SLOW }).toBeGreaterThan(25); expect(await me()).toMatchObject({ along: true, sits: true, climbs: false, driver: true, mine: true }); await pic(page, 'mitflug-2-oben', 300);
      await page.keyboard.press('KeyE'); await expect.poll(async () => (await me()).along).toBe(false); const high = (await me()).y; expect(high - y).toBeGreaterThan(10); await pic(page, 'mitflug-3-schwebt', 700);
      await expect.poll(async () => { const s = await me(); return s.grounded && s.y - y < 2; }, { timeout: 30_000 * SLOW }).toBe(true); await expect.poll(seats).toBe(0);
    } finally { clearInterval(tells); }
    boris(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});
test('Berlin: the light of an airship that somebody flies takes the player up to a free seat in its lounge, and lets them down again', async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(303, 286), clara = await (await kit.join('Clara')).enter(303, 286);
    const seats = () => { const m = boris.heard.filter((m) => m.t === 'with').at(-1) as { seats?: number[] } | undefined; return m?.seats ?? []; }, id = (boris.heard.find((m) => m.t === 'city') as unknown as { you: number }).you;
    await page.goto('./?debug#/berlin'); await live(page); await undrawn(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(297, 286, 1.6));
    const y = await page.evaluate(() => (window as unknown as W).__world.ground.height(303, 286)!), up = y + 55; boris.say({ t: 'at', at: [303, y, 286, 0, 0, 1] }); boris.say({ t: 'hull', take: [5, 0] });
    const tells = setInterval(() => { boris.say({ t: 'at', at: [303, up, 286, 0, 0, 0, 25] }); clara.say({ t: 'at', at: [303, up, 286, 0, 0, 1] }); }, 100);
    try {
      await expect.poll(() => { if (!seats().length) clara.say({ t: 'with', of: id }); return seats(); }, { timeout: 20_000 * SLOW }).toEqual([0]);
      const me = () => page.evaluate(() => { const { __world: w } = window as unknown as Ride & { __world: { mate: { host: { seat: number } } | null; camera: { perspective: string } } }, [o] = w.view.sky.taken.lent as unknown as { held?: object; beam?: object }[]; return { along: w.along, sits: !!w.mate?.host.sits, seat: w.mate?.host.seat, view: w.camera.perspective, y: w.mover.y, grounded: w.mover.grounded, driver: !!o?.held, light: !!o?.beam }; });
      await expect(page.getByText('Zu Boris ins Luftschiff')).toBeVisible({ timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE'); await expect.poll(async () => (await me()).light, { timeout: 20_000 * SLOW }).toBe(true);
      await expect.poll(async () => (await me()).sits, { timeout: 40_000 * SLOW }).toBe(true); expect(seats()).toEqual([0, 1]); const there = await me(); expect(there).toMatchObject({ along: true, seat: 1, view: 'first', driver: true }); expect(there.y).toBeCloseTo(up, 0);
      await page.keyboard.press('KeyE'); await expect.poll(async () => (await me()).along).toBe(false); expect(await me()).toMatchObject({ view: 'third' });
      await expect.poll(async () => { const s = await me(); return s.grounded && s.y - y < 2; }, { timeout: 40_000 * SLOW }).toBe(true); await expect.poll(seats).toEqual([0]);
    } finally { clearInterval(tells); }
    boris(); clara(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});
