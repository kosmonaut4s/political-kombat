import { expect, type Page, test } from '@playwright/test';
// @ts-expect-error plain JavaScript of the server
import { DISTRICTS } from '../../server/src/revival.js';
import { serve } from './economy.kit';
import { put, SLOW, undrawn, worldLive } from './helpers';

const PLACES = DISTRICTS as Record<string, { spots: Record<string, [string, number, number]> }>;
/** What is to be done in the districts after the first one, the signal tower and the form last; and a place inside of each. */
const LATER = {
  potsdamer: { name: 'Potsdamer Platz', at: [-150, 1040], acts: {
  sparlaterne: 'Sparauflage entfernen', aggregat: 'Auf Netzstrom umstellen', ausverkauf: 'Schaufenster umdekorieren', zeltdach: 'Dachlicht freischalten',
  rasen: 'Rasensprenger genehmigen', schraege: 'Schieflage gießen', imbiss: 'Grill anheizen', wahlsaeule: 'Plakat abziehen',
  rolltreppe: 'Rolltreppe starten', geldbrunnen: 'Mittel freigeben', sparpaket: 'Sparpaket aufschnüren', brummbaer: 'Bären wecken',
  durchsage: 'Ansage einspielen', ampelturm: 'Koalition neu verhandeln',
  } },
  regierung: { name: 'Regierungsviertel', at: [-385, 34], acts: {
  notleuchte: 'Leuchtmittel bewilligen', machtwort: 'Machtwort anschließen', glaskuppel: 'Transparenz einschalten', buero: 'Überstunden anordnen', grasnarbe: 'Gras wachsen lassen', zwangbaum: 'Zwang lockern',
  kaffee: 'Kaffee aufwärmen', schlange: 'Nummern ausgeben', kanzlerbahn: 'Strecke freigeben', schranke: 'Schranke öffnen', teppich: 'Teppich ausrollen', mikrofon: 'Mikrofon öffnen', glocke: 'Glocke stimmen', feld7: 'Feld 7 ausfüllen',
  } },
};
const D = 'alexanderplatz', BOX = { x: 2318, z: -227 };
let server: Awaited<ReturnType<typeof serve>>;
test.beforeEach(async () => { server = await serve(); });
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); const wrong = server.wrong(); await server.close(); expect(wrong).toEqual([]); });
const levels = (page: Page) => page.evaluate((d) => (window as unknown as { __world: { view: { districts: { levels(id: string): Record<string, number> } } } }).__world.view.districts.levels(d), D);
const near = (page: Page, x: number, z: number) => page.evaluate(([x, z]) => (window as unknown as { __world: { view: { districts: { at(x: number, z: number, c: string): number } } } }).__world.view.districts.at(x, z, 'strom'), [x, z]);
const berlin = async (page: Page) => { await page.goto('./?debug#/berlin'); await worldLive(page); await expect(page.getByTestId('world-online')).toContainText('Berlin B1', { timeout: 20_000 * SLOW }); };

/** What the page "Dein Berlin" says about one district: of the player, and of all. */
const own = (page: Page, d = D) => page.getByTestId('life-own').locator(`[data-district=${d}]`), everybody = (page: Page) => page.getByTestId('life-all').locator(`[data-district=${D}]`);
const chip = (page: Page, n: number, of = 14) => expect(page.getByTestId('life-chip')).toContainText(`${n}/${of}`);
/** Walks up to something that is broken and repairs it. */
const mend = async (page: Page, x: number, z: number, act: string, patience = 20_000 * SLOW) => { await put(page, x, z + 1, 0); await expect(page.getByTestId('world-use')).toContainText(act, { timeout: patience }); /* whoever walks there is known to the server by then */ await page.waitForTimeout(1000); await page.keyboard.press('KeyE'); };

