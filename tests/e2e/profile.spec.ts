import { expect, type Page, test } from '@playwright/test';
import { open, PLAYER, SETTINGS_KEY } from './helpers';

/** A small server with one player whose name is taken. */
async function server(page: Page) {
  const at = { down: false, sent: [] as { method: string; path: string; body: Record<string, unknown> | null }[], save: { progress: { story: 10, wins: 12, fights: 20 }, wallet: { credits: 555 } } as unknown, rev: 5, who: 'Bert' };
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await page.route(/^http:\/\/localhost:8080\/(config|stats)$/, (r) => r.fulfill({ json: {}, headers: cors }));
  await page.route(/^http:\/\/localhost:8080\/profile/, (r) => {
    const q = r.request(), path = new URL(q.url()).pathname, body = q.postDataJSON() as Record<string, unknown> | null;
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if (at.down) return r.abort();
    at.sent.push({ method: q.method(), path, body });
    const say = (status: number, json: Record<string, unknown>) => r.fulfill({ status, json: { ok: status < 300, ...json }, headers: cors });
    if (path === '/profile' && q.method() === 'POST') return body?.nick === 'Bert' ? say(409, { error: 'taken' }) : (at.who = String(body?.nick), at.save = body?.save, at.rev = 1, say(201, { nick: at.who, token: 'neu', password: false, rev: 1, save: at.save }));
    if (path === '/profile/login') return body?.password === 'geheimes-wort' ? say(200, { nick: 'Bert', token: 'bert', password: true, rev: at.rev, save: at.save }) : say(401, { error: 'login' });
    if (path === '/profile/save') return say(200, { rev: ++at.rev });
    if (path === '/profile/nick') return say(200, { nick: body?.nick });
    return say(200, q.method() === 'GET' ? { nick: at.who, password: at.who === 'Bert', rev: at.rev, save: at.save } : {});
  });
  return at;
}
/** Somebody who has never been here, at this address. */
async function fresh(page: Page, hash = '', more: Record<string, string> = {}) {
  await page.addInitScript(([key, settings, profile, more]) => { if (sessionStorage.getItem('e2e')) return; sessionStorage.setItem('e2e', '1'); localStorage.removeItem(profile); localStorage.setItem(key, settings); for (const [k, v] of Object.entries(more)) localStorage.setItem(k, v); }, [SETTINGS_KEY, JSON.stringify({ graphics: { quality: 'LOW', reducedMotion: true }, audio: { master: 0 } }), PLAYER.key, more] as const);
  await page.goto(`./${hash}`);
}

test('a new player only gives a nickname, and keeps what was played before', async ({ page }) => {
  const at = await server(page);
  await fresh(page, '', { 'political-kombat/progress/1': '{"story":4,"wins":7,"fights":9}' });
  await page.getByTestId('title').click();
  await expect(page.getByTestId('profile-gate')).toBeVisible();
  const name = page.getByLabel('Nickname'), start = page.getByRole('button', { name: 'Los geht’s' });
  await expect(start).toBeDisabled(); await expect(page.getByLabel('Passwort')).toHaveCount(0);
  await name.fill('Bert'); await start.click(); await expect(page.getByRole('alert')).toContainText('schon jemand');
  await name.fill('Anna'); await name.press('Enter');
  await expect(page.getByTestId('menu')).toBeVisible(); await expect(page.getByTestId('menu-profile')).toContainText('Anna');
  expect(at.sent.findLast((s) => s.method === 'POST' && s.path === '/profile')).toMatchObject({ body: { nick: 'Anna', save: { progress: { story: 4, wins: 7 } } } });
  // and is known the next time
  await page.reload(); await expect(page.getByTestId('menu')).toBeVisible();
  // a password comes later, if at all
  await page.getByTestId('menu-profile').click(); await expect(page.getByTestId('profile')).toContainText('7 Siege in 9 Kämpfen, 4 Kapitel');
  await page.getByLabel('Neues Passwort (mindestens 8 Zeichen)').fill('mein-passwort'); await page.getByRole('button', { name: 'Passwort festlegen' }).click();
  await expect.poll(() => at.sent.some((s) => s.path === '/profile/password' && s.body?.password === 'mein-passwort')).toBe(true);
});

test('with a password the whole save comes to another device, and leaves it again', async ({ page }) => {
  await server(page); await fresh(page, '#/kampf');
  await page.getByRole('button', { name: 'Ich habe schon ein Profil' }).click();
  await page.getByLabel('Nickname').fill('bert'); await page.getByLabel('Passwort').fill('falsches-wort'); await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByRole('alert')).toContainText('stimmt nicht');
  await page.getByLabel('Passwort').fill('geheimes-wort'); await page.getByRole('button', { name: 'Anmelden' }).click();
  await expect(page.getByTestId('profile-gate')).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#/menue'; });
  await expect(page.getByTestId('menu-credits')).toContainText('555');
  await page.evaluate(() => { location.hash = '#/profil'; });
  await page.getByRole('button', { name: 'Abmelden' }).click();
  await expect(page.getByTestId('profile-gate')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('political-kombat/progress/1'))).toContain('"story":0');
});

test('nobody has to wait for a server to play', async ({ page }) => {
  const at = await server(page); at.down = true; await fresh(page, '#/menue');
  await page.getByLabel('Nickname').fill('Anna'); await page.getByRole('button', { name: 'Los geht’s' }).click();
  await expect(page.getByTestId('menu')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/profil'; }); await expect(page.getByTestId('profile-state')).toContainText('Bisher nur auf diesem Gerät');
  at.down = false; await page.reload(); await expect(page.getByTestId('profile-state')).toContainText('Im Profil gespeichert');
});

test('the profile fits on a small phone', async ({ page }) => {
  const errors = await open(page, {}, { path: '#/profil', shows: 'profile' });
  for (const [width, height] of [[568, 320], [360, 640]] as const) { await page.setViewportSize({ width, height }); expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('[data-testid=profile] input, [data-testid=profile] button')].every((e) => { const b = e.getBoundingClientRect(); return b.left >= 0 && b.right <= innerWidth; })), `${width}`).toBe(true); }
  expect(errors).toEqual([]);
});
