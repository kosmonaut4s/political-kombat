// What the tests of the economy share: a server with a clock and a city that can be set by hand.
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { ProfileStore, createProfileHandler } from '../src/profiles.js';
import { createEconomyHandler } from '../src/economyApi.js';
import { BANK, purse } from '../src/ledger.js';

export const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
export async function start(t, options = {}) {
  const clock = { t: Date.UTC(2026, 11, 29, 12) }, where = new Map(), profiles = options.store ?? new ProfileStore(null), now = () => clock.t;
  const town = { at: (p) => where.get(p) ?? null, who: () => null, refresh: () => {} };
  const eco = createEconomyHandler({ profiles, authed: (req) => req.headers.authorization === 'Bearer admin', env: {}, now, town }), people = createProfileHandler({ store: profiles, env: {}, now });
  const srv = createServer(async (req, res) => { if (!(await people(req, res, null)) && !(await eco(req, res, null))) { res.writeHead(404); res.end('{}'); } });
  await new Promise((r) => srv.listen(0, r)); t.after(() => { eco.close(); srv.closeAllConnections(); srv.close(); profiles.close(); });
  let n = 0;
  const ask = async (method, path, token, body) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}${path}`, { method, headers: { ...(token && { authorization: `Bearer ${token}` }) }, ...(body !== undefined && { body: typeof body === 'string' ? body : JSON.stringify(body) }) }); return { status: r.status, ...await r.json() }; };
  /** `rich`: credits that count for others too. `level`: from here on. */
  const join = async (nick, { rich = 0, xp = 0, save = '{}' } = {}) => {
    const id = profiles.create(nick, save, clock.t), token = profiles.admit(id, clock.t);
    const me = { id, nick, token, get: (path) => ask('GET', path, token), do: (path, body, key = `key-${++n}-abcdef`) => ask('POST', path, token, { key, ...body }), at: (x, z) => where.set(id, [x, z]), gone: () => where.delete(id), credits: () => eco.ledger.balance(purse(id)) };
    await me.get('/wallet');
    if (rich) eco.ledger.tx(() => eco.ledger.move(BANK, purse(id), rich, 'test', clock.t, { xp }));
    return me;
  };
  /** Time goes by and the server looks around, as it does all the time. */
  const wait = (ms, step = ms) => { const out = []; for (let left = ms; left > 0; left -= step) { clock.t += Math.min(step, left); out.push(...eco.tick([...where].map(([p, at]) => [p, ...at]))); } return out; };
  const right = () => assert.deepEqual(eco.ledger.audit(), []);
  return { clock, profiles, eco, ask, join, wait, right, ledger: eco.ledger };
}
