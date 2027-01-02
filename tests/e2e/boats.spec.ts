import { type Browser, expect, type Page, test } from '@playwright/test';
import { serve } from './economy.kit';
import { SLOW, undrawn } from './helpers';

interface Loose { kind: string; n: number; x: number; z: number }
interface W { __world: {
  seated: string | null; inside: boolean; dials: { kind: string; speed: number; car: number } | null; day: number; hail(): { kind: string; car: number } | null; jumpTo(x: number, z: number, h: number): void; rise(): void;
  mover: { x: number; y: number; z: number; vx: number; vz: number; heading: number }; camera: { yaw: number }; ground: { height(x: number, z: number): number | null };
  view: { rides: { own: Loose | null; lent: Set<Loose>; away: Map<number, { at: number[] | null }>; others(time: number, out: Loose[]): Loose[] } };
} }
const state = (page: Page) => page.evaluate(() => { const { __world: w } = window as unknown as W, r = w.view.rides, some = (o: Loose) => ({ n: o.n, x: o.x, z: o.z }); return { seated: w.seated, inside: w.inside, me: { x: w.mover.x, y: w.mover.y, z: w.mover.z, v: Math.hypot(w.mover.vx, w.mover.vz) }, own: r.own && some(r.own), lent: [...r.lent].map(some), away: [...r.away].map(([n, h]) => ({ n, at: h.at })), all: r.others(w.day, []).map(some) }; });
interface Bone { matrixWorld: { elements: number[] }; visible: boolean; parent: Bone; getObjectByName(name: string): Bone | undefined }
interface Lies { x: number; y: number; z: number; yaw: number; pitch: number; bank: number }
interface Helm { __world: { walker: { view: { group: Bone } }; post: { held: { sat: { hip: { x: number; y: number; z: number } } } | null } | null; extras: { transport?: unknown; all?: Map<number, { stood: object | null; walker: { view: { group: Bone } } | null; post: Helm['__world']['post'] }> }[]; view: { rides: { own: { lies?: Lies } | null; lent: Set<{ lies?: Lies }>; helms: { all: { used: boolean; root: Bone }[] } } } } }
/** Metres between the hips of whoever steers and their seat, the worst of some pictures; null as long as nobody is seen there. `mine`: the player, otherwise the one other player. */
const offHelm = (page: Page, mine: boolean) => page.evaluate((mine) => new Promise<number | null>((yes) => {
  const { __world: w } = window as unknown as Helm; let n = 0, worst = 0;
  const look = () => {
    const other = [...(w.extras.find((e) => e.transport)?.all?.values() ?? [])].find((o) => o.post?.held), body = mine ? w.walker.view.group : other?.walker?.view.group, hip = (mine ? w.post : other?.post)?.held?.sat.hip, bone = body?.getObjectByName('pelvis'), root = w.view.rides.helms.all.find((h) => h.used)?.root;
    if (!hip || !bone || !body!.parent.visible || !root) { yes(null); return; }
    const m = root.matrixWorld.elements, b = bone.matrixWorld.elements; worst = Math.max(worst, Math.hypot(...[0, 1, 2].map((i) => m[i] * hip.x + m[4 + i] * hip.y + m[8 + i] * hip.z + m[12 + i] - b[12 + i])));
    if (++n < 6) requestAnimationFrame(look); else yes(worst);
  }; requestAnimationFrame(look);
}), mine);
const steered = async (page: Page, mine: boolean) => { let off: number | null = null; await expect.poll(async () => (off = await offHelm(page, mine)), { timeout: 40_000 * SLOW }).not.toBeNull(); expect(off).toBeLessThan(0.05); };
/** Two cities at once, drawn by the processor on GitHub: small pictures, and more time to load. */
const SMALL = { width: 480, height: 270 }, live = (page: Page) => expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live', { timeout: 60_000 * SLOW });
const two = async (browser: Browser, page: Page) => {
  if (!process.env.PICS) await page.setViewportSize(SMALL);
  const kit = await serve(), other = await (await browser.newContext(process.env.PICS ? {} : { viewport: SMALL })).newPage(), errors = [await kit.lead(page, await kit.join('Anna')), await kit.lead(other, await kit.join('Boris'))];
  for (const p of [page, other]) { await p.goto('./?debug#/berlin'); await live(p); await undrawn(p); }
  return { kit, other, errors };
};
/** Pictures to look at: PICS is the folder. */
const pic = async (page: Page, name: string, wait = 0) => { if (!process.env.PICS) return; await page.waitForTimeout(wait); await page.screenshot({ path: `${process.env.PICS}/${name}.png` }); };
/** Writes down from now on whom this screen shows going through an open door: getting in or out. */
const tracks = async (page: Page) => {
  await page.evaluate(() => {
    const all: string[] = ((window as unknown as { __ways: string[] }).__ways = []), look = () => { const c = [...((window as unknown as { __world: { extras: { transport?: unknown; all?: Map<number, { post: { held: { door: number; climb: { out: boolean } | null } | null } | null }> }[] } }).__world.extras.find((e) => e.transport)?.all?.values() ?? [])][0]?.post?.held, now = c?.climb && c.door > 0.5 ? (c.climb.out ? 'out' : 'in') : ''; if (now && all.at(-1) !== now) all.push(now); requestAnimationFrame(look); }; look();
  });
  return () => page.evaluate(() => (window as unknown as { __ways: string[] }).__ways);
};
/** Whoever watches looks at the one that somebody else drives. */
const watch = async (page: Page) => { for (let i = 0; i < (process.env.PICS ? 12 : 1); i++) { await page.evaluate(() => { const { __world: w } = window as unknown as W, [o] = w.view.rides.lent; if (o) w.camera.yaw = Math.atan2(o.x - w.mover.x, o.z - w.mover.z); }); await page.waitForTimeout(80); } };

