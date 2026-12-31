import type { Page } from '@playwright/test';
// @ts-expect-error plain JavaScript of the server
import { createGameServer } from '../../server/src/index.js';
// @ts-expect-error plain JavaScript of the server
import { BANK, purse } from '../../server/src/ledger.js';
import { PLAYER, SETTINGS_KEY } from './helpers';

export const PASSWORD = `test-${Math.random().toString(36).slice(2)}`;
interface Answer { ok: boolean; error?: string; [k: string]: unknown }
export interface Member { nick: string; token: string; get(path: string): Promise<Answer>; do(path: string, body: object): Promise<Answer>; credits(): Promise<number>; /** walks into the city and stands there */ enter(x: number, z: number): Promise<(() => void) & Line> }
/** What the server has said to somebody, and what they say. */
export interface Line { heard: { t: string; all?: number[][] }[]; say(m: object): void }

/** The real server in memory on a port of its own. The page still asks localhost:8080, as always, and is led there. */
export async function serve() {
  const server = createGameServer({ allowNoOrigin: true, env: { ADMIN_PASSWORD: PASSWORD, ADMIN_SECRET: PASSWORD } }), { port } = await server.listen(0, '127.0.0.1') as { port: number }, home = `127.0.0.1:${port}`;
  let n = 0;
  const ask = async (method: string, path: string, token = '', body?: object) => (await (await fetch(`http://${home}${path}`, { method, headers: { ...(token && { authorization: `Bearer ${token}` }) }, ...(body && { body: JSON.stringify(body) }) })).json()) as Answer;
  /** Somebody who is far enough for everything and has earned something. */
  const join = async (nick: string, rich = 3000): Promise<Member> => {
    const { token } = await ask('POST', '/profile', '', { nick, save: { wallet: { credits: 100 } } }) as unknown as { token: string }, me: Member = {
      nick, token, get: (path) => ask('GET', path, token), do: (path, body) => ask('POST', path, token, { key: `kit-${++n}-abcdef`, ...body }), credits: async () => (await me.get('/wallet')).credits as number,
      enter: (x, z) => new Promise((yes) => {
        const ws = new WebSocket(`ws://${home}`), say = (m: object) => ws.send(JSON.stringify(m)); let step = 0; const heard: Line['heard'] = [];
        ws.onopen = () => say({ t: 'city', protocol: 2, name: nick, look: '{}' });
        ws.onmessage = (e) => { const m = JSON.parse(String(e.data)) as Line['heard'][number]; heard.push(m); if (m.t === 'city' && !step) { step = 1; say({ t: 'me', token }); } if (m.t === 'me') { say({ t: 'at', at: [x, 5, z, 0, 0, 1] }); yes(Object.assign(() => ws.close(), { heard, say })); } };
      }),
    };
    await me.get('/wallet');
    const { ledger } = server.economy, id = [...ledger.db.prepare('SELECT id FROM profile WHERE nick = ?').all(nick)][0].id as string;
    if (rich) ledger.tx(() => ledger.move(BANK, purse(id), rich, 'test', Date.now(), { xp: 5000 }));
    return me;
  };
  /** A page with the login of somebody, on this server. */
  const lead = async (page: Page, me: Member | null) => {
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); // on a slow machine the page gives up waiting for the answer to a save that has arrived: the next one is then refused once, and both are put together (store/profile.ts)
    let lost = false; page.on('requestfailed', (r) => { if (r.url().endsWith('/profile/save')) lost = true; });
    page.on('console', (m) => { if (m.type() === 'error' && !(lost && m.text().includes('409') && m.location().url.endsWith('/profile/save'))) errors.push(`${m.text()} ${m.location().url}`); });
    const open = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    await page.route('http://localhost:8080/**', async (r) => { try { const q = r.request(), a = await r.fetch({ url: q.url().replace('localhost:8080', home), /* like a browser: the server closes a connection that was idle for 5 seconds, maybe right now */ maxRetries: 2 }); await r.fulfill({ response: a, headers: { ...a.headers(), ...open } }); } catch (e) { /* the page was closed while an answer was on its way */ if (!page.isClosed() && !String(e).includes('disposed')) throw e; } });
    await page.routeWebSocket(/^ws:\/\/localhost:8080/, (ws) => {
      const there = new WebSocket(`ws://${home}`), wait: string[] = [];
      there.onopen = () => { for (const m of wait.splice(0)) there.send(m); }; there.onmessage = (e) => ws.send(String(e.data)); there.onclose = () => void ws.close();
      ws.onMessage((m) => { if (there.readyState === 1) there.send(String(m)); else wait.push(String(m)); }); ws.onClose(() => there.close());
    });
    await page.addInitScript(([key, value, settings]) => {
      if (sessionStorage.getItem('kit')) return;
      sessionStorage.setItem('kit', '1'); localStorage.setItem(key, value); localStorage.setItem(settings, JSON.stringify({ graphics: { quality: 'LOW', reducedMotion: true }, audio: { master: 0 }, game: { encounters: false } }));
      localStorage.setItem('political-kombat/story-avatar/1', JSON.stringify({ entered: true, chosen: true })); localStorage.setItem('political-kombat/scenes/1', '{"arrived":true,"films":["arena-plenum","owner-plenum"]}'); localStorage.setItem('political-kombat/progress/1', '{"story":10}');
    }, [PLAYER.key, JSON.stringify({ nick: me?.nick ?? '', token: me?.token ?? null, password: false, rev: 1, dirty: false, problem: null }), SETTINGS_KEY] as const);
    return errors;
  };
  return { join, lead, /** the admin says how far Alexanderplatz is */ life: (points: number[]) => server.economy.life.put('alexanderplatz', points, Date.now()), close: () => server.close() as Promise<void>, wrong: () => server.economy.ledger.audit() as unknown[] };
}
