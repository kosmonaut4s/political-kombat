import { expect, type Page } from '@playwright/test';

/** How much longer the city may take on GitHub: its machines have no graphics card, and one is much slower than the next. */
export const SLOW = process.env.CI ? 3 : 1;

/** The part of the running fight that is reachable with ?debug in the address. */
interface LiveFight {
  state: { phase: string; frame: number; round: number; wins: number[]; pf: number; f: { x: number; y: number; hp: number; maxHp: number; energy: number; facing: number; state: string }[] };
  config: { players: { control: string }[] };
  dummy: string;
  view: { entrance: unknown; finale: { over: boolean } | null };
  tick(masks: [number, number]): void;
}

/** The server for online fights and messages does not run here. The menu asks it for news and counts the visit, so the test answers in its place: a page without an answer would be reported as a fault. */
/** A player with a profile, which the test answers for as the server would. */
export const PLAYER = { key: 'political-kombat/profile/1', value: JSON.stringify({ nick: 'Testerin', token: 'e2e', password: false, rev: 1, dirty: false, problem: null }) };
const profile = (page: Page) => page.route(/^http:\/\/localhost:8080\/profile/, (r) => r.fulfill({ json: { ok: true, nick: 'Testerin', password: false, rev: 1, save: {} }, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }));
export const serverless = (page: Page, config: Record<string, unknown> = {}) => page.route(/^http:\/\/localhost:8080\/(config|stats)$/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }, json: r.request().url().endsWith('/config') ? { announcement: '', maintenance: '', feedbackEnabled: true, onlineEnabled: true, statsEnabled: true, ...config } : { ok: true } }));

/** Pages on which a test plays the server of the online fights itself. */
export const manned = new WeakSet<Page>();
export const SETTINGS_KEY = 'political-kombat/settings/1';
/** The only login that is good for the admin. */
const ADMIN = 'e2e-admin';
/** Whether a login is that of the admin is a question for the server as well. Nothing else is answered here: an answer that a test has prepared before the game opens would not be heard any more. */
const server = (page: Page) => page.route('http://localhost:8080/admin/status', (r) => r.fulfill({ json: r.request().headers().authorization === `Bearer ${ADMIN}` ? { ok: true } : {}, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } }));
/** A server without credits of its own: the number in the browser counts, as for whoever plays offline. A test with a real server puts it on the line afterwards. */
const economy = (page: Page) => page.route(/^http:\/\/localhost:8080\/(wallet|shop|jobs|market|missions|events|community|arenas|life|admin\/(reports|ledger))/, (r) => r.fulfill({ json: { ok: false, error: 'unknown' }, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }));
/** Somebody whose browser remembers a login; with any other `token` than that of the admin it is not worth anything. */
export const login = (page: Page, token = ADMIN) => page.addInitScript((t) => sessionStorage.setItem('pk-admin', t), token);
/** The fights that the game reports to its server, from now on. */
export function reported(page: Page) {
  const fights: string[] = [];
  page.on('request', (r) => { const sent = r.url().endsWith('/stats') && r.postData(); if (sent && sent.includes('"fight"')) fights.push(sent); });
  return fights;
}
/**
 * Opens the game with low graphics (software rendering) and fails on any uncaught error. `at`: another screen than the title, and what is to be seen there;
 * `first`: nobody has been to Berlin yet, so its films are shown; `solved`: all ten chapters of the story are done, which opens Berlin. Whoever begins in
 * the city has done so unless it says otherwise; the test area is open to everybody.
 */
export async function open(page: Page, settings: Record<string, unknown> = {}, at: { path: string; shows: string; first?: boolean; solved?: boolean } = { path: '', shows: 'title' }) {
  const errors: string[] = [];
  await server(page); await economy(page); await profile(page);
  // whoever walks through Berlin is alone there; a test that has put somebody on the line before keeps them
  if (!manned.has(page)) await page.routeWebSocket(/^ws:\/\/localhost:8080/, () => {});
  page.on('pageerror', (e) => { errors.push(e.message); console.log(`[browser] ${e.stack ?? e.message}`); });
  // what the game itself has to say belongs into the report of a test that fails
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); else if (m.type() === 'warning' && !/^(THREE|\[\.WebGL)/.test(m.text())) console.log(`[browser] ${m.text()}`); });
  await page.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [SETTINGS_KEY, JSON.stringify({ graphics: { quality: 'LOW', reducedMotion: true }, audio: { master: 0.2 }, /* nobody comes of their own accord */ game: { encounters: false }, ...settings })] as const);
  // Scene-only tests use a profile that has already finished the first-entry editor, and nobody is asked in front of Berlin who they want to be.
  // Only the first page of a tab is given it ('e2e-profile' is no key of the game): what somebody has deleted in the settings is not there again after the restart.
  await page.addInitScript(([entered, arrived, solved]) => {
    if (sessionStorage.getItem('e2e-profile')) return;
    sessionStorage.setItem('e2e-profile', '1');
    if (!localStorage.getItem('political-kombat/story-avatar/1')) localStorage.setItem('political-kombat/story-avatar/1', JSON.stringify({ entered, chosen: true }));
    if (arrived && !localStorage.getItem('political-kombat/scenes/1')) localStorage.setItem('political-kombat/scenes/1', '{"arrived":true}');
    if (solved && !localStorage.getItem('political-kombat/progress/1')) localStorage.setItem('political-kombat/progress/1', '{"story":10}');
  }, [at.shows === 'story', !at.first, at.solved ?? at.path === '#/berlin'] as const);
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
/** Waits for a blow that lands. Looks at every picture: a partner in the training has healed a second later. */
export const hurt = (page: Page, before: number) => page.waitForFunction((hp) => (window as unknown as { __fight: LiveFight }).__fight.state.f[1].hp < hp, before);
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