test('Berlin: a boat is called to the bank, driven and left there, and somebody else sees all of it', async ({ browser, page }) => {
  test.setTimeout(150_000 * SLOW); const { kit, other, errors } = await two(browser, page);
  try {
    await page.evaluate(() => (window as unknown as W).__world.jumpTo(374, -146.2, 0)); await other.evaluate(() => (window as unknown as W).__world.jumpTo(386, -152.5, 0));
    await live(other); const ways = await tracks(other);
    // with few pictures a second it has sometimes gone on before the key is heard: then the next one is called
    const near = () => page.evaluate(() => { const { __world: w } = window as unknown as W; return w.seated ?? w.hail()?.kind ?? ''; });
    await expect(async () => {
      await expect.poll(near, { timeout: 60_000 * SLOW, intervals: [100] }).toMatch(/^boat/); if (!(await state(page)).seated) await page.keyboard.press('KeyE');
      await expect.poll(async () => (await state(page)).seated, { timeout: 2000 * SLOW }).toMatch(/^boat/);
    }).toPass({ timeout: 90_000 * SLOW });
    await pic(page, '1-ufer'); await expect.poll(async () => (await state(page)).inside, { timeout: 20_000 * SLOW }).toBe(true); await pic(page, '2-an-bord', 900);
    // the other one sees them go through the open door
    await expect.poll(ways, { timeout: 20_000 * SLOW }).toEqual(['in']);
    const from = await state(page), n = from.own!.n;
    await page.keyboard.down('KeyW'); await expect.poll(async () => { const { me } = await state(page); return Math.hypot(me.x - from.me.x, me.z - from.me.z); }, { timeout: 40_000 * SLOW }).toBeGreaterThan(25); await steered(page, true); await pic(page, '3-fahrt'); await page.keyboard.up('KeyW');
    // on the other screen: once, driven by somebody, and where the driver is
    await expect.poll(async () => (await state(other)).lent.map((o) => o.n), { timeout: 10_000 * SLOW }).toEqual([n]);
    // it would glide on for a long time, out of the distance from which one sees who steers
    await page.evaluate(() => { Object.assign((window as unknown as W).__world.mover, { vx: 0, vz: 0 }); });
    await other.evaluate(() => { const { __world: w } = window as unknown as W & { __world: { river: { shore(g: object, x: number, z: number, a: number, b: number): { x: number; z: number } | null } } }, [o] = w.view.rides.lent, at = w.river.shore(w.ground, o.x + 16, o.z - 8, 0, 25); if (at) w.jumpTo(at.x, at.z, 0); });
    await live(other); await watch(other); await steered(other, false); await pic(other, '4-zuschauer');
    const seen = await state(other), here = await state(page); expect(seen.all.filter((o) => o.n === n)).toHaveLength(1); expect(Math.hypot(seen.lent[0].x - here.me.x, seen.lent[0].z - here.me.z)).toBeLessThan(12);
    expect(here.me.y).toBeCloseTo(-2.59, 0);
    // in the middle of the river nobody gets out
    await page.keyboard.press('KeyE'); const out = await state(page); if (out.seated) expect(out.inside).toBe(true);
    await page.evaluate(() => { const { __world: w } = window as unknown as W; if (w.seated) { Object.assign(w.mover, { x: 400, z: -154.6, vx: 0, vz: 0, heading: 1.1 }); } });
    if (out.seated) { await page.keyboard.press('KeyE'); await expect.poll(async () => (await state(page)).seated, { timeout: 20_000 * SLOW }).toBeNull(); expect(await ways()).toEqual(['in', 'out']); }
    const land = await state(page); expect(land.me.y).toBeGreaterThan(-2.4); await pic(page, '5-ausgestiegen', 1200);
    await expect.poll(async () => (await state(other)).away.find((h) => h.n === n)?.at?.length, { timeout: 10_000 * SLOW }).toBe(4); await expect.poll(async () => (await state(other)).lent.length).toBe(0); await pic(other, '6-liegt');
    expect(errors.flat()).toEqual([]);
  } finally { await other.close(); await kit.close(); }
});

