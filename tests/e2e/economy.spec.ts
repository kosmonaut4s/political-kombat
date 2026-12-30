import { expect, type Page, test } from '@playwright/test';
import { PASSWORD, serve } from './economy.kit';
import { put, SLOW, worldLive } from './helpers';

const START = { x: -22, z: 296 };
let server: Awaited<ReturnType<typeof serve>>;
test.beforeEach(async () => { server = await serve(); });
// what is still on its way when a test ends is nobody's fault
test.afterEach(async ({ page }) => { await page.unrouteAll({ behavior: 'ignoreErrors' }); const wrong = server.wrong(); await server.close(); expect(wrong).toEqual([]); });
const office = async (page: Page) => { await page.goto('./#/amt'); await expect(page.getByTestId('office')).toHaveAttribute('data-live', 'true'); }, tab = (page: Page, id: string) => page.getByTestId(`office-tab-${id}`).click();
const berlin = async (page: Page) => { await page.goto('./?debug#/berlin'); await worldLive(page); await expect(page.getByTestId('world-online')).toContainText('Berlin B1', { timeout: 20_000 * SLOW }); };
const balance = (page: Page, n: number) => expect(page.getByTestId('office-credits')).toContainText(`${n} Credits`);

test('office: buy, wear, sell, and buy from somebody else', async ({ page }) => {
  const anna = await server.join('Anna'), bernd = await server.join('Bernd'), errors = await server.lead(page, anna); await office(page); await balance(page, 3100);
  // the first thing is paid partly with starting money and is bound, the second one is not
  await page.getByTestId('buy-muster-karo').click(); await balance(page, 3000);
  await page.getByTestId('wear-muster-karo').click(); await expect(page.locator('[data-item="muster-karo"]')).toHaveAttribute('data-worn', 'true');
  expect(await page.evaluate(() => localStorage.getItem('political-kombat/things/1'))).toContain('muster-karo');
  await page.getByTestId('buy-farbe-spreegruen').click(); await balance(page, 2880);
  await tab(page, 'market'); await expect(page.getByTestId('sell-muster-karo')).toHaveCount(0);
  await page.getByTestId('sell-farbe-spreegruen').click(); await page.getByTestId('sell-go').click(); await expect(page.getByTestId('my-offer')).toContainText('Spreegrün');
  const { offers } = await bernd.get('/market') as unknown as { offers: { id: string; price: number }[] }; expect(offers).toHaveLength(1);
  expect(await bernd.do('/market/buy', { id: offers[0].id, price: offers[0].price })).toMatchObject({ ok: true });
  await bernd.do('/shop/buy', { item: 'zubehoer-aktenkoffer' }); await bernd.do('/shop/buy', { item: 'muster-baustelle' }); expect(await bernd.do('/market/offer', { item: 'muster-baustelle', price: 300 })).toMatchObject({ ok: true });
  await tab(page, 'shop'); await tab(page, 'market'); await expect(page.getByTestId('my-offer')).toHaveCount(0);
  // nothing is bought with one click
  const before = await anna.credits(); await page.getByTestId('market-buy').click(); expect(await anna.credits()).toBe(before);
  await page.getByTestId('market-yes').click(); await balance(page, before - 300); await tab(page, 'shop'); await expect(page.locator('[data-item="muster-baustelle"]')).toHaveAttribute('data-own', 'true');
  expect(errors).toEqual([]);
});

test('office: while the server is away it says what that means, and opens by itself later', async ({ page }) => {
  const anna = await server.join('Anna'); await server.lead(page, anna); let away = true;
  await page.route('http://localhost:8080/**', (r) => (away ? r.abort() : r.fallback()));
  await page.goto('./#/amt'); await expect(page.getByTestId('office-closed')).toContainText('nur in diesem Browser');
  away = false; await page.getByTestId('office-closed').getByRole('button').click(); await balance(page, 3100);
});