test('Alexanderplatz: what somebody repairs is light for them from then on, without a film, and counts for everybody', async ({ page }) => {
  test.slow();
  const anna = await server.join('Anna'), bernd = await server.join('Bernd'), errors = await server.lead(page, anna); await berlin(page);
  // without having done something it is dark
  expect(await levels(page)).toMatchObject({ strom: 0, haus: 0, leute: 0 });
  await mend(page, BOX.x, BOX.z, 'Sicherung wechseln'); await expect.poll(async () => (await levels(page)).strom).toBeCloseTo(0.5); await chip(page, 1); await expect(page.getByTestId('world-use')).toHaveCount(0);
  // around it everything wakes up bit by bit, and nobody loses the control meanwhile; further away only the power has come back a bit
  await expect(page.getByRole('button', { name: 'Überspringen' })).toHaveCount(0); await expect.poll(() => near(page, BOX.x, BOX.z), { timeout: 60_000 * SLOW }).toBe(1); expect(await near(page, 2434, -214)).toBeLessThan(0.6);
  await expect.poll(async () => ((await anna.get('/life')).districts as unknown[])[0]).toMatchObject({ id: D, mine: 4, done: ['kasten'], own: ['kasten'], lit: { kasten: 1 } });

  // somebody else repairs the timetable right here and the front far away: only the first is light for whoever stands beside it
  const gone = await bernd.enter(2362, -224); await expect.poll(async () => (await bernd.do('/life/do', { district: D, spot: 'schild' })).ok).toBe(true); await chip(page, 2);
  gone(); const far = await bernd.enter(2434, -214); await expect.poll(async () => (await bernd.do('/life/do', { district: D, spot: 'fassade' })).ok).toBe(true); far();
  // and what all of them have reached does not change what this player sees
  server.life([50, 50, 50, 50, 50, 50, 50]); await page.waitForTimeout(1500); await chip(page, 2); expect(await levels(page)).toMatchObject({ strom: 0.5, bahn: 0.5, haus: 0, natur: 0 });

  await page.getByTestId('life-chip').click(); await expect(own(page).getByTestId('life-count')).toHaveText('2/14'); await expect(page.locator('[data-spot=kasten]')).toHaveAttribute('data-done', 'true'); await expect(page.locator('[data-spot=fassade]')).not.toHaveAttribute('data-done');
  const all = everybody(page); await expect(all).toContainText('Dein Beitrag: 4 Punkte. Heute 4 von 60.'); await expect(all.locator('[data-cat=natur]')).toHaveAttribute('data-percent', '50'); await expect(own(page).locator('[data-cat=natur]')).toHaveAttribute('data-percent', '0');
  await page.keyboard.press('Escape'); await expect(page.getByTestId('office')).toHaveCount(0);
  await page.keyboard.press('KeyP'); const part = page.locator('.map-part', { hasText: 'Alexanderplatz' }); await expect(part).toContainText('2/14'); await expect(page.locator('.map-mend')).toHaveCount(12 + 2 * 14); await expect(page.locator('.map-lit')).toHaveCount(2);
  // at no zoom does a sign, a face or what is broken lie on another one: their middles are apart by what both of them take
  for (let i = 0; i < 4; i++) {
    await expect.poll(() => page.evaluate(() => {
      const all = [...document.querySelectorAll<HTMLElement>(".map-place:not([data-room='0']) i, .map-rival i, .map-part b, .map-mend, .map-fest")].filter((e) => e.getBoundingClientRect().width).map((e) => { const r = e.getBoundingClientRect(); return { n: e.parentElement!.textContent, x: r.x + r.width / 2, y: r.y + r.height / 2, half: e.matches('b') ? 29 : 14 }; });
      return all.flatMap((a, k) => all.slice(0, k).filter((b) => Math.hypot(a.x - b.x, a.y - b.y) < a.half + b.half - 1).map((b) => `${a.n} / ${b.n}`));
    })).toEqual([]);
    await page.keyboard.press('Minus'); await page.waitForTimeout(600);
  }
  await part.click(); await expect(page.getByTestId('map-part')).toContainText('Die tote Stadt');
  expect(errors).toEqual([]);
});