test('Berlin: a tram is boarded at its front, driven, and goes on by itself when its driver leaves the game', async ({ browser, page }) => {
  test.setTimeout(240_000 * SLOW); const { kit, other, errors } = await two(browser, page);
  try {
    /** In front of the doors of the first tram, as it goes. */
    const board = () => page.evaluate(() => { const { __world: w } = window as unknown as W, o = w.view.rides.others(w.day, []).find((v) => v.n === 0) as Loose & { yaw: number } | undefined; if (!o) return ''; const s = Math.sin(o.yaw), c = Math.cos(o.yaw), x = o.x + s * 9 + c * 3, z = o.z + c * 9 - s * 3; Object.assign(w.mover, { x, y: w.ground.height(x, z) ?? 0, z, vx: 0, vy: 0, vz: 0, grounded: true }); return w.hail()?.kind ?? ''; });
    for (const p of [page, other]) await p.evaluate(() => { const { __world: w } = window as unknown as W, o = w.view.rides.others(w.day, []).find((v) => v.n === 0)!; w.jumpTo(o.x + 8, o.z, 0); }); for (const p of [page, other]) await live(p);
    await expect.poll(async () => { if ((await state(page)).inside) return true; if ((await board()) === 'tram') await page.keyboard.press('KeyE'); return (await state(page)).inside; }, { timeout: 60_000 * SLOW, intervals: [300] }).toBe(true);
    const from = await state(page), n = from.own!.n; await page.keyboard.down('KeyW');
    await expect.poll(async () => { const { me } = await state(page); return Math.hypot(me.x - from.me.x, me.z - from.me.z); }, { timeout: 60_000 * SLOW }).toBeGreaterThan(25); await pic(page, '7-bahn');
    // it has gone on since the other one came to it, and nobody is shown further away than 80 metres
    const { me } = await state(page); await other.evaluate(({ x, z }) => (window as unknown as W).__world.jumpTo(x + 14, z + 9, 0), me); await live(other);
    // it goes on while the other one's city comes up: whoever has been left behind is brought beside it again
    const beside = async () => { const { me } = await state(page), far = await other.evaluate(({ x, z }) => { const { __world: w } = window as unknown as W, d = Math.hypot(w.mover.x - x, w.mover.z - z); if (d > 60) w.jumpTo(x + 14, z + 9, 0); return Math.round(d); }, me); if (far > 60) console.log(`left behind by ${far} m`); return (await state(other)).lent.map((o) => o.n); };
    await expect.poll(beside, { timeout: 20_000 * SLOW, intervals: [1000] }).toEqual([n]); await watch(other); await steered(page, true); await pic(other, '8-bahn-zuschauer');
    expect((await state(other)).all.filter((o) => o.n === n)).toHaveLength(1);
    // it stops, the driver goes out through its doors and comes in again, and the other one sees both
    const ways = await tracks(other); await page.keyboard.up('KeyW');
    // on a slow machine it is late, and then the timetable drives: it is brought to a walking pace here. Whoever gets out of one that is slow stops it
    await page.evaluate(() => { const { __world: w } = window as unknown as W & { __world: { wheel: { q: { speed: number } }; getOff(): void } }; w.wheel.q.speed = 1; Object.assign(w.mover, { vx: 0.7, vz: 0.7 }); w.getOff(); }); const stands = (await state(page)).me; await other.evaluate(({ x, z }) => (window as unknown as W).__world.jumpTo(x + 14, z + 9, 0), stands); 
    // in again after a moment, before it has gone on to where there may be no room at its doors
    expect(await page.evaluate(async (n) => {
      const { __world: w } = window as unknown as W & { __world: { wheel: { comes: { walk?: object } | null } | null; board(o: object): boolean } }, end = performance.now() + 90_000; while (w.seated && performance.now() < end) await new Promise((r) => setTimeout(r, 30));
      await new Promise((r) => setTimeout(r, 700)); const o = w.view.rides.others(w.day, []).find((v) => v.n === n) as Loose & { yaw: number };
      return { in: w.board({ kind: 'tram', car: n, x: o.x, y: w.ground.height(o.x, o.z), z: o.z, yaw: o.yaw, pitch: 0, bank: 0, solid: 1, brake: 0, turn: 0, burn: 0, flies: false, pace: 0 }), walks: !!w.wheel?.comes?.walk };
    }, n)).toEqual({ in: true, walks: true });
    await expect.poll(async () => (await state(page)).inside, { timeout: 30_000 * SLOW }).toBe(true); await expect.poll(ways, { timeout: 20_000 * SLOW }).toEqual(['out', 'in']);
    await page.waitForFunction(() => !(window as unknown as { __world: { wheel: { climb?: object | null } } }).__world.wheel.climb, null, { timeout: 40_000 * SLOW }); await steered(page, true);
    expect(errors[0]).toEqual([]); await page.goto('about:blank');
    await expect.poll(async () => (await state(other)).away.find((h) => h.n === n)?.at?.length, { timeout: 20_000 * SLOW }).toBe(4);
    const a = (await state(other)).all.find((o) => o.n === n)!; await expect.poll(async () => { const b = (await state(other)).all.find((o) => o.n === n)!; return Math.hypot(b.x - a.x, b.z - a.z); }, { timeout: 40_000 * SLOW }).toBeGreaterThan(5);
    expect(errors[1]).toEqual([]);
  } finally { await other.close(); await kit.close(); }
});

