import { it } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createGameServer } from '../src/index.js';
import { PROTOCOL, publicName, validateMessage } from '../src/validate.js';

const enter = (name) => ({ t: 'city', protocol: PROTOCOL, name, look: '{}' });

async function start(t, options) {
  const server = createGameServer(options), { port } = await server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  return () => new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`), heard = [], waits = new Set();
    ws.on('message', (d) => { heard.push(JSON.parse(d)); for (const w of [...waits]) w(); });
    ws.once('error', reject);
    ws.once('open', () => resolve({
      ws, say: (m) => ws.send(JSON.stringify(m)),
      /** the first message that fits and has not been taken yet */
      hear: (fits) => new Promise((yes, no) => {
        const timer = setTimeout(() => no(new Error(`not heard, only ${JSON.stringify(heard)}`)), 3000);
        const look = () => { const i = heard.findIndex(fits); if (i >= 0) { clearTimeout(timer); waits.delete(look); yes(heard.splice(i, 1)[0]); } };
        waits.add(look); look();
      }),
    }));
  });
}

it('city: two see each other, hear where the other one is, and one leaves', async (t) => {
  const join = await start(t), a = await join(), b = await join();
  a.say(enter('Anna')); await a.hear((m) => m.t === 'city');
  a.say({ t: 'at', at: [1, 2, 3, 0.5, 1.4, 1] });
  await new Promise((r) => setTimeout(r, 250)); // told to nobody: the next one has to be told all the same
  b.say(enter('<b>Bob'));
  const seen = await b.hear((m) => m.t === 'city' && m.people.length === 2), anna = seen.people.find((p) => p.name === 'Anna');
  assert.deepEqual((await b.hear((m) => m.t === 'at')).all, [[anna.id, 1, 2, 3, 0.5, 1.4, 1]]);
  assert.equal((await a.hear((m) => m.t === 'city' && m.people.length === 2)).people.find((p) => p.id === seen.you).name, 'bBob');
  b.say({ t: 'at', at: [9, 0, 9, 0, 0, 1] });
  assert.deepEqual((await a.hear((m) => m.t === 'at')).all, [[seen.you, 9, 0, 9, 0, 0, 1]]);
  b.ws.close();
  assert.equal((await a.hear((m) => m.t === 'city' && m.people.length === 1)).people[0].name, 'Anna');
});

it('city: twenty have room and no more, and a place becomes free again', async (t) => {
  const join = await start(t), all = [];
  for (let i = 0; i < 20; i++) { const c = await join(); c.say(enter(`P${i}`)); await c.hear((m) => m.t === 'city'); all.push(c); }
  const late = await join(); late.say(enter('Late'));
  assert.equal((await late.hear((m) => m.t === 'error')).code, 'city-full');
  all[0].ws.close(); await all[19].hear((m) => m.t === 'city' && m.people.length === 19);
  late.say(enter('Late')); assert.equal((await late.hear((m) => m.t === 'city')).people.length, 20);
});

it('city: places nobody can be in are refused, and so is somebody who has not come in', async (t) => {
  for (const at of [null, [1, 2], [1, 2, 3, 0, 0, 2], [1e9, 0, 0, 0, 0, 1], ['1', 0, 0, 0, 0, 1], [0, 0, 0, 0, -1, 1]]) assert.equal(validateMessage({ t: 'at', at }).ok, false, JSON.stringify(at));
  assert.equal(validateMessage({ ...enter('A'), look: 'x'.repeat(401) }).ok, false);
  const join = await start(t), c = await join(); c.say({ t: 'at', at: [0, 0, 0, 0, 0, 1] });
  assert.equal((await c.hear((m) => m.t === 'error')).code, 'not-in-city');
});

it('puts nothing over somebody\'s head that strangers should not have to read', () => {
  for (const name of ['Hitler', 'H1tl3r', 'h i t l e r', 'xX_Nazi_Xx', 'Wíchser', '1488', 'www.x.de']) assert.equal(publicName(name), 'Spieler', name);
  for (const name of ['Alex', 'Jürgen', 'Gräfin Nox', 'Ignaz Glut', 'Isis', 'Анна', 'Tatjana Zimmer', 'Max 88']) assert.equal(publicName(name), name);
  assert.equal(validateMessage(enter('Hitler')).msg.name, 'Spieler');
});
