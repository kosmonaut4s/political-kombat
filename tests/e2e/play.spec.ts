import { expect, type Page, test } from '@playwright/test';
import { open, SLOW, worldLive } from './helpers';

interface Spot { x: number; y: number; z: number; turn: number }
interface W { __world: { seated: string | null; mover: { x: number; y: number; z: number; vx: number; vz: number }; ground: { height(x: number, z: number): number | null }; view: { props: { nearest(k: string[], x: number, z: number, r: number): Spot | null } } } }
/** Beside the nearest one of these. */
const beside = (page: Page, kind: string) => page.evaluate((kind) => {
  const { mover: m, ground, view } = (window as unknown as W).__world, n = view.props.nearest([kind], m.x, m.z, 400)!, s = Math.sin(n.turn), c = Math.cos(n.turn), x = n.x + c * 0.9 + s * 0.4, z = n.z - s * 0.9 + c * 0.4;
  Object.assign(m, { x, z, y: ground.height(x, z), vx: 0, vz: 0 });
}, kind);
const at = (page: Page) => page.evaluate(() => { const { mover: { x, z }, seated } = (window as unknown as W).__world; return { x, z, seated }; });

test('Berlin: a motorcycle is ridden and stays where it is left, somebody sits down on a bench, and a machine sells a drink', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }), use = page.getByTestId('world-use'); await worldLive(page);
  await beside(page, 'moto'); await expect(use).toContainText(/Aufs Motorrad steigen/i, { timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE'); await expect(use).toContainText(/Absteigen/i);
  const from = await at(page); expect(from.seated).toBe('moto');
  await page.keyboard.down('KeyW'); await expect.poll(async () => { const { x, z } = await at(page); return Math.hypot(x - from.x, z - from.z); }, { timeout: 60_000 * SLOW }).toBeGreaterThan(8); await page.keyboard.up('KeyW');
  await page.waitForFunction(() => { const { vx, vz } = (window as unknown as W).__world.mover; return Math.hypot(vx, vz) < 0.1; });
  await page.keyboard.press('KeyE'); await expect(use).toContainText(/Aufs Motorrad steigen/i); expect((await at(page)).seated).toBeNull();

  await beside(page, 'bench'); await expect(use).toContainText(/Hinsetzen/i, { timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE'); await expect.poll(async () => (await at(page)).seated).toBe('bench');
  // whoever walks gets up
  await page.keyboard.down('KeyW'); await expect.poll(async () => (await at(page)).seated).toBeNull(); await page.keyboard.up('KeyW');

  await beside(page, 'vending'); await expect(use).toContainText(/Etwas ziehen/i, { timeout: 30_000 * SLOW }); await page.keyboard.press('KeyE');
  // nobody pays for what they do not need
  await expect(page.getByTestId('world-credits')).toContainText('100');
  expect(errors).toEqual([]);
});

for (const [language, ...words] of [['en', 'UNDER REVIEW.', 'WE DO NOTHING.'], ['lt', 'TIKRINAMA.', 'MES NIEKO NEDAROM.'], ['ru', 'НА ПРОВЕРКЕ.', 'МЫ НИЧЕГО НЕ ДЕЛАЕМ.']]) test(`Berlin in another language (${language}): every sign finds its place, and nothing of the city is painted in German`, async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  await page.addInitScript(() => {
    const said = (window as unknown as { __said: Set<string> }).__said = new Set<string>(), pen = CanvasRenderingContext2D.prototype, old = pen.fillText;
    pen.fillText = function (this: CanvasRenderingContext2D, ...a: Parameters<typeof old>) { said.add(a[0]); old.apply(this, a); };
  });
  const errors = await open(page, { general: { language } }, { path: '#/berlin', shows: 'world' }), said = () => page.evaluate(() => [...(window as unknown as { __said: Set<string> }).__said]); await worldLive(page);
  // one from the stalls and one from the walls of lamps; the shops are written letter by letter, and would report an error if they had no room
  for (const text of words) await expect.poll(said, { timeout: 30_000 * SLOW }).toContain(text);
  // a station keeps its name in every language
  const names = ['DÖNER', 'Friedrichstraße', 'Kochstraße', 'Wilhelmstraße', 'Märkisches Museum', 'Klosterstraße'];
  expect((await said()).filter((t) => t.length > 1 && !names.includes(t) && /[äöüÄÖÜß]|\b(der|die|das|nicht|bitte)\b/i.test(t))).toEqual([]);
  expect(errors).toEqual([]);
});