test('Berlin: a mission is written where one stands, and somebody else’s is accepted, finished, paid and rated', async ({ page }) => {
  test.slow();
  const anna = await server.join('Anna'), bernd = await server.join('Bernd'), errors = await server.lead(page, anna); await berlin(page);
  await page.keyboard.press('KeyN'); await tab(page, 'missions'); await page.getByTestId('mission-new').click();
  await page.getByTestId('mission-title').fill('Akten zum Brunnen'); await page.getByTestId('point-here').click(); await expect(page.getByTestId('mission-points').locator('li')).toHaveCount(1);
  // the draft waits while somebody walks on
  await page.keyboard.press('Escape'); await expect(page.getByTestId('office')).toHaveCount(0); await put(page, START.x, START.z + 60, 0);
  await page.keyboard.press('KeyN'); await expect(page.getByTestId('mission-title')).toHaveValue('Akten zum Brunnen'); await page.getByTestId('point-here').click(); await expect(page.getByTestId('mission-points').locator('li')).toHaveCount(2);
  await expect(page.getByTestId('mission-cost')).toContainText('60 Credits'); const rich = await anna.credits(); await page.getByTestId('mission-publish').click(); await expect(page.locator('[data-testid=mission][data-state=PUBLISHED]')).toContainText('Akten zum Brunnen'); await balance(page, rich - 60);

  const made = await bernd.do('/missions/draft', { type: 'explore', title: 'Besuch am Tor', text: 'Nur <b>gucken</b>.', points: [START], slots: 2, reward: 25, minutes: 20, days: 2 }) as unknown as { mission: { id: string } };
  expect(await bernd.do('/missions/publish', { id: made.mission.id })).toMatchObject({ ok: true });
  await page.getByTestId('missions-doing').click(); await page.getByTestId('missions-open').click(); await expect(page.getByTestId('mission')).toContainText('Besuch am Tor');
  await page.getByTestId('mission-accept').click(); await expect(page.getByTestId('mission-seen')).toContainText('0 von 1'); await page.keyboard.press('Escape');
  await expect(page.getByTestId('duty')).toContainText('Besuch am Tor'); await put(page, START.x, START.z, 0);
  await expect(page.getByRole('alert')).toContainText('+25 Credits', { timeout: 30_000 * SLOW }); await expect(page.getByTestId('duty')).toHaveCount(0); await expect(page.getByTestId('world-credits')).toContainText(`${rich - 60 + 25} `);
  await page.keyboard.press('KeyN'); await page.getByTestId('missions-doing').click(); await page.getByTestId('rate-5').click(); await expect(page.getByTestId('rate-5')).toHaveCount(0);
  expect(await bernd.get('/wallet')).toMatchObject({ reputation: { n: 1 } }); expect(errors).toEqual([]);
});

test('Berlin: somebody near is reported and hidden, and the admin sees it', async ({ page }) => {
  test.slow();
  const anna = await server.join('Anna'), carla = await server.join('Carla'), errors = await server.lead(page, anna), leave = await carla.enter(START.x + 4, START.z); await berlin(page);
  await expect(page.getByTestId('world-online')).toContainText('2 da'); await expect(page.getByTestId('person-chip')).toContainText('Carla', { timeout: 20_000 * SLOW });
  await page.keyboard.press('KeyX'); await page.getByTestId('person-report').click(); await page.getByTestId('report-send').click(); await expect(page.getByTestId('person-said')).toContainText('liegt beim Admin');
  await page.getByTestId('person-hide').click(); await expect(page.getByTestId('person-said')).toContainText('Ausgeblendet'); await page.getByTestId('person-close').click(); await expect(page.getByTestId('person-chip')).toHaveCount(0);
  await page.keyboard.press('KeyN'); await tab(page, 'account'); await expect(page.getByTestId('hidden')).toContainText('Carla'); await page.getByTestId('hidden').getByRole('button').click(); await expect(page.getByTestId('hidden')).not.toContainText('Carla');
  leave();
  await page.goto('./#/admin'); await page.locator('#admin-pw').fill(PASSWORD); await page.locator('#admin-pw').press('Enter');
  await page.getByTestId('admin-tab-reports').click(); await expect(page.getByTestId('report-item')).toContainText('Betrifft Carla, gemeldet von Anna'); await page.getByTestId('report-item').getByRole('button', { name: 'Konto ansehen' }).click(); await expect(page.getByTestId('admin-account')).toContainText('3100 Credits');
  await page.getByTestId('check-ledger').click(); await expect(page.getByTestId('reports')).toContainText('Das Kassenbuch stimmt.'); expect(errors).toEqual([]);
});

test('admin: gives credits to the own profile, on the admin page and in Berlin', async ({ page }) => {
  test.slow();
  const anna = await server.join('Anna'), errors = await server.lead(page, anna), had = await anna.credits();
  await page.goto('./#/admin'); await page.locator('#admin-pw').fill(PASSWORD); await page.locator('#admin-pw').press('Enter');
  const box = page.getByTestId('credit-box'); await expect(box).toContainText('Anna'); await box.locator('[data-credits="1000"]').click(); await expect(box).toContainText('+1000 Credits.'); await expect(box).toContainText(String(had + 1000)); expect(await anna.credits()).toBe(had + 1000);
  await page.goto('./#/berlin'); await berlin(page); await page.getByTestId('cheats-open').click(); await page.getByTestId('cheats-tab-world').click();
  await box.locator('[data-credits="100"]').click(); await expect(box).toContainText(String(had + 1100)); expect(await anna.credits()).toBe(had + 1100); await page.screenshot({ path: 'test-results/credits.png' });
  expect(server.wrong()).toEqual([]); expect(errors).toEqual([]);
});