test('Alexanderplatz: one player alone brings it all back, in a chain, and is paid for it once', async ({ page }) => {
  test.slow();
  const anna = await server.join('Anna'), errors = await server.lead(page, anna), had = await anna.credits(); await berlin(page); await undrawn(page);
  const way = [[2318, -228, 'Sicherung wechseln'], [2286, -262, 'Rollladen ölen'], [2338, -252, 'Plakat kleben'], [2340, -306, 'Ampel neu starten'], [2402, -284, 'Wassersack füllen'], [2412, -258, 'Lautsprecher verkabeln'], [2396, -238, 'Kabel flicken'], [2371, -244.2, 'Ventil aufdrehen'], [2362, -224, 'Fahrplan erneuern'], [2388, -206, 'Stühle aufstellen'], [2434, -214, 'Fassade putzen'], [2378, -166, 'Beet gießen'], [2362, -160, 'Sperrmüll melden'], [2348, -183, 'Uhrwerk aufziehen']] as const;
  for (const [i, [x, z, act]] of way.entries()) {
    await mend(page, x, z, act); await chip(page, i + 1); await expect(page.getByTestId('life-chip')).toHaveAttribute('data-chain', String(i + 1));
    await expect.poll(async () => ((await anna.get('/life')).districts as { own: string[] }[])[0].own.length, { timeout: 20_000 }).toBe(i + 1);
    if (i === 2) await expect(page.getByTestId('unlocks').filter({ hasText: 'Das Erwachen' })).toBeVisible({ timeout: 20_000 * SLOW });
  }
  expect(await levels(page)).toMatchObject({ strom: 1, haus: 1, natur: 1, leute: 1, bahn: 1, platz: 1, klang: 1 });
  await expect(page.getByTestId('unlocks').filter({ hasText: 'Alexanderplatz leuchtet wieder' })).toBeVisible({ timeout: 60_000 * SLOW }); await expect.poll(() => anna.credits(), { timeout: 60_000 * SLOW }).toBe(had + 100);
  // and on it goes, for light and for nothing else: what is lit stays so, and it costs and pays nothing
  // after the finale nothing is to be done for 12 seconds of the game: that is at least 120 pictures
  await mend(page, BOX.x, BOX.z, 'Licht verstärken', 80_000 * SLOW); await chip(page, 1); await expect(page.getByTestId('life-chip')).toHaveAttribute('data-round', '2'); await mend(page, 2362, -224, 'Licht verstärken'); await chip(page, 2);
  expect(await levels(page)).toMatchObject({ strom: 1, bahn: 1, klang: 1 }); await expect(page.getByTestId('world-use')).toHaveCount(0); expect(await anna.credits()).toBe(had + 100);
  await page.getByTestId('life-chip').click(); await expect(own(page).getByTestId('life-count')).toHaveText('14/14'); await expect(own(page).getByTestId('life-round')).toContainText('2/14');
  expect(errors).toEqual([]);
});

test('Alexanderplatz: without a server it is brought back just the same, and stays so', async ({ page }) => {
  await server.lead(page, await server.join('Anna')); await page.route('http://localhost:8080/**', (r) => r.abort()); await page.routeWebSocket(/^ws:\/\/localhost:8080/, () => {}); await page.goto('./?debug#/berlin'); await worldLive(page);
  expect(await levels(page)).toMatchObject({ strom: 0, natur: 0, klang: 0 }); await mend(page, BOX.x, BOX.z, 'Sicherung wechseln'); await chip(page, 1); await mend(page, 2396, -238, 'Kabel flicken'); await chip(page, 2); await expect(page.getByTestId('life-chip')).toHaveAttribute('data-chain', '2');
  await page.reload(); await worldLive(page); expect(await levels(page)).toMatchObject({ strom: 1, natur: 0 }); expect(await near(page, BOX.x, BOX.z)).toBe(1);
});

