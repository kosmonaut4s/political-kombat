import { expect, type Page } from '@playwright/test';

/** The part of the running fight that is reachable with ?debug in the address. */
interface LiveFight {
  state: { phase: string; frame: number; round: number; wins: number[]; pf: number; f: { x: number; y: number; hp: number; maxHp: number; energy: number; facing: number; state: string }[] };
  config: { players: { control: string }[] };
  dummy: string;
  view: { entrance: unknown; finale: { over: boolean } | null };
  tick(masks: [number, number]): void;
}

/** The server for online fights and messages does not run here. The menu asks it for news and counts the visit, so the test answers in its place: a page without an answer would be reported as a fault. */
export const serverless = (page: Page, config: Record<string, unknown> = {}) => page.route(/^http:\/\/localhost:8080\/(config|stats)$/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }, json: r.request().url().endsWith('/config') ? { announcement: '', maintenance: '', feedbackEnabled: true, onlineEnabled: true, statsEnabled: true, ...config } : { ok: true } }));

export const SETTINGS_KEY = 'political-kombat/settings/1';
/** Opens the game with low graphics (software rendering) and fails on any uncaught error. `at`: another screen than the title, and what is to be seen there. */
export async function open(page: Page, settings: Record<string, unknown> = {}, at = { path: '', shows: 'title' }) {
  const errors: string[] = [];
  page.on('pageerror', (e) => { errors.push(e.message); console.log(`[browser] ${e.stack ?? e.message}`); });
  // what the game itself has to say belongs into the report of a test that fails
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); else if (m.type() === 'warning' && !/^(THREE|\[\.WebGL)/.test(m.text())) console.log(`[browser] ${m.text()}`); });
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [SETTINGS_KEY, JSON.stringify({ graphics: { quality: 'LOW', reducedMotion: true }, audio: { master: 0.2 }, ...settings })] as const);
  // Scene-only tests use a profile that has already finished the first-entry editor.
  if (at.shows === 'story') await page.addInitScript(() => { if (!localStorage.getItem('political-kombat/story-avatar/1')) localStorage.setItem('political-kombat/story-avatar/1', '{"entered":true}'); });
  await serverless(page);
  await page.goto(`./?debug${at.path}`);
  await expect(page.getByTestId(at.shows)).toBeVisible();
  return errors;
}
/**
 * Titles, labels and buttons take a font of the computer before the one that comes with the game: on a Mac and wherever Office is installed that is Arial Narrow,
 * whose letters are up to 28 % wider. It is not to be had on the computers the tests run on, so the font of the game stands in for it, drawn that much wider.
 */
export const wideFont = (page: Page) => page.evaluate(async () => {
  const css = [...document.styleSheets].flatMap((s) => [...s.cssRules].filter((r) => r instanceof CSSFontFaceRule && r.cssText.includes('Barlow Condensed')).map((r) => r.cssText.replace(/"?Barlow Condensed"?/, '"Arial Narrow"').replace('{', '{ size-adjust: 128%;').replace(/url\("(?!data:|https?:)/g, `url("${new URL('.', s.href ?? location.href).href}`)));
  if (css.length < 3) throw new Error('the font of the game was not found');
  document.head.append(Object.assign(document.createElement('style'), { textContent: css.join('\n') }));
  await Promise.all(['600 20px "Arial Narrow"', 'italic 700 20px "Arial Narrow"', 'italic 800 20px "Arial Narrow"'].map((f) => document.fonts.load(f)));
});
export const live = (page: Page) => expect(page.getByTestId('fight')).toHaveAttribute('data-status', 'live', { timeout: process.env.CI ? 120_000 : 60_000 });

/** Reads values from the running fight. */
export const state = (page: Page) => page.evaluate(() => {
  const s = (window as unknown as { __fight: LiveFight }).__fight.state;
  return { phase: s.phase, frame: s.frame, wins: [...s.wins], round: s.round, f: s.f.map((x) => ({ x: x.x, y: x.y, hp: x.hp, energy: x.energy, state: x.state })) };
});
/** Which film is running before or after the fight, and for how many frames its phase has lasted. */
export const film = (page: Page) => page.evaluate(() => { const s = (window as unknown as { __fight: LiveFight }).__fight; return { entrance: !!s.view.entrance, finale: !!s.view.finale, phase: s.state.phase, pf: s.state.pf }; });
/** Skips the entrance and puts both fighters next to each other. */
export const ready = (page: Page, gap = 0.9) => page.evaluate((gap) => {
  const s = (window as unknown as { __fight: LiveFight }).__fight;
  for (let i = 0; i < 900 && s.state.phase !== 'fight'; i++) s.tick([0, 0]);
  s.config.players[1].control = 'dummy'; s.dummy = 'stand';
  s.state.f[0].x = -gap / 2; s.state.f[1].x = gap / 2;
}, gap);
/** Leaves a fighter with a share of the health and without energy. */
export const wound = (page: Page, who: 0 | 1, share: number) => page.evaluate(([who, share]) => {
  const f = (window as unknown as { __fight: LiveFight }).__fight.state.f[who];
  f.hp = Math.round(f.maxHp * share); f.energy = 0;
}, [who, share] as const);
/** Starts the entrance again and remembers the frame in which it ends. */
export const entrance = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { __fight: LiveFight; __entered?: number }, s = w.__fight, tick = s.tick.bind(s);
  s.state.phase = 'intro'; s.state.pf = 0; w.__entered = undefined;
  s.tick = (m) => { tick(m); if (s.state.phase === 'intro') w.__entered = -s.state.pf; else if (w.__entered !== undefined && w.__entered <= 0) w.__entered = 1 - w.__entered; };
});
/** Frames the entrance was shown, once it is over. */
export const entered = (page: Page) => page.evaluate(() => (window as unknown as { __entered?: number }).__entered ?? 0);
/** Fights the match to its end inside the simulation. `who` wins. */
export const finish = (page: Page, who: 0 | 1) => page.evaluate((who) => {
  const s = (window as unknown as { __fight: LiveFight }).__fight, c = s.config.players, old = c.map((x) => x.control);
  c[0].control = c[1].control = 'human';
  for (let n = 0; s.state.phase !== 'over' && n < 9000; n++) {
    const a = s.state.f[who], b = s.state.f[1 - who], m: [number, number] = [0, 0];
    if (s.state.phase === 'fight') { b.hp = Math.min(b.hp, 1); if (Math.abs(a.x - b.x) > 1) b.x = a.x + a.facing * 0.8; m[who] = n % 16 < 2 ? 16 : 0; }
    s.tick(m);
  }
  c.forEach((x, i) => { x.control = old[i]; });
}, who);
/** The same, and whoever wins does not get their film. */
export async function finishAtOnce(page: Page, who: 0 | 1) {
  await finish(page, who);
  await expect.poll(async () => (await film(page)).pf, { timeout: 30_000 }).toBeGreaterThan(22);
  await page.keyboard.press('KeyJ');
}
