import type { Page } from '@playwright/test';
// @ts-expect-error plain JavaScript of the server
import { createGameServer } from '../../server/src/index.js';
// @ts-expect-error plain JavaScript of the server
import { BANK, purse } from '../../server/src/ledger.js';
import { PLAYER, SETTINGS_KEY } from './helpers';

export const PASSWORD = `test-${Math.random().toString(36).slice(2)}`;
interface Answer { ok: boolean; error?: string; [k: string]: unknown }
export interface Member { nick: string; token: string; get(path: string): Promise<Answer>; do(path: string, body: object): Promise<Answer>; credits(): Promise<number>; /** walks into the city and stands there */ enter(x: number, z: number): Promise<() => void> }

/** The real server in memory on a port of its own. The page still asks localhost:8080, as always, and is led there. */
export async function serve() {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-call
  const server = createGameServer({ allowNoOrigin: true, env: { ADMIN_PASSWORD: PASSWORD, ADMIN_SECRET: PASSWORD } }), { port } = await server.listen(0, '127.0.0.1') as { port: number }, home = `127.0.0.1:${port}`;
  let n = 0;
  const ask = async (method: string, path: string, token = '', body?: object) => (await (await fetch(`http://${home}${path}`, { method, headers: { ...(token && { authorization: `Bearer ${token}` }) }, ...(body && { body: JSON.stringify(body) }) })).json()) as Answer;
  /** Somebody who is far enough for everything and has earned something. */
  const join = async (nick: string, rich = 3000): Promise<Member> => {
    const { token } = await ask('POST', '/profile', '', { nick, save: { wallet: { credits: 100 } } }) as unknown as { token: string }, me: Member = {
      nick, token, get: (path) => ask('GET', path, token), do: (path, body) => ask('POST', path, token, { key: `kit-${++n}-abcdef`, ...body }), credits: async () => (await me.get('/wallet')).credits as number,
      enter: (x, z) => new Promise((yes) => {
        const ws = new WebSocket(`ws://${home}`), say = (m: object) => ws.send(JSON.stringify(m)); let step = 0;
        ws.onopen = () => say({ t: 'city', protocol: 2, name: nick, look: '{}' });
        ws.onmessage = (e) => { const m = JSON.parse(String(e.data)) as { t: string }; if (m.t === 'city' && !step) { step = 1; say({ t: 'me', token }); } if (m.t === 'me') { say({ t: 'at', at: [x, 5, z, 0, 0, 1] }); yes(() => ws.close()); } };
      }),
    };
    await me.get('/wallet');
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
    const { ledger } = server.economy, id = [...ledger.db.prepare('SELECT id FROM profile WHERE nick = ?').all(nick)][0].id as string;
    // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
    if (rich) ledger.tx(() => ledger.move(BANK, purse(id), rich, 'test', Date.now(), { xp: 5000 }));
    return me;
  };
  /** A page with the login of somebody, on this server. */
  const lead = async (page: Page, me: Member | null) => {
    const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const open = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    await page.route('http://localhost:8080/**', async (r) => { const q = r.request(), a = await r.fetch({ url: q.url().replace('localhost:8080', home) }); await r.fulfill({ response: a, headers: { ...a.headers(), ...open } }); });
    await page.routeWebSocket(/^ws:\/\/localhost:8080/, (ws) => {
      const there = new WebSocket(`ws://${home}`), wait: string[] = [];
      there.onopen = () => { for (const m of wait.splice(0)) there.send(m); }; there.onmessage = (e) => ws.send(String(e.data)); there.onclose = () => void ws.close();
      ws.onMessage((m) => { if (there.readyState === 1) there.send(String(m)); else wait.push(String(m)); }); ws.onClose(() => there.close());
    });
    await page.addInitScript(([key, value, settings]) => {
      if (sessionStorage.getItem('kit')) return;
      sessionStorage.setItem('kit', '1'); localStorage.setItem(key, value); localStorage.setItem(settings, JSON.stringify({ graphics: { quality: 'LOW', reducedMotion: true }, audio: { master: 0 }, game: { encounters: false } }));
      localStorage.setItem('political-kombat/story-avatar/1', JSON.stringify({ entered: true, chosen: true })); localStorage.setItem('political-kombat/scenes/1', '{"arrived":true}'); localStorage.setItem('political-kombat/progress/1', '{"story":10}');
    }, [PLAYER.key, JSON.stringify({ nick: me?.nick ?? '', token: me?.token ?? null, password: false, rev: 1, dirty: false, problem: null }), SETTINGS_KEY] as const);
    return errors;
  };
  // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return
  return { join, lead, close: () => server.close() as Promise<void>, wrong: () => server.economy.ledger.audit() as unknown[] };
}
