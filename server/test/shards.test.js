import { it } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createGameServer } from '../src/index.js';
import { Cities } from '../src/city.js';
import { ProfileStore } from '../src/profiles.js';
import { PROTOCOL, validateMessage } from '../src/validate.js';

const enter = (name, more) => ({ t: 'city', protocol: PROTOCOL, name, look: '{}', build: '0.18.0-a', ...more });
async function start(t, options) {
  const profiles = new ProfileStore(null), server = createGameServer({ profileStore: profiles, env: {}, ...options }), { port } = await server.listen(0, '127.0.0.1'), http = `http://127.0.0.1:${port}`; t.after(() => server.close());
  let n = 0;
  const connect = () => new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`), heard = [], waits = new Set(); ws.on('message', (d) => { heard.push(JSON.parse(d)); for (const w of [...waits]) w(); }); ws.once('error', reject);
    const hear = (fits) => new Promise((yes, no) => { const timer = setTimeout(() => no(new Error(`not heard, only ${JSON.stringify(heard)}`)), 3000), look = () => { const i = heard.findIndex(fits); if (i >= 0) { clearTimeout(timer); waits.delete(look); yes(heard.splice(i, 1)[0]); } }; waits.add(look); look(); });
    const say = (m) => ws.send(JSON.stringify(m)), city = async (name, more) => { heard.splice(0); say(enter(name, more)); return hear((m) => m.t === 'city' || m.t === 'error'); };
    ws.once('open', () => resolve({ ws, heard, say, hear, city, me: async (token) => { say({ t: 'me', token }); return (await hear((m) => m.t === 'me')).ok; }, at: (x, z = 0) => say({ t: 'at', at: [x, 0, z, 0, 0, 1] }) }));
  });
  const join = (nick) => { const id = profiles.create(nick, '{}', 1), token = profiles.admit(id, 1); return { id, token, do: async (path, body) => { const r = await fetch(http + path, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: JSON.stringify({ key: `key-${++n}-abcdef`, ...body }) }); return { status: r.status, ...await r.json() }; } }; };
  return { server, connect, join };
}
const rest = (ms = 250) => new Promise((r) => setTimeout(r, ms));

it('cities: into the fullest with room, back to the one before, empty ones go, and there is an end', () => {
  const c = new Cities(2, 3), go = (id, wish) => c.enter(id, { name: id, look: '{}', build: null }, wish)?.city.name;
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((id) => go(id)), ['B1', 'B1', 'B2', 'B2', 'B3']); assert.equal(go('f', { shard: 'B1' }), 'B3'); assert.equal(go('g'), undefined); assert.equal(c.has('g'), false);
  c.leave('a'); c.leave('e'); assert.equal(go('a', { shard: 'B3' }), 'B3'); assert.equal(go('g'), 'B1'); // where one was, although another one is as full
  c.leave('c'); c.leave('d'); assert.deepEqual(c.list.map((x) => x.name), ['B1', 'B3']); c.leave('b'); assert.equal(go('h', { shard: 'B2' }), 'B1');
  for (const id of ['a', 'f', 'g', 'h']) c.leave(id); assert.equal(c.list.length, 1); assert.equal(c.where.size, 0); assert.deepEqual(c.leave('nobody'), { city: null, kerb: false, hulls: false });
});

it('cities: people of one city hear nothing of another, and whoever changes is only in one', async (t) => {
  const { connect } = await start(t, { maxCity: 2 }), [a, b, c] = [await connect(), await connect(), await connect()];
  assert.equal((await a.city('A')).shard, 'B1'); await b.city('B'); const m = await c.city('C'); assert.equal(m.shard, 'B2'); assert.equal(m.people.length, 1); assert.equal(m.link, 1);
  a.heard.splice(0); c.at(5); await rest(); assert.equal(a.heard.some((h) => h.t === 'at'), false);
  b.ws.close(); await a.hear((h) => h.t === 'city' && h.people.length === 1); const moved = await c.city('C', { shard: 'B1' }); assert.equal(moved.shard, 'B1'); assert.equal(moved.people.length, 2); await a.hear((h) => h.t === 'city' && h.people.length === 2);
  // an older game says nothing about a city and stays where it is
  assert.equal((await c.city('C2')).shard, 'B1');
  for (const bad of [{ shard: 5 }, { shard: 'x' }, { shard: '__proto__' }, { friend: {} }, { friend: 'x'.repeat(41) }]) assert.equal(validateMessage(enter('A', bad)).ok, false); assert.deepEqual(Object.keys(validateMessage(enter('A')).msg), ['t', 'name', 'look', 'build']);
  for (const token of [undefined, 5, 'short', '<b>'.repeat(20)]) assert.equal(validateMessage({ t: 'me', token }).ok, false);
});

it('friend: only somebody with a profile finds others, and nobody finds who has hidden them', async (t) => {
  const { connect, join } = await start(t, { maxCity: 3 }), anna = join('Anna'), bernd = join('Bernd'), a = await connect(), others = [await connect(), await connect()], b = await connect(), x = await connect();
  await a.city('A'); assert.equal(await a.me(anna.token), true); for (const o of others) await o.city('O'); others[1].ws.close(); await rest(100); others[0].ws.close(); await rest(100);
  // B1: only Anna. Two others are together somewhere else, so that this is the fullest one
  const p = [await connect(), await connect()]; for (const q of p) await q.city('P'); const late = await connect(); assert.equal((await late.city('L')).shard, 'B2'); p[1].ws.close(); await rest(100);
  assert.equal((await x.city('X', { friend: 'Anna', shard: 'B2' })).shard, 'B2'); x.ws.close(); await rest(100);
  assert.equal(await b.me(bernd.token), true); assert.equal((await b.city('B', { shard: 'B2' })).shard, 'B2'); assert.equal((await b.city('B', { friend: 'anna' })).shard, 'B1');
  await b.city('B', { shard: 'B2' }); await anna.do('/community/hide', { nick: 'Bernd' }); assert.equal((await b.city('B', { friend: 'Anna' })).shard, 'B2');
});

it('hiding in the city: not seen, not heard, not asked; and seen again afterwards', async (t) => {
  const { connect, join } = await start(t), anna = join('Anna'), bernd = join('Bernd'), a = await connect(), b = await connect(); const one = await a.city('A'), two = await b.city('B'); a.at(0); b.at(3);
  // nobody without a profile can be hidden by the server
  await a.me(anna.token); assert.equal((await anna.do('/community/hide', { city: two.you })).status, 404); assert.equal(await b.me('x'.repeat(43)), false); assert.equal(await b.me(bernd.token), true); await rest(); a.heard.splice(0);
  assert.equal((await anna.do('/community/hide', { city: two.you })).hidden[0].nick, 'Bernd'); assert.deepEqual((await a.hear((m) => m.t === 'city')).people.map((p) => p.id), [one.you]);
  b.heard.splice(0); b.at(4); b.say({ t: 'act', act: null }); b.say({ t: 'duel', to: one.you, say: 'ask', look: '{}' }); assert.equal((await b.hear((m) => m.t === 'duel')).say, 'no'); a.at(1); assert.equal((await b.hear((m) => m.t === 'at')).all[0][0], one.you); await rest(); assert.equal(a.heard.some((m) => ['at', 'act', 'duel'].includes(m.t)), false);
  // also after the line was lost
  a.ws.close(); const again = await connect(); await again.city('A'); await again.me(anna.token); assert.equal((await again.hear((m) => m.t === 'city' && m.people.length === 1)).people[0].name, 'A');
  await anna.do('/community/unhide', { nick: 'Bernd' }); await again.hear((m) => m.t === 'city' && m.people.length === 2); assert.equal((await again.hear((m) => m.t === 'at')).all[0][0], two.you);
});

it('a mission is done with the places the line to the city has told, and the last device counts', async (t) => {
  const { connect, join, server } = await start(t), anna = join('Anna'), bernd = join('Bernd'), { ledger } = server.economy; await anna.do('/wallet/spend', { kind: 'tip' }); ledger.tx(() => ledger.move('bank', `p:${anna.id}`, 1000, 'test', Date.now(), { xp: 500 }));
  const d = await anna.do('/missions/draft', { type: 'explore', title: 'Einmal hin', points: [{ x: 0, z: 0 }], slots: 1, reward: 20, minutes: 5, days: 1 }), { id } = d.mission; assert.equal((await anna.do('/missions/publish', { id })).status, 200);
  assert.equal((await bernd.do('/missions/accept', { id })).error, 'not-in-city'); const old = await connect(), b = await connect(); for (const c of [old, b]) await c.city('B'); await old.me(bernd.token); old.at(200); await rest(50); await b.me(bernd.token); b.at(30); await rest(50);
  assert.equal((await bernd.do('/missions/accept', { id })).status, 200); old.at(0); await rest(1200); assert.equal(ledger.balance(`p:${bernd.id}`), 100); b.at(0); const m = await b.hear((e) => e.t === 'mission'); assert.equal(m.state, 'REWARDED'); assert.equal(ledger.balance(`p:${bernd.id}`), 120); assert.deepEqual(ledger.audit(), []);
  assert.equal(await b.me(null), false); assert.equal(old.heard.some((e) => e.t === 'mission'), false);
});