interface Ride { __world: { along: boolean; mate: { climb: object | null; held: { hip: { x: number } }; host: { sits: boolean; seat: number } } | null; river: { shore(g: object, x: number, z: number, a: number, b: number): { x: number; y: number; z: number } | null }; stop(at: object): { x: number; y: number; z: number } | null } }
for (const kind of ['boat-taxi', 'tram'] as const) test(`Berlin: somebody rides along in a ${kind} of another player, on a seat of their own, and gets out again`, async ({ page }) => {
  test.setTimeout(120_000 * SLOW); const kit = await serve(), tram = kind === 'tram';
  try {
    const errors = await kit.lead(page, await kit.join('Anna')); await page.goto('./?debug#/berlin'); await live(page); await undrawn(page);
    if (!tram) await page.evaluate(() => (window as unknown as W).__world.jumpTo(400, -160, 0)); else await page.evaluate(() => { const { __world: w } = window as unknown as W, o = w.view.rides.others(w.day, []).find((v) => v.n === 0)!; return w.jumpTo(o.x + 8, o.z, 0); }); await live(page);
    // where it lies or stands, and where somebody waits for it: the tram wherever it is in front of a pavement
    const find = () => page.evaluate((tram) => { const { __world: w } = window as unknown as W & Ride, o = w.view.rides.others(w.day, []).find((v) => (tram ? v.n === 0 : (v as { kind: string }).kind === 'taxi')) as Loose & { yaw: number } | undefined; if (!o) return null; const at = tram ? { x: o.x, y: w.ground.height(o.x, o.z) ?? 0, z: o.z, yaw: o.yaw } : { x: 400, y: -2.59, z: -154.6, yaw: 1.1 }, by = tram ? w.stop(at) : w.river.shore(w.ground, at.x, at.z, 1.8, 30); if (by) Object.assign(w.mover, by, { vx: 0, vy: 0, vz: 0, grounded: true }); /* not at a church or a memorial, where nobody gets in */ return by && (!tram || w.hail()) ? { ...at, n: o.n, by } : null; }, tram);
    let spot: Awaited<ReturnType<typeof find>> = null; await expect.poll(async () => !!(spot = await find()), { timeout: 60_000 * SLOW, intervals: [500] }).toBe(true); const { x, y, z, yaw, n, by } = spot!, type = tram ? 2 : 0;
    const boris = await (await kit.join('Boris')).enter(x, z), clara = await (await kit.join('Clara')).enter(by.x, by.z), id = (boris.heard.find((m) => m.t === 'city') as unknown as { you: number }).you, seats = () => (boris.heard.filter((m) => m.t === 'with').at(-1) as { seats?: number[] } | undefined)?.seats ?? [];
    boris.say({ t: 'at', at: [x, y, z, yaw, 0, 1] }); boris.say({ t: 'hull', take: [type, n] });
    const tells = setInterval(() => { boris.say({ t: 'at', at: [x, y, z, yaw, 0, 1, 20 + type + 20 * n] }); clara.say({ t: 'at', at: [by.x, by.y, by.z, 0, 0, 1] }); }, 100);
    try {
      await expect.poll(() => { if (!seats().length) clara.say({ t: 'with', of: id }); return seats(); }, { timeout: 20_000 * SLOW }).toEqual([0]);
      const me = () => page.evaluate(() => { const { __world: w } = window as unknown as W & Ride; return { along: w.along, sits: !!w.mate?.host.sits, climbs: !!w.mate?.climb, seat: w.mate?.host.seat, right: (w.mate?.held.hip.x ?? 0) < 0, at: { x: w.mover.x, z: w.mover.z } }; });
      await expect(page.getByText('Bei Boris mitfahren')).toBeVisible({ timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE');
      await expect.poll(async () => { const s = await me(); return s.sits && !s.climbs; }, { timeout: 60_000 * SLOW }).toBe(true); expect(seats()).toEqual([0, 1]); const there = await me(); expect(there).toMatchObject({ along: true, seat: 1, right: true }); expect(Math.hypot(there.at.x - x, there.at.z - z)).toBeLessThan(0.5);
      await page.keyboard.press('KeyE'); await expect.poll(async () => (await me()).along, { timeout: 60_000 * SLOW }).toBe(false); await expect.poll(seats).toEqual([0]); const out = await me(); expect(Math.hypot(out.at.x - x, out.at.z - z)).toBeGreaterThan(2);
    } finally { clearInterval(tells); }
    boris(); clara(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});