/** The part of the open world that is reachable with ?debug in the address. */
export interface World {
  mover: { x: number; y: number; z: number; vx: number; vz: number; heading: number; grounded: boolean };
  trace: { reset(): void };
  camera: { perspective: string; yaw: number; body: boolean; lens: { near: number; position: { x: number; y: number; z: number } } };
  ground: { clear(x: number, y: number, z: number, r: number): boolean; height(x: number, z: number): number | null };
  chunks: { count: number };
  walker: { view: { joint(n: string): { x: number; y: number; z: number } } };
  gr: { before: number; quality: { id: string }; apply(id: string): void; gl: { info: { memory: { geometries: number; textures: number } } } };
  time: number;
  /** the opponents: where all of them are, and who of them can be challenged at a place */
  extras: { places: readonly { id: string; x: number; z: number }[]; nearest(x: number, z: number, reach: number): unknown }[];
  advance(dt: number): void;
}
export type Win = { __world?: World | null };
export const world = (page: Page) => page.evaluate(() => {
  const w = (window as unknown as Win).__world!, m = w.mover, p = w.camera.lens.position, hip = w.walker.view.joint('pelvis'), [rivals] = w.extras;
  return { x: m.x, y: m.y, z: m.z, speed: Math.hypot(m.vx, m.vz), grounded: m.grounded, above: m.y - w.ground.height(m.x, m.z)!, time: w.time, view: w.camera.perspective, body: w.camera.body, chunks: w.chunks.count, people: rivals.places.filter((r) => rivals.nearest(r.x, r.z, 0.1)).length, room: w.ground.clear(p.x, p.y, p.z, w.camera.lens.near), hip: Number.isFinite(hip.x + hip.y + hip.z) };
});
export const put = (page: Page, x: number, z: number, yaw: number) => page.evaluate(([x, z, yaw]) => {
  const w = (window as unknown as Win).__world!;
  Object.assign(w.mover, { x, y: w.ground.height(x, z), z, vx: 0, vy: 0, vz: 0, heading: yaw, grounded: true }); w.camera.yaw = yaw; w.trace.reset(); // as in jumpTo: no picture from the way there
}, [x, z, yaw] as const);
/**
 * GitHub draws with the processor, where each dot of the picture costs time. Since Berlin is complete before it is shown, that left one picture in a second or two:
 * the city is drawn a quarter as wide and high there, with everything that is in it.
 */
export const worldLive = async (page: Page) => {
  await expect(page.getByTestId('world')).toHaveAttribute('data-status', 'live', { timeout: 60_000 * SLOW });
  if (process.env.CI && !process.env.PICS) await page.evaluate(() => { const w = (window as unknown as { __world?: { gr: { scale: number } } }).__world; if (w) w.gr.scale = 0.25; }); // only ?debug has it
};
/**
 * GitHub draws with the processor, and two cities at once leave the game about one picture in several seconds. A test that only asks where somebody is
 * turns the drawing off there once the city stands; the game goes on, and so do the places of all bones. Elsewhere everything is drawn.
 */
export const undrawn = async (page: Page) => { if (process.env.CI && !process.env.PICS) await page.evaluate(() => { (window as unknown as { __world: { gr: { gl: { render(scene: { updateMatrixWorld(): void }, camera: { updateMatrixWorld(): void }): void } } } }).__world.gr.gl.render = (scene, camera) => { scene.updateMatrixWorld(); camera.updateMatrixWorld(); }; }); };
export const streetLive = (page: Page) => expect(page.getByTestId('street-fight')).toHaveAttribute('data-status', 'live', { timeout: 60_000 });
