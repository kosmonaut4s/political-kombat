import { expect, type Locator, type Page, test } from '@playwright/test';
import { login, open, PLAYER, SLOW, worldLive as ready } from './helpers';

interface W { __world: { mover: { x: number; z: number } } }
/** Plays the part of the server for the places, for a player and for the admin. */
async function server(page: Page) {
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, votes: Record<string, string> = {}, ideas: Record<string, unknown>[] = [];
  await page.route(/^http:\/\/localhost:8080\/(admin\/)?places/, (r) => {
    const q = r.request(), url = new URL(q.url()), body = q.postDataJSON() as Record<string, unknown> | null; if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (url.pathname.startsWith('/admin/')) {
      if (q.method() === 'PUT') Object.assign(ideas.find((i) => url.pathname.endsWith(String(i.id)))!, body);
      return r.fulfill({ json: { ok: true, ideas: ideas.map((i) => ({ ...i, nick: 'Testerin' })), places: [] }, headers: cors });
    }
    const place = String(body?.place ?? url.searchParams.get('place'));
    if (url.pathname.endsWith('/vote')) { if (body!.mood) votes[place] = String(body!.mood); else delete votes[place]; }
    if (q.method() === 'POST') ideas.unshift({ ...body, id: `i${ideas.length}`, at: 1, status: 'new', reply: '' });
    if (q.method() === 'DELETE') ideas.splice(ideas.findIndex((i) => url.pathname.endsWith(String(i.id))), 1);
    return r.fulfill({ json: { ok: true, votes: votes[place] ? { [votes[place]]: 1 } : {}, mine: votes[place] ?? null, ideas }, headers: cors });
  });
  return { votes, ideas };
}

/** A click that does not wait for the next pictures of the city: without a graphics chip every one of them takes seconds. The first click of a test is a real one. */
const tap = async (what: Locator) => { await expect(what).toBeEnabled(); await what.dispatchEvent('click'); };

test('places: a player reacts to a place and leaves an idea', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [PLAYER.key, PLAYER.value]);
  const { votes, ideas } = await server(page);
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await ready(page);
  const card = page.getByTestId('place-card'), like = card.locator('[data-mood=like]'), fire = card.locator('[data-mood=fire]');
  // at one picture per second a key may be up again before the city has looked
  await expect(async () => { await page.keyboard.press('KeyB'); await expect(card).toBeVisible({ timeout: 6000 }); }).toPass({ timeout: 60_000 });
  await like.click(); await expect(like).toHaveAttribute('aria-pressed', 'true'); await tap(fire); await expect(fire).toHaveAttribute('aria-pressed', 'true'); await expect(like).toHaveAttribute('aria-pressed', 'false');
  expect(Object.values(votes)).toEqual(['fire']);
  // letters belong to the text: nobody walks, and neither the map nor the list of keys opens
  const text = page.getByTestId('place-idea'), was = await page.evaluate(() => (window as unknown as W).__world.mover.x);
  await text.focus(); await page.keyboard.type('whm'); await expect(text).toHaveValue('whm'); await expect(page.getByTestId('key-list')).toBeHidden(); await expect(page.getByTestId('world-map')).toBeHidden(); await text.fill('hier bitte mehr wasser <b>');
  await tap(page.getByTestId('place-send')); await expect(page.getByTestId('place-ideas')).toContainText('mehr wasser <b>'); await expect(text).toHaveValue(''); expect(await page.evaluate(() => (window as unknown as W).__world.mover.x)).toBeCloseTo(was, 1);
  expect(ideas).toHaveLength(1);
  await page.keyboard.press('Escape'); await expect(card).toBeHidden(); await expect(page.getByTestId('world-menu')).toBeHidden();
  expect(errors).toEqual([]);
});

test('places: the admin reads an idea in the mailbox and goes to where it belongs', async ({ page }) => {
  test.setTimeout(150_000 * SLOW);
  const { ideas } = await server(page); await login(page);
  ideas.push({ id: 'i0', text: 'hier bitte mehr wasser <b>', name: 'Unter den Linden', x: 640, z: 200, heading: 0, at: 1, status: 'new', reply: '' });
  const errors = await open(page, {}, { path: '#/berlin', shows: 'world' }); await ready(page);
  await page.getByTestId('cheats-open').click(); await tap(page.getByText('Postfach: Ideen der Spieler')); const box = page.getByTestId('idea-box'); await expect(box).toContainText('mehr wasser <b>');
  await tap(box.getByRole('button', { name: 'Erledigt', exact: true })); await expect(box.getByTestId('idea')).toHaveCount(0); expect(ideas[0].status).toBe('done');
  await tap(box.getByRole('button', { name: /Auch erledigte/i })); await tap(box.getByRole('button', { name: /Dorthin teleportieren/i }));
  await expect(page.getByTestId('world-text')).toContainText('mehr wasser <b>', { timeout: 60_000 * SLOW });
  const at = await page.evaluate(() => { const { x, z } = (window as unknown as W).__world.mover; return { x, z }; }); expect(Math.hypot(at.x - 640, at.z - 200)).toBeLessThan(25);
  expect(errors).toEqual([]);
});

test('places: whoever has no profile is told that one is needed', async ({ page }) => {
  test.setTimeout(90_000 * SLOW);
  await page.addInitScript(([k, v]) => localStorage.setItem(k, JSON.stringify({ ...JSON.parse(v), token: null, problem: 'login' })), [PLAYER.key, PLAYER.value]);
  await open(page, {}, { path: '#/berlin', shows: 'world' }); await ready(page);
  await page.getByTestId('world-rate').click(); await expect(page.getByTestId('place-profile')).toBeVisible(); await expect(page.getByTestId('place-idea')).toHaveCount(0);
  await tap(page.getByTestId('place-close')); await expect(page.getByTestId('place-card')).toBeHidden();
});
