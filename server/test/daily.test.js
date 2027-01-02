import { it } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createGameServer } from '../src/index.js';
import { ProfileStore } from '../src/profiles.js';
import { PROTOCOL } from '../src/validate.js';
import { AGAIN, Daily, dayOf, KEPT, MOST } from '../src/daily.js';

const D = 86_400_000, T = Date.UTC(2027, 0, 4, 12);

it('daily: a day ends at midnight in Berlin, in winter and in summer', () => {
  assert.equal(dayOf(Date.UTC(2027, 0, 4, 22, 59)), Date.UTC(2027, 0, 4) / D); assert.equal(dayOf(Date.UTC(2027, 0, 4, 23, 0)), Date.UTC(2027, 0, 5) / D);
  assert.equal(dayOf(Date.UTC(2027, 6, 4, 21, 59)), Date.UTC(2027, 6, 4) / D); assert.equal(dayOf(Date.UTC(2027, 6, 4, 22, 0)), Date.UTC(2027, 6, 5) / D);
});
it('daily: counts what was done, told on the day after, and not twice at once', () => {
  const d = new Daily(); assert.equal(d.note('a', 'pig', T), true); assert.equal(d.note('a', 'pig', T + AGAIN - 1), false); assert.equal(d.note('a', 'wave', T + 1), true); assert.equal(d.note('b', 'pig', T + 2), true);
  assert.deepEqual(d.state(T), { t: 'daily', day: dayOf(T) - 1, n: {} }); assert.deepEqual(d.state(T + D), { t: 'daily', day: dayOf(T), n: { pig: 2, wave: 1 } }); assert.deepEqual(d.state(T + 2 * D).n, {});
});
it('daily: one person alone cannot make the news', () => { const d = new Daily(), from = Date.UTC(2027, 0, 4, 1); let n = 0; for (let i = 0; i < MOST + 50; i++) if (d.note('a', 'wave', from + i * AGAIN)) n++; assert.equal(n, MOST); assert.equal(d.note('a', 'wave', from + D), true); });
it('daily: is still known after a restart, and does not grow without end', () => {
  const store = new ProfileStore(null), a = new Daily(store.db); a.note('a', 'bear', T); a.note('b', 'bear', T); assert.deepEqual(new Daily(store.db).state(T + D).n, { bear: 2 });
  for (let i = 1; i < 30; i++) a.note('a', 'job', T + i * D); assert.ok(store.db.prepare('SELECT count(*) AS n FROM daily').get().n <= KEPT + 1); assert.ok(a.days.size <= KEPT + 1); store.close();
});
it('daily: what is sent is counted for whoever is in the city, and nothing that is not on the list', async (t) => {
  const store = new ProfileStore(null), server = createGameServer({ profileStore: store }), { port } = await server.listen(0, '127.0.0.1'); t.after(() => server.close());
  const ws = new WebSocket(`ws://127.0.0.1:${port}`), heard = []; ws.on('message', (d) => heard.push(JSON.parse(d))); await new Promise((y, n) => { ws.once('open', y); ws.once('error', n); });
  const say = (m) => ws.send(JSON.stringify(m)), until = async (f) => { for (let i = 0; i < 150 && !f(); i++) await new Promise((y) => setTimeout(y, 20)); assert.ok(f()); }, all = () => store.db.prepare('SELECT what, n FROM daily').all().map((r) => `${r.what} ${r.n}`);
  say({ t: 'tally', what: 'pig' }); say({ t: 'city', protocol: PROTOCOL, name: 'Anna', look: '{}' }); await until(() => heard.some((m) => m.t === 'daily')); assert.deepEqual(heard.find((m) => m.t === 'daily').n, {}); assert.deepEqual(all(), []);
  say({ t: 'tally', what: 'pig' }); await until(() => all().length); assert.deepEqual(all(), ['pig 1']); const bad = heard.length; for (const what of ['constructor', '<b>', 7, null]) say({ t: 'tally', what }); await until(() => heard.length >= bad + 4); assert.deepEqual(all(), ['pig 1']);
});
