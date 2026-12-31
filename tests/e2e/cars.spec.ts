import { expect, type Page, test } from '@playwright/test';
import { serve } from './economy.kit';
import { SLOW, worldLive } from './helpers';

interface Offer { kind: string; car: number; x: number; z: number; flies: boolean }
interface W { __world: {
  seated: string | null; inside: boolean; dials: { kind: string; speed: number; car: number } | null; hail(): Offer | null; board(o: Offer): boolean; jumpTo(x: number, z: number, h: number): void;
  mover: { x: number; y: number; z: number; vx: number; vz: number }; ground: { height(x: number, z: number): number | null };
  view: { cars: { taken: { parked(): Iterable<Offer> }; traffic: { gone: Uint8Array; spot(c: number, out: number[]): boolean; yaw: Float32Array } | null } };
} }
const state = (page: Page) => page.evaluate(() => {
  const { __world: w } = window as unknown as W, { taken, traffic } = w.view.cars, some = (o: Offer) => ({ kind: o.kind, car: o.car, x: o.x, z: o.z });
  return { seated: w.seated, inside: w.inside, me: { x: w.mover.x, z: w.mover.z, v: Math.hypot(w.mover.vx, w.mover.vz) }, parked: [...taken.parked()].map(some), gone: traffic ? [...traffic.gone.keys()].filter((c) => traffic.gone[c]) : [] };
});