test('Alexanderplatz: the World Clock stands still until somebody winds it up, and then it says what time it is elsewhere', async ({ page }) => {
  const errors = await server.lead(page, await server.join('Anna')); await berlin(page); const use = page.getByTestId('world-use'), runs = () => page.evaluate(() => (window as unknown as { __world: { view: { clock: { runs: boolean } } } }).__world.view.clock.runs);
  await put(page, 2350.6, -193.2, 0); await page.waitForTimeout(1500); expect(await runs()).toBe(false); await expect(use).toHaveCount(0);
  await mend(page, 2348, -183, 'Uhrwerk aufziehen'); await expect.poll(runs, { timeout: 60_000 * SLOW }).toBe(true);
  await put(page, 2350.6, -193.2, 0); await expect(use).toContainText('Weltzeituhr fragen', { timeout: 20_000 * SLOW });
  // from Berlin eastwards, with the time that it is there
  const there = (zone: string, late = 0) => new Intl.DateTimeFormat('de-DE', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format(Date.now() - late * 60_000);
  for (const [city, zone] of [['ATHEN', 'Europe/Athens'], ['MOSKAU', 'Europe/Moscow']] as const) { await page.keyboard.press('KeyE'); await expect(page.getByText(new RegExp(`${city}: Dort ist es jetzt (${there(zone)}|${there(zone, 1)}|${there(zone, -1)}) Uhr\\.`))).toBeVisible({ timeout: 20_000 * SLOW }); await page.waitForTimeout(600); }
  expect(errors).toEqual([]);
});

test('Alexanderplatz: whoever only walks by brings the light as well, and it stays', async ({ page }) => {
  await server.lead(page, await server.join('Anna')); await page.goto('./?debug#/berlin'); await worldLive(page);
  const share = () => page.evaluate((d) => (window as unknown as { __world: { view: { districts: { explored(id: string): number } } } }).__world.view.districts.explored(d), D), saved = () => page.evaluate(() => (JSON.parse(localStorage.getItem('political-kombat/guide/1') ?? '{}') as { walked?: Record<string, string> }).walked?.alexanderplatz ?? '');
  expect(await near(page, 2440, -236)).toBe(0); await put(page, 2420, -236, Math.PI / 2); await expect.poll(() => near(page, 2420, -236), { timeout: 30_000 * SLOW }).toBe(1); const first = await share(); expect(first).toBeGreaterThan(0); expect(await near(page, 2300, -170)).toBe(0);
  // it goes on with every step, on both sides of the way, and nothing has been repaired for it
  await page.keyboard.down('KeyW'); await expect.poll(share, { timeout: 60_000 * SLOW }).toBeGreaterThan(first * 1.3); await page.keyboard.up('KeyW'); await chip(page, 0); await expect.poll(saved, { timeout: 30_000 * SLOW }).not.toBe('');
  await page.keyboard.press('KeyP'); await expect(page.getByTestId('map-walked').locator('canvas')).toHaveCount(1); await page.keyboard.press('KeyP');
  // a famous place has its show back and says so, and fingers on an open map go through what it says
  await put(page, 2348, -176, Math.PI); await expect(page.getByRole('alert').filter({ hasText: 'Die Lichtshow ist zurück' })).toHaveCSS('pointer-events', 'none', { timeout: 30_000 * SLOW });
  await page.reload(); await worldLive(page); expect(await share()).toBeGreaterThan(0); expect(await near(page, 2420, -236)).toBe(1); await page.getByTestId('life-chip').click(); await expect(own(page).getByTestId('life-walked')).not.toHaveText('0 % erkundet');
});

for (const [P, { name, at, acts }] of Object.entries(LATER)) test(`${name}: whoever has the Alexanderplatz lit keeps it, and this district wakes up with its own light and its own reward`, async ({ page }) => {
  test.slow(); const anna = await server.join('Anna'), errors = await server.lead(page, anna), had = await anna.credits();
  // a save from before there was a second district
  await page.addInitScript((lit) => { const k = 'political-kombat/guide/1', s = JSON.parse(localStorage.getItem(k) ?? '{}') as { light?: Record<string, number> }; if (!s.light || !Object.keys(s.light).length) localStorage.setItem(k, JSON.stringify({ ...s, light: lit })); }, Object.fromEntries(Object.keys(PLACES[D].spots).map((id) => [`${D}:${id}`, 1])));
  await berlin(page); await undrawn(page); expect(await levels(page)).toMatchObject({ strom: 1, haus: 1, klang: 1 }); await put(page, at[0], at[1], 0); await chip(page, 0); await expect(page.getByTestId('life-chip')).toHaveAttribute('data-round', '1');
  for (const [i, [spot, act]] of Object.entries(acts).entries()) {
    const [, x, z] = PLACES[P].spots[spot]; await mend(page, x, z, act); await chip(page, i + 1); await expect.poll(async () => ((await anna.get('/life')).districts as { id: string; own: string[] }[]).find((d) => d.id === P)!.own.length, { timeout: 20_000 }).toBe(i + 1);
  }
  await expect(page.getByTestId('unlocks').filter({ hasText: `${name} leuchtet wieder` })).toBeVisible({ timeout: 60_000 * SLOW }); await expect.poll(() => anna.credits(), { timeout: 60_000 * SLOW }).toBe(had + 100);
  await page.getByTestId('life-chip').click({ timeout: 60_000 * SLOW }); for (const d of [D, P]) await expect(own(page, d).getByTestId('life-count')).toHaveText('14/14'); await expect(page.getByTestId('life-all').locator(`[data-district=${P}]`)).toContainText('Dein Beitrag');
  expect(errors).toEqual([]);
});
