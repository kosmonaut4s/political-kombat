import { expect, type Page, test } from '@playwright/test';
import { open } from './helpers';

interface Held { geometries: number; textures: number }
interface Preview { slots: { key: string; show: unknown }[]; gr: { gl: { info: { memory: Held } } } }
/** Waits until a figure stands on the stage of the selection and has been drawn, and counts what the graphics chip keeps for the page. */
async function held(page: Page, id: string): Promise<Held> {
  await expect.poll(() => page.evaluate((id) => { const s = (window as unknown as { __preview?: Preview | null }).__preview?.slots[0]; return s?.key === id && !!s.show; }, id), { timeout: 30_000 }).toBe(true);
  return page.evaluate(async () => {
    for (let i = 0; i < 4; i++) await new Promise((r) => { requestAnimationFrame(r); });
    const { geometries, textures } = (window as unknown as { __preview: Preview }).__preview.gr.gl.info.memory;
    return { geometries, textures };
  });
}

// a phone that runs out of memory loads the page anew, in the middle of a fight
test('memory: the selection gives back what it has used, however often somebody comes and changes their mind', async ({ page }) => {
  const errors = await open(page), seen: Held[] = [];
  await page.getByTestId('title').click();
  for (let visit = 0; visit < 3; visit++) {
    await page.getByTestId('menu').getByText('Fight', { exact: true }).click();
    await page.getByText('Einzeldebatte').click();
    await expect(page.getByTestId('confirm')).toBeVisible();
    for (const id of ['scholz', 'merz', 'gysi']) { await page.locator(`[data-char=${id}]`).click(); await held(page, id); }
    seen.push(await held(page, 'gysi'));
    await page.evaluate(() => { location.hash = '#/menue'; });
    await expect(page.getByTestId('menu')).toBeVisible();
  }
  expect(seen[2]).toEqual(seen[1]);
  expect(errors).toEqual([]);
});