/** The way of the traffic so far is made up for in small pieces, one in each picture: without a graphics card that would take minutes, and until then there are no cars at all. */
const hasten = () => {
  const cars = (window as unknown as W).__world.view.cars as unknown as { prepare(f: object): unknown }, old = cars.prepare.bind(cars);
  cars.prepare = (f) => { const until = performance.now() + 500; let r = old(f); while (!r && performance.now() < until) r = old({ ...f, dt: 0 }); return r; };
};
/** All cars of the traffic begin anew every 896 seconds, see ERA in Cars.ts, and none is missing any more then. A test that counts the missing ones waits for that first. */
const settled = async () => { const left = 896 - (Date.now() / 1000) % 896; if (left < 200) { test.setTimeout(90_000 * SLOW + left * 1000); await new Promise((r) => setTimeout(r, (left + 1) * 1000)); } };
test('Berlin: a car of the traffic is stopped, driven and left, and somebody else hears of it and drives on with it', async ({ page }) => {
  test.setTimeout(90_000 * SLOW); await settled();
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(300, 283), kerb = () => boris.heard.filter((m) => m.t === 'kerb').at(-1)?.all ?? [];
    await page.goto('./?debug#/berlin'); await worldLive(page);
    await page.evaluate(() => {
      const { __world: w } = window as unknown as W; w.jumpTo(300, 283, 1.6);
    }); await page.evaluate(hasten);
    await expect.poll(() => page.evaluate(() => {
      // below one after the other, until one of them has room to come down
      const { __world: w } = window as unknown as W, t = w.view.cars.traffic, o = [0, 0]; if (!t) return false;
      for (let c = 0; c < t.yaw.length; c++) {
        if (!t.spot(c, o) || Math.hypot(o[0] - 300, o[1] - 283) > 100) continue;
        const [x, z] = o, y = w.ground.height(x, z); if (y === null) continue;
        Object.assign(w.mover, { x, y, z, vx: 0, vy: 0, vz: 0, grounded: true }); const offer = w.hail(); if (offer) return w.board(offer);
      }
      return false;
    }), { timeout: 40_000 * SLOW, intervals: [100] }).toBe(true);
    await expect(page.getByTestId('dials')).toBeVisible({ timeout: 20_000 * SLOW });
    const from = await state(page), [car] = from.gone; expect(from.inside).toBe(true); expect(from.gone).toHaveLength(1);
    await expect.poll(() => kerb().map((k) => [k[1], k.length])).toEqual([[car, 3]]);
    // number of the car and its kind, see cityNet
    await expect.poll(() => boris.heard.some((m) => m.t === 'at' && m.all?.some((a) => Math.floor(((a[7] ?? 0) - 10) / 20) === car && a[7] >= 10)), { timeout: 10_000 * SLOW }).toBe(true);
    await page.keyboard.down('KeyW'); await expect.poll(async () => { const { me } = await state(page); return Math.hypot(me.x - from.me.x, me.z - from.me.z); }, { timeout: 30_000 * SLOW }).toBeGreaterThan(3); await page.keyboard.up('KeyW');
    await page.keyboard.press('KeyE'); await expect.poll(async () => (await state(page)).seated).toBeNull();
    await expect.poll(() => kerb()[0]?.length).toBe(7); const [[kind, , era, x, y, z]] = kerb(), { parked: [here] } = await state(page); expect(Math.hypot(x - here.x, z - here.z)).toBeLessThan(0.5);
    // Boris goes there and drives on with it
    boris.say({ t: 'at', at: [x, y, z, 0, 0, 1] }); boris.say({ t: 'kerb', take: [kind, car, era] });
    await expect.poll(async () => (await state(page)).parked.length, { timeout: 10_000 * SLOW }).toBe(0); expect((await state(page)).gone).toEqual([car]);
    boris(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});

interface Bones { getObjectByName(n: string): Bones | undefined; updateWorldMatrix(up: boolean, down: boolean): void; matrixWorld: { elements: number[]; clone(): Bones['matrixWorld']; invert(): Bones['matrixWorld'] }; visible: boolean }
interface Seen { __world: { extras: { transport?: unknown; all?: Map<number, { stood: object | null; walker: { view: { group: Bones & { parent: Bones } } } | null; post: { held: { sat: { hip: { x: number; y: number; z: number } } } | null } | null }> }[]; view: { cars: { cabins: { all: { used: boolean; root: Bones }[] } } } } }
test('Berlin: whoever drives past sits in the car for the others as well, all the way', async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(300, 283);
    await page.goto('./?debug#/berlin'); await worldLive(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(300, 283, 1.6)); await page.evaluate(hasten);
    const y = await page.evaluate(() => (window as unknown as W).__world.ground.height(300, 283)); if (y === null) throw new Error('no ground');
    // round and round in a sedan at eight metres a second: number of the kind, see cityNet
    const began = Date.now(), drives = setInterval(() => { const a = (Date.now() - began) / 1000 * 0.8; boris.say({ t: 'at', at: [306 + Math.sin(a) * 9, y, 283 - Math.cos(a) * 9, Math.atan2(Math.cos(a), Math.sin(a)), 7.2, 1, 11] }); }, 100);
    try {
      const off = () => page.evaluate(() => new Promise<number | null>((yes) => {
        const { __world: w } = window as unknown as Seen; let n = 0, worst = 0, faded = 0;
        const look = () => {
          const o = [...w.extras.find((e) => e.transport)!.all!.values()][0], root = w.view.cars.cabins.all.find((c) => c.used)?.root, hip = o?.post?.held?.sat.hip, body = o?.walker?.view.group;
          const bone = body?.getObjectByName('pelvis'); if (!hip || !body?.parent.visible || !bone) { yes(null); return; }
          // it comes by right in front of the camera and fades there, and its inside with it: that picture says nothing
          if (!root) { if (++faded > 20) yes(null); else requestAnimationFrame(look); return; }
          bone.updateWorldMatrix(true, false); root.updateWorldMatrix(true, false);
          const m = root.matrixWorld.clone().invert().elements, p = bone.matrixWorld.elements, at = [0, 1, 2].map((i) => m[i] * p[12] + m[i + 4] * p[13] + m[i + 8] * p[14] + m[i + 12]);
          worst = Math.max(worst, Math.hypot(at[0] - hip.x, at[1] - hip.y, at[2] - hip.z)); if (++n < 20) requestAnimationFrame(look); else yes(worst);
        };
        requestAnimationFrame(look);
      }));
      let worst: number | null = null; await expect.poll(async () => (worst = await off()), { timeout: 60_000 * SLOW }).not.toBeNull(); expect(worst).toBeLessThan(0.02);
    } finally { clearInterval(drives); }
    boris(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});

test('Berlin: the others see how somebody opens the door, gets in, and gets out again', async ({ page }) => {
  test.setTimeout(60_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(300, 283);
    await page.goto('./?debug#/berlin'); await worldLive(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(300, 283, 1.6));
    const y = await page.evaluate(() => (window as unknown as W).__world.ground.height(300, 283)); if (y === null) throw new Error('no ground');
    // on foot beside a sedan that looks along z, then in it, then on the way out: standing still and not on the ground
    // as the game does it: only what is new
    let at: number[] = [304.4, y, 285.8, 0, 0, 1], told: number[] | null = null; const tells = setInterval(() => { if (at !== told) boris.say({ t: 'at', at: (told = at) }); }, 100);
    try {
      // whoever has not been shown on foot yet is taken for somebody who drives already
      // written down in every picture: a door is open for a second only, and somebody who asks from outside may miss it
      await page.evaluate(() => {
        const all: string[] = ((window as unknown as { __seen: string[] }).__seen = []), look = () => { const o = [...(window as unknown as Seen).__world.extras.find((e) => e.transport)!.all!.values()][0], held = o?.post?.held as unknown as { door: number; climb: { k: number; out: boolean } | null } | null | undefined;
        const now = !o?.stood ? 'nobody' : !held ? 'on foot' : !held.climb ? `sits ${held.door}` : `${held.climb.out ? 'out' : 'in'}${held.door > 0.5 ? ' with an open door' : ''}`; if (all.at(-1) !== now) all.push(now); requestAnimationFrame(look); };
        look();
      });
      let from = 0; const until = async (what: string) => { await expect.poll(async () => { const all = await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen), i = all.indexOf(what, from); if (i >= 0) from = i; return i >= 0 ? what : all.slice(from).join(' > '); }, { timeout: 25_000 * SLOW }).toBe(what); };
      await until('on foot'); at = [303, y, 286, 0, 0, 1, 11]; await until('in with an open door'); await until('sits 0');
      at = [303, y, 286, 0, 0, 0, 11]; await until('out with an open door'); at = [304.4, y, 285.8, 0, 0, 1]; await until('on foot');
    } finally { clearInterval(tells); }
    boris(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});

interface Guest { __world: { along: boolean; aboard: boolean; mover: { x: number; y: number; z: number }; mate: { climb: object | null; host: { sits: boolean }; held: { sat: { hip: { x: number; y: number; z: number } } } } | null; walker: { view: { group: Bones & { parent: Bones } } }; extras: Seen['__world']['extras']; view: Seen['__world']['view'] } }
/** The worst distance in 20 pictures between the hips of a passenger and the seat in the car they are drawn in; null as long as there is no such picture. `mine`: it is the player who rides along. */
const offSeat = (page: Page, mine: boolean) => page.evaluate((mine) => new Promise<number | null>((yes) => {
  const { __world: w } = window as unknown as Guest; let n = 0, worst = 0, faded = 0;
  const look = () => {
    const o = [...w.extras.find((e) => e.transport)!.all!.values()].find((e) => (e.post as unknown as { guest: boolean } | null)?.guest), root = w.view.cars.cabins.all.find((c) => c.used)?.root;
    const hip = mine ? w.mate?.host.sits && w.mate.held.sat.hip : o?.post?.held?.sat.hip, body = mine ? w.walker.view.group : o?.walker?.view.group, bone = body?.getObjectByName('pelvis'); if (!hip || !body?.parent.visible || !bone) { yes(null); return; }
    // a car right in front of the camera fades, and its inside with it: that picture says nothing
    if (!root) { if (++faded > 20) yes(null); else requestAnimationFrame(look); return; }
    bone.updateWorldMatrix(true, false); root.updateWorldMatrix(true, false);
    const m = root.matrixWorld.clone().invert().elements, p = bone.matrixWorld.elements, at = [0, 1, 2].map((i) => m[i] * p[12] + m[i + 4] * p[13] + m[i + 8] * p[14] + m[i + 12]);
    if (hip.x > -0.1) { yes(9); return; } worst = Math.max(worst, Math.hypot(at[0] - hip.x, at[1] - hip.y, at[2] - hip.z)); if (++n < 20) requestAnimationFrame(look); else yes(worst);
  };
  requestAnimationFrame(look);
}), mine);
const number = (l: { heard: { t: string }[] }) => (l.heard.find((m) => m.t === 'city') as unknown as { you: number }).you;

test('Berlin: somebody gets in beside another player, is taken along and gets out again', async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(300, 283), seats = () => (boris.heard.filter((m) => m.t === 'with').at(-1)?.all ?? []).length;
    await page.goto('./?debug#/berlin'); await worldLive(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(300, 286, 1.6));
    const y = await page.evaluate(() => (window as unknown as W).__world.ground.height(303, 286)); if (y === null) throw new Error('no ground');
    // a sedan that stands and looks along z; later it goes round and round
    let began = 0; const tells = setInterval(() => { const a = began && ((Date.now() - began) / 1000) * 0.8; boris.say({ t: 'at', at: began ? [306 + Math.sin(a) * 9, y, 283 - Math.cos(a) * 9, Math.atan2(Math.cos(a), Math.sin(a)), 7.2, 1, 11] : [303, y, 286, 0, 0, 1, 11] }); }, 100);
    try {
      const me = () => page.evaluate(() => { const { __world: w } = window as unknown as Guest; return { along: w.along, sits: !!w.mate?.host.sits, x: w.mover.x, z: w.mover.z }; });
      await expect(page.getByText('Bei Boris mitfahren')).toBeVisible({ timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE');
      await expect.poll(async () => (await me()).sits, { timeout: 20_000 * SLOW }).toBe(true); expect(seats()).toBe(1);
      let worst: number | null = null; await expect.poll(() => page.evaluate(() => (window as unknown as Guest).__world.mate?.climb ?? null), { timeout: 40_000 * SLOW }).toBeNull();
      // the way from the last place is not a drive: it begins on the circle, and not further than somebody is followed
      began = Date.now(); const from = await me(); await expect.poll(async () => { const p = await me(); return Math.hypot(p.x - from.x, p.z - from.z); }, { timeout: 20_000 * SLOW }).toBeGreaterThan(6);
      await expect.poll(async () => (worst = await offSeat(page, true)), { timeout: 40_000 * SLOW }).not.toBeNull(); expect(worst).toBeLessThan(0.02); expect((await me()).sits).toBe(true);
      began = 0; await expect.poll(async () => (await me()).x, { timeout: 20_000 * SLOW }).toBeCloseTo(303, 1);
      await page.keyboard.press('KeyE'); await expect.poll(async () => (await me()).along, { timeout: 20_000 * SLOW }).toBe(false); const out = await me(); expect(Math.hypot(out.x - 303, out.z - 286)).toBeGreaterThan(0.9); expect(out.x).toBeLessThan(303);
      await expect.poll(seats).toBe(0);
    } finally { clearInterval(tells); }
    boris(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});

test('Berlin: everybody else sees who rides along with whom', async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(303, 286), clara = await (await kit.join('Clara')).enter(301.4, 285.8);
    await page.goto('./?debug#/berlin'); await worldLive(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(300, 283, 1.6));
    const y = await page.evaluate(() => (window as unknown as W).__world.ground.height(303, 286)); if (y === null) throw new Error('no ground');
    let began = 0, on = false; const tells = setInterval(() => { const a = began && ((Date.now() - began) / 1000) * 0.8, car = began ? [306 + Math.sin(a) * 9, y, 283 - Math.cos(a) * 9, Math.atan2(Math.cos(a), Math.sin(a)), 7.2, 1] : [303, y, 286, 0, 0, 1]; boris.say({ t: 'at', at: [...car, 11] }); clara.say({ t: 'at', at: on ? car : [301.4, y, 285.8, 0, 0, 1] }); }, 100);
    try {
      await expect.poll(() => page.evaluate(() => [...(window as unknown as Seen).__world.extras.find((e) => e.transport)!.all!.values()].filter((o) => o.walker).length), { timeout: 40_000 * SLOW }).toBe(2);
      clara.say({ t: 'with', of: number(boris) }); await expect.poll(() => clara.heard.some((m) => m.t === 'with' && m.all?.length === 1)).toBe(true); on = true; await expect.poll(() => offSeat(page, false), { timeout: 40_000 * SLOW }).not.toBeNull(); began = Date.now();
      let worst: number | null = null; await page.waitForTimeout(1500); await expect.poll(async () => (worst = await offSeat(page, false)), { timeout: 40_000 * SLOW }).not.toBeNull(); expect(worst).toBeLessThan(0.02);
      clara.say({ t: 'with', of: null }); on = false; await expect.poll(() => offSeat(page, false), { timeout: 20_000 * SLOW }).toBeNull();
    } finally { clearInterval(tells); }
    boris(); clara(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});

/** Metres from the hips of whoever steers to those of whoever sits behind them, the least and the most over 20 pictures: both are held by the same vehicle, so it is always the same. Null while nobody sits there. */
const apart = (page: Page, mine: boolean) => page.evaluate((mine) => new Promise<{ least: number; most: number } | null>((yes) => {
  const { __world: w } = window as unknown as Guest; let n = 0, least = 9, most = 0;
  const look = () => {
    const all = [...w.extras.find((e) => e.transport)!.all!.values()], of = (guest: boolean) => all.find((o) => (o.post as unknown as { guest: boolean } | null)?.guest === guest)?.walker?.view.group.getObjectByName('pelvis');
    const host = of(false), guest = mine ? (w.mate?.host.sits ? w.walker.view.group.getObjectByName('pelvis') : undefined) : of(true); if (!host || !guest) { yes(null); return; }
    for (const b of [host, guest]) b.updateWorldMatrix(true, false); const [a, b] = [host.matrixWorld.elements, guest.matrixWorld.elements], d = Math.hypot(a[12] - b[12], a[13] - b[13], a[14] - b[14]);
    least = Math.min(least, d); most = Math.max(most, d); if (++n < 20) requestAnimationFrame(look); else yes({ least, most });
  };
  requestAnimationFrame(look);
}), mine);

test('Berlin: somebody rides behind another player on a motorcycle, and everybody sees it', async ({ page }) => {
  test.setTimeout(120_000 * SLOW);
  const kit = await serve();
  try {
    const errors = await kit.lead(page, await kit.join('Anna')), boris = await (await kit.join('Boris')).enter(303, 286), clara = await (await kit.join('Clara')).enter(301.8, 285.8), last = () => boris.heard.filter((m) => m.t === 'with').at(-1)?.all ?? [];
    await page.goto('./?debug#/berlin'); await worldLive(page); await page.evaluate(() => (window as unknown as W).__world.jumpTo(300, 283, 1.6));
    const y = await page.evaluate(() => (window as unknown as W).__world.ground.height(303, 286)); if (y === null) throw new Error('no ground');
    let began = 0, on = false; const tells = setInterval(() => { const a = began && ((Date.now() - began) / 1000) * 0.8, moto = began ? [306 + Math.sin(a) * 9, y, 283 - Math.cos(a) * 9, Math.atan2(Math.cos(a), Math.sin(a)), 7.2, 1] : [303, y, 286, 0, 0, 1]; boris.say({ t: 'at', at: [...moto, 3] }); clara.say({ t: 'at', at: on ? moto : [301.8, y, 285.8, 0, 0, 1] }); }, 100);
    const fits = async (mine: boolean) => { let d: { least: number; most: number } | null = null; await expect.poll(async () => (d = await apart(page, mine)), { timeout: 40_000 * SLOW }).not.toBeNull(); expect(d!.least).toBeGreaterThan(0.25); expect(d!.most).toBeLessThan(0.65); expect(d!.most - d!.least).toBeLessThan(0.03); };
    const me = () => page.evaluate(() => { const { __world: w } = window as unknown as Guest; return { along: w.along, sits: !!w.mate?.host.sits, x: w.mover.x, z: w.mover.z }; });
    try {
      // two others, seen from here
      await expect.poll(() => page.evaluate(() => [...(window as unknown as Seen).__world.extras.find((e) => e.transport)!.all!.values()].filter((o) => o.walker).length), { timeout: 40_000 * SLOW }).toBe(2);
      clara.say({ t: 'with', of: number(boris) }); await expect.poll(() => last().length).toBe(1); on = true; await expect.poll(() => apart(page, false), { timeout: 40_000 * SLOW }).not.toBeNull(); began = Date.now(); await page.waitForTimeout(3000); await fits(false);
      began = 0; clara.say({ t: 'with', of: null }); on = false; await expect.poll(() => apart(page, false), { timeout: 20_000 * SLOW }).toBeNull();
      // and the player themselves
      await page.evaluate(() => (window as unknown as W).__world.jumpTo(301.4, 287, 1.6)); await expect(page.getByText('Bei Boris mitfahren')).toBeVisible({ timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE');
      await expect.poll(async () => (await me()).sits, { timeout: 20_000 * SLOW }).toBe(true); expect(last()).toHaveLength(1); await expect.poll(() => page.evaluate(() => (window as unknown as Guest).__world.mate?.climb ?? null), { timeout: 40_000 * SLOW }).toBeNull();
      began = Date.now(); const from = await me(); await expect.poll(async () => { const p = await me(); return Math.hypot(p.x - from.x, p.z - from.z); }, { timeout: 20_000 * SLOW }).toBeGreaterThan(6); await fits(true);
      began = 0; await expect.poll(async () => (await me()).x, { timeout: 20_000 * SLOW }).toBeCloseTo(303, 1); await page.keyboard.press('KeyE'); await expect.poll(async () => (await me()).along, { timeout: 20_000 * SLOW }).toBe(false);
      const out = await me(); expect(Math.hypot(out.x - 303, out.z - 286)).toBeGreaterThan(0.6); await expect.poll(() => last().length).toBe(0);
    } finally { clearInterval(tells); }
    boris(); clara(); expect(errors).toEqual([]);
  } finally { await kit.close(); }
});
