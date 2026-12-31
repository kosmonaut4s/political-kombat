import { it } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createGameServer } from '../src/index.js';
import { City } from '../src/city.js';
import { EGGS } from '../src/catalog.js';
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
  a.say({ t: 'at', at: [1, 2, 3, 0.5, 1.4, 1, 3] });
  await new Promise((r) => setTimeout(r, 250)); // told to nobody: the next one has to be told all the same
  b.say(enter('<b>Bob'));
  const seen = await b.hear((m) => m.t === 'city' && m.people.length === 2), anna = seen.people.find((p) => p.name === 'Anna');
  assert.deepEqual((await b.hear((m) => m.t === 'at')).all, [[anna.id, 1, 2, 3, 0.5, 1.4, 1, 3]]);
  assert.equal((await a.hear((m) => m.t === 'city' && m.people.length === 2)).people.find((p) => p.id === seen.you).name, 'bBob');
  b.say({ t: 'at', at: [9, 0, 9, 0, 0, 1] });
  assert.deepEqual((await a.hear((m) => m.t === 'at')).all, [[seen.you, 9, 0, 9, 0, 0, 1]]);
  b.ws.close();
  assert.equal((await a.hear((m) => m.t === 'city' && m.people.length === 1)).people[0].name, 'Anna');
});

it('city: twenty have room and no more, and a place becomes free again', async (t) => {
  const join = await start(t, { maxShards: 1 }), all = [];
  for (let i = 0; i < 20; i++) { const c = await join(); c.say(enter(`P${i}`)); await c.hear((m) => m.t === 'city'); all.push(c); }
  const late = await join(); late.say(enter('Late'));
  assert.equal((await late.hear((m) => m.t === 'error')).code, 'city-full');
  all[0].ws.close(); await all[19].hear((m) => m.t === 'city' && m.people.length === 19);
  late.say(enter('Late')); assert.equal((await late.hear((m) => m.t === 'city')).people.length, 20);
});

it('city: places nobody can be in are refused, and so is somebody who has not come in', async (t) => {
  for (const at of [null, [1, 2], [1, 2, 3, 0, 0, 2], [1e9, 0, 0, 0, 0, 1], ['1', 0, 0, 0, 0, 1], [0, 0, 0, 0, -1, 1], [0, 0, 0, 0, 0, 1, 20], [0, 0, 0, 0, 0, 1, '3'], [0, 0, 0, 0, 0, 1, 3, 0]]) assert.equal(validateMessage({ t: 'at', at }).ok, false, JSON.stringify(at));
  assert.equal(validateMessage({ ...enter('A'), look: 'x'.repeat(401) }).ok, false);
  const join = await start(t), c = await join(); c.say({ t: 'at', at: [0, 0, 0, 0, 0, 1] });
  assert.equal((await c.hear((m) => m.t === 'error')).code, 'not-in-city');
});

it('puts nothing over somebody\'s head that strangers should not have to read', () => {
  for (const name of ['Hitler', 'H1tl3r', 'h i t l e r', 'xX_Nazi_Xx', 'Wíchser', '1488', 'www.x.de']) assert.equal(publicName(name), 'Spieler', name);
  for (const name of ['Alex', 'Jürgen', 'Gräfin Nox', 'Ignaz Glut', 'Isis', 'Анна', 'Tatjana Zimmer', 'Max 88']) assert.equal(publicName(name), name);
  assert.equal(validateMessage(enter('Hitler')).msg.name, 'Spieler');
});

/** Two who stand beside each other. */
async function pair(t, builds = ['0.9.2-a', '0.9.2-a']) {
  const join = await start(t), out = [];
  for (const [i, build] of builds.entries()) {
    const c = await join(); c.say({ ...enter(`P${i}`), build }); c.id = (await c.hear((m) => m.t === 'city')).you;
    c.say({ t: 'at', at: [i * 2, 0, 0, 0, 0, 1] }); out.push(c);
  }
  await out[0].hear((m) => m.t === 'at');
  return out;
}

it('duel: one asks, the other accepts, both get the same fight, and afterwards both are still in the city', async (t) => {
  const [a, b] = await pair(t);
  a.say({ t: 'duel', to: b.id, say: 'ask', look: '{"name":"A"}' });
  assert.deepEqual(await b.hear((m) => m.t === 'duel'), { t: 'duel', from: a.id, say: 'ask' });
  b.say({ t: 'duel', to: a.id, say: 'yes', look: '{"name":"B"}' });
  const [ma, mb] = await Promise.all([a, b].map((c) => c.hear((m) => m.t === 'match')));
  assert.equal(ma.seed, mb.seed);
  assert.deepEqual([ma.side, ma.foe, ma.look, mb.side, mb.foe, mb.look], [0, b.id, '{"name":"B"}', 1, a.id, '{"name":"A"}']);
  a.say({ t: 'input', from: 0, masks: [1], ack: -1 });
  assert.deepEqual((await b.hear((m) => m.t === 'input')).masks, [1]);
  a.say({ t: 'quit' }); await b.hear((m) => m.t === 'peer-left'); b.say({ t: 'quit' });
  b.say({ t: 'at', at: [3, 0, 0, 0, 0, 1] }); const at = await a.hear((m) => m.t === 'at'); assert.equal(at.all[0][1], 3); assert.ok(Math.abs(at.now - Date.now()) < 5000);
});

it('duel: whoever loses the line in a fight does not take the other one out of the city', async (t) => {
  const [a, b] = await pair(t);
  a.say({ t: 'duel', to: b.id, say: 'ask', look: '{}' }); await b.hear((m) => m.t === 'duel');
  b.say({ t: 'duel', to: a.id, say: 'yes', look: '{}' }); await b.hear((m) => m.t === 'match');
  a.ws.terminate(); await b.hear((m) => m.t === 'peer-left');
  assert.equal((await b.hear((m) => m.t === 'city' && m.people.length === 1)).you, b.id);
});

it('duel: nobody is forced, asked from afar, asked again and again, or fights with another version', async (t) => {
  const [a, b] = await pair(t), say = async (c, m) => { c.say({ t: 'duel', look: '{}', ...m }); return (await c.hear((x) => x.t === 'duel')).say; };
  assert.equal(await say(b, { to: a.id, say: 'yes' }), 'gone'); // nobody has asked
  assert.equal(await say(a, { to: 999, say: 'ask' }), 'gone');
  assert.equal(await say(a, { to: a.id, say: 'ask' }), 'gone');
  a.say({ t: 'duel', to: b.id, say: 'ask', look: '{}' }); await b.hear((m) => m.t === 'duel');
  b.say({ t: 'duel', to: a.id, say: 'no' }); assert.equal((await a.hear((m) => m.t === 'duel')).say, 'no');
  assert.equal(await say(a, { to: b.id, say: 'ask' }), 'wait');
  b.say({ t: 'at', at: [900, 0, 0, 0, 0, 1] }); await a.hear((m) => m.t === 'at' && m.all[0][1] === 900);
  assert.equal(await say(b, { to: a.id, say: 'ask' }), 'gone');
  const [c, d] = await pair(t, ['0.9.2-a', undefined]);
  assert.equal(await say(c, { to: d.id, say: 'ask' }), 'version');
  for (const bad of [{ to: 0, say: 'ask', look: '{}' }, { to: 1, say: 'now', look: '{}' }, { to: 1, say: 'ask' }, { to: 1, say: 'yes', look: 'x'.repeat(401) }]) assert.equal(validateMessage({ t: 'duel', ...bad }).ok, false);
});

it('city: whoever is near hears of the people in the streets, and nobody else does', async (t) => {
  const all = 'AbCdEfGhIjKlMnOpQrSt', join = await start(t), [a, b, c] = [await join(), await join(), await join()];
  for (const bad of ['', 'AAAA', `${all}!`, all.repeat(45), 5]) assert.equal(validateMessage({ t: 'crowd', x: 0, z: 0, all: bad }).ok, false);
  for (const x of [NaN, '1', 9000, undefined]) assert.equal(validateMessage({ t: 'crowd', x, z: 0, all }).ok, false);
  a.say({ t: 'crowd', x: 0, z: 0, all }); assert.equal((await a.hear((m) => m.t === 'error')).code, 'not-in-city');
  for (const all of ['', '!', 'A'.repeat(901)]) assert.equal(validateMessage({ t: 'life', x: 0, z: 0, all }).ok, false);
  for (const [p, name, x] of [[a, 'A', 0], [b, 'B', 50], [c, 'C', 900]]) { p.say(enter(name)); assert.equal((await p.hear((m) => m.t === 'city')).crowd, 1); p.say({ t: 'at', at: [x, 0, 0, 0, 0, 1] }); }
  await a.hear((m) => m.t === 'at' && m.all.some((e) => e[1] === 900));
  let far = false; void c.hear((m) => m.t === 'crowd').then(() => { far = true; }, () => {});
  a.say({ t: 'crowd', x: 1, z: 2, all }); const m = await b.hear((m) => m.t === 'crowd'); assert.deepEqual([m.x, m.z, m.all], [1, 2, all]); assert.equal(far, false);
});

it('city: whoever is near sees blows and fights, and only what a fight can be is passed on', async (t) => {
  const row = Array(16).fill(0), bout = { t: 'bout', at: [1, 0, 2, 0.5, 0], f: [row, row], m: ['lp1', ''], s: [null, ['cheer', 3]], foe: 'scholz' }, act = { t: 'act', act: ['jab', 4, 1, 5, 3, 9, 17] };
  for (const good of [bout, act, { t: 'act', act: null }, { t: 'bout', at: null }]) assert.deepEqual(validateMessage(good), { ok: true, msg: good });
  for (const bad of [{ act: ['jab'] }, { act: ['<b>', 1, 1] }, { act: ['jab', NaN, 1] }, {}]) assert.equal(validateMessage({ t: 'act', ...bad }).ok, false);
  for (const bad of [{ at: [1] }, { f: [row] }, { f: [row, row.slice(1)] }, { m: ['a b', ''] }, { s: [null, ['x', 'y']] }, { foe: 'x'.repeat(401) }, { who: -1 }]) assert.equal(validateMessage({ ...bout, ...bad }).ok, false);
  const join = await start(t), [a, b] = [await join(), await join()];
  a.say(act); assert.equal((await a.hear((m) => m.t === 'error')).code, 'not-in-city');
  for (const [p, x] of [[a, 0], [b, 50]]) { p.say(enter('P')); assert.equal((await p.hear((m) => m.t === 'city')).acts, 1); p.say({ t: 'at', at: [x, 0, 0, 0, 0, 1] }); }
  await a.hear((m) => m.t === 'at'); a.say({ ...bout, more: 1 }); const { from, ...got } = await b.hear((m) => m.t === 'bout'); assert.deepEqual(got, bout); assert.ok(from);
  a.say(act); assert.deepEqual((await b.hear((m) => m.t === 'act')).act, act.act);
});

it('city: a car out of the traffic comes down to whoever stops it, and only once', async (t) => {
  for (const bad of [[20, 5, 1], [9, 5, 1], [12, -1, 1], [12, 5, 99], [12, 1.5, 1]]) assert.equal(validateMessage({ t: 'kerb', take: bad }).ok, false, String(bad));
  const join = await start(t), a = await join(), b = await join(), kerb = (m) => m.t === 'kerb';
  for (const p of [a, b]) { p.say(enter('P')); await p.hear(kerb); p.say({ t: 'at', at: [900, 0, 900, 0, 0, 1] }); }
  a.say({ t: 'kerb', take: [12, 377, 4] }); assert.deepEqual((await b.hear(kerb)).all, [[12, 377, 4]]);
  b.say({ t: 'kerb', take: [12, 377, 4] }); assert.deepEqual((await b.hear(kerb)).all, [[12, 377, 4]]);
  a.say({ t: 'at', at: [930, 0, 900, 0, 9, 1, 12 + 20 * 377] }); a.say({ t: 'kerb', leave: [930, 0, 900, 1] }); assert.deepEqual((await b.hear((m) => kerb(m) && m.all[0]?.length === 7)).all, [[12, 377, 4, 930, 0, 900, 1]]);
});

it('city: a vehicle that somebody takes and leaves stands there for everybody, also for whoever comes later', async (t) => {
  for (const bad of [{ take: [4, 0, 0] }, { take: [7, 0, 0] }, { take: [1, 'a', 0] }, { leave: [1, 2, 3] }, { leave: [1, 2, 3, NaN] }, {}]) assert.equal(validateMessage({ t: 'kerb', ...bad }).ok, false);
  assert.equal(validateMessage({ t: 'kerb', take: [6, 0, 0] }).ok, true);
  const join = await start(t), a = await join(), b = await join(), kerb = (m) => m.t === 'kerb';
  for (const p of [a, b]) { p.say(enter('P')); assert.deepEqual((await p.hear(kerb)).all, []); p.say({ t: 'at', at: [10, 0, 10, 0, 0, 1] }); }
  a.say({ t: 'kerb', take: [1, 10.5, 10] }); assert.deepEqual((await b.hear(kerb)).all, [[1, 10.5, 10]]);
  // two cannot take the same one, and nobody takes one from the other end of the city
  b.say({ t: 'kerb', take: [1, 10.5, 10] }); assert.deepEqual((await b.hear(kerb)).all, [[1, 10.5, 10]]);
  b.say({ t: 'kerb', take: [2, 500, 10] }); assert.equal((await b.hear(kerb)).all.length, 1);
  a.say({ t: 'at', at: [40, 1, 10, 0, 0, 1] }); a.say({ t: 'kerb', leave: [40, 1, 10, 2] }); const left = [[1, 10.5, 10, 40, 1, 10, 2]]; await b.hear((m) => kerb(m) && m.all[0]?.length === 7);
  const c = await join(); c.say(enter('C')); assert.deepEqual((await c.hear(kerb)).all, left);
  // whoever drops out leaves it where they were
  b.say({ t: 'at', at: [42, 1, 10, 0, 0, 1] }); b.say({ t: 'kerb', take: [1, 10.5, 10] }); await c.hear((m) => kerb(m) && m.all[0].length === 3); b.ws.close(); assert.deepEqual((await c.hear((m) => kerb(m) && m.all[0].length === 7)).all[0].slice(3), [42, 1, 10, 0]);
});

it('odd things: everybody in the city sees what one of them has set off, also who comes later, and nobody can begin it again meanwhile', async (t) => {
  const join = await start(t), [, x, z] = EGGS.telefon, come = async (name, at) => { const c = await join(); c.say(enter(name)); assert.equal((await c.hear((m) => m.t === 'city')).eggs, 1); if (at) c.say({ t: 'at', at: [...at, 0, 0, 1] }); return c; };
  const a = await come('Anna', [x + 2, 0, z]), b = await come('Bernd', [x + 60, 0, z]); await b.hear((m) => m.t === 'at');
  a.say({ t: 'egg', id: 'telefon', ago: -5, who: 'Anna' });
  for (const c of [a, b]) { const m = await c.hear((m) => m.t === 'egg'); assert.deepEqual(Object.keys(m), ['t', 'id', 'ago', 'n']); assert.equal(m.id, 'telefon'); assert.equal(m.n, 1); assert.ok(m.ago >= 0 && m.ago < 100); }
  await new Promise((r) => setTimeout(r, 300));
  const c = await come('Carla', [x, 0, z + 1]), late = await c.hear((m) => m.t === 'egg'); assert.ok(late.ago >= 290 && late.ago < 2000, String(late.ago));
  // too late, and only told how it stands; then somebody who is not there
  c.say({ t: 'egg', id: 'telefon' }); const m = await c.hear((m) => m.t === 'egg'); assert.ok(m.ago >= late.ago); assert.equal(m.n, 1);
  b.say({ t: 'egg', id: 'nummer' }); b.say({ t: 'egg', id: 'ente' }); await new Promise((r) => setTimeout(r, 200)); let heard = false; void a.hear((m) => m.t === 'egg').then(() => { heard = true; }, () => {}); await new Promise((r) => setTimeout(r, 100)); assert.equal(heard, false);
  const d = await join(); d.say({ t: 'egg', id: 'telefon' }); assert.equal((await d.hear((m) => m.t === 'error')).code, 'not-in-city');
});

it('odd things: only known ones, only from near, and again when it is over', () => {
  for (const id of ['nope', '__proto__', 'constructor', '', 5, null, undefined, ['telefon']]) assert.equal(validateMessage({ t: 'egg', id }).ok, false, String(id));
  assert.deepEqual(validateMessage({ t: 'egg', id: 'ente', ago: 5, text: 'x' }).msg, { t: 'egg', id: 'ente' });
  const c = new City(), [, x, z, long] = EGGS.ente, end = 1000 + long * 1000; c.enter('a', { name: 'A', look: '{}', build: null });
  assert.equal(c.egg('a', 'ente', 1000), false); c.move('a', [x + 7, 0, z, 0, 0, 1]); assert.equal(c.egg('a', 'ente', 1000), false); assert.equal(c.egg('b', 'ente', 1000), false);
  c.move('a', [x + 3, 0, z, 0, 0, 1]); assert.equal(c.egg('a', 'ente', 1000), true); assert.equal(c.show('ente', 4000).ago, 3000); assert.equal(c.egg('a', 'ente', end - 600), false); assert.equal(c.show('ente', end), null);
  assert.equal(c.egg('a', 'ente', end), true); assert.equal(c.show('ente', end).n, 2);
});

it('boats and trams: one has one, whoever is too late hears so, a tram goes on by itself and a boat stays at the bank', async (t) => {
  for (const bad of [{ take: [6, 0] }, { take: [5, 1] }, { take: [3, -1] }, { take: [4, 2000] }, { take: [2, 3] }, { take: [0, 2] }, { take: [0, 64] }, { take: [0, 3, 0] }, { take: [0, 3.5] }, { leave: [1, 2, 3] }, { leave: [1, 2, 3, '4'] }, {}]) assert.equal(validateMessage({ t: 'hull', ...bad }).ok, false, JSON.stringify(bad));
  for (const [ride, ok] of [[20 + 20 * 7, true], [22 + 20 * 2, true], [22 + 20 * 3, false], [20 + 20 * 2, false], [23 + 20 * 5, true], [25, true], [45, false], [26, false]]) assert.equal(validateMessage({ t: 'at', at: [0, 0, 0, 0, 0, 1, ride] }).ok, ok, String(ride));
  const join = await start(t), a = await join(), b = await join(), hulls = (m) => m.t === 'hulls';
  for (const p of [a, b]) { p.say(enter('P')); assert.equal((await p.hear((m) => m.t === 'city')).hulls, 1); assert.deepEqual((await p.hear(hulls)).all, []); p.say({ t: 'at', at: [100, 0, 100, 0, 0, 1] }); }
  a.say({ t: 'hull', take: [0, 5] }); assert.deepEqual(await b.hear(hulls), { t: 'hulls', all: [[0, 5]] }); await a.hear(hulls);
  b.say({ t: 'hull', take: [0, 5] }); assert.deepEqual(await b.hear(hulls), { t: 'hulls', all: [[0, 5]], no: 1 });
  a.say({ t: 'hull', take: [1, 6] }); assert.equal((await a.hear(hulls)).no, 1); // one at a time
  a.say({ t: 'kerb', take: [1, 10.5, 10] }); assert.deepEqual((await a.hear((m) => m.t === 'kerb' && true)).all, []);
  a.say({ t: 'hull', leave: [110, -2.6, 100, 1] }); assert.deepEqual((await b.hear(hulls)).all, [[0, 5, 110, -2.6, 100, 1]]);
  b.say({ t: 'at', at: [400, 0, 100, 0, 0, 1] }); b.say({ t: 'hull', take: [0, 5] }); assert.equal((await b.hear(hulls)).no, 1); // too far away
  b.say({ t: 'hull', take: [2, 1] }); await a.hear((m) => hulls(m) && m.all.length === 2); b.ws.close();
  const [, tram] = (await a.hear((m) => hulls(m) && m.all[1]?.length === 6)).all; assert.deepEqual(tram.slice(0, 5), [2, 1, 400, 0, 100]); assert.ok(tram[5] >= 0 && tram[5] < 3584);
  a.say({ t: 'hull', take: [0, 5] }); const c = await join(); c.say(enter('C')); c.say({ t: 'at', at: [0, 0, 0, 0, 0, 1] }); await c.hear((m) => hulls(m) && m.all.some((h) => h.length === 2)); a.ws.close();
  assert.deepEqual((await c.hear((m) => hulls(m) && m.all.length === 1)).all[0].slice(0, 2), [2, 1]); // the boat is back in its timetable
});

it('the sky: nobody is higher or faster than what they fly, only its driver is seen in it, and the airship finds its way home', async (t) => {
  const at = (y, speed, ride) => validateMessage({ t: 'at', at: [0, y, 0, 0, speed, 0, ride] }).ok;
  assert.deepEqual([at(150, 40, 23), at(300, 40, 23), at(150, 80, 23), at(300, 10, 25), at(400, 10, 25), at(100, 10, 24), at(100, 40, 24), at(900, 40, 1)], [true, false, false, true, false, true, false, true]);
  const join = await start(t), a = await join(), b = await join(), car = 23 + 20 * 7, seen = async () => (await b.hear((m) => m.t === 'at')).all[0].slice(1);
  for (const p of [a, b]) { p.say(enter('P')); await p.hear((m) => m.t === 'hulls'); } a.say({ t: 'at', at: [0, 0, 0, 0, 0, 1] }); await seen();
  a.say({ t: 'at', at: [1, 40, 0, 0, 20, 0, car] }); assert.deepEqual(await seen(), [1, 40, 0, 0, 20, 0]); // it is not theirs
  a.say({ t: 'hull', take: [3, 7] }); await b.hear((m) => m.t === 'hulls' && m.all.length === 1); a.say({ t: 'at', at: [2, 40, 0, 0, 20, 0, car] }); assert.deepEqual(await seen(), [2, 40, 0, 0, 20, 0, car]);
  a.say({ t: 'at', at: [900, 40, 0, 0, 20, 0, car] }); a.say({ t: 'at', at: [6, 41, 0, 0, 20, 0, car] }); assert.deepEqual(await seen(), [6, 41, 0, 0, 20, 0, car]); // too far for a moment: not passed on
  a.say({ t: 'hull', take: [3, 7] }); assert.equal((await a.hear((m) => m.t === 'hulls' && m.all.length === 1)).no, undefined); // said again after a lost line
  b.say({ t: 'at', at: [0, 0, 0, 0, 0, 1] }); b.say({ t: 'hull', take: [5, 0] }); await a.hear((m) => m.t === 'hulls' && m.all.length === 2); a.ws.close();
  await b.hear((m) => m.t === 'hulls' && m.all.length === 1); b.say({ t: 'hull', leave: [0, 250, 0, 1] });
  const [ship] = (await b.hear((m) => m.t === 'hulls' && m.all[0]?.length === 6)).all; assert.deepEqual(ship.slice(0, 4), [5, 0, 0, 250]); assert.ok(ship[5] >= 0 && ship[5] < 3584);
});

it('riding along: one beside the driver, only from near and into a car that stands, and out when either of them goes', async (t) => {
  for (const of of [0, -1, 1.5, '1', undefined, [1]]) assert.equal(validateMessage({ t: 'with', of }).ok, false, String(of));
  const join = await start(t), [a, b, c] = [await join(), await join(), await join()], rides = (m) => m.t === 'with', id = {}, SEDAN = 11, RACER = 12, at = (x, speed, ride) => ({ t: 'at', at: [x, 0, 100, 0, speed, 1, ...(ride ? [ride] : [])] });
  for (const [k, p] of Object.entries({ a, b, c })) { p.say(enter(k)); const m = await p.hear((e) => e.t === 'city'); assert.equal(m.mates, 1); id[k] = m.you; }
  const refused = async (p, of) => { p.say({ t: 'with', of }); assert.equal((await p.hear(rides)).no, 1); };
  b.say(at(103, 0)); c.say(at(101, 0)); a.say(at(100, 0)); await refused(b, id.a); // on foot
  a.say(at(100, 0, RACER)); await refused(b, id.a); a.say(at(100, 9, SEDAN)); await refused(b, id.a); a.say(at(100, 0, SEDAN)); await refused(a, id.a); await refused(b, 999);
  b.say(at(140, 0)); await refused(b, id.a); b.say(at(103, 0));
  b.say({ t: 'with', of: id.a }); assert.deepEqual(await c.hear(rides), { t: 'with', all: [[id.b, id.a]], seats: [0] }); await refused(c, id.a); await refused(c, id.b);
  const d = await join(); d.say(enter('D')); assert.deepEqual((await d.hear(rides)).all, [[id.b, id.a]]); // whoever comes later hears of it
  a.say(at(120, 14, SEDAN)); b.say({ t: 'with', of: null }); assert.deepEqual((await d.hear(rides)).all, []);
  a.say(at(100, 0, SEDAN)); b.say({ t: 'with', of: id.a }); await d.hear((m) => rides(m) && m.all.length === 1); a.say(at(100, 0)); assert.deepEqual((await d.hear(rides)).all, []); // the driver has got out
  a.say(at(100, 0, SEDAN)); c.say({ t: 'with', of: id.a }); await d.hear((m) => rides(m) && m.all.length === 1); a.ws.close(); assert.deepEqual((await d.hear(rides)).all, []);
});
it('riding along: behind whoever rides a motorcycle or a hover bike, one of them, but on no scooter and no bicycle', () => {
  const city = new City(), at = (x, ride) => [x, 0, 100, 0, 0, 1, ...(ride ? [ride] : [])]; for (const k of ['a', 'b', 'c']) { city.enter(k, { name: k, look: '{}', build: null }); city.move(k, at(100 + city.all.size), 0); }
  const id = city.all.get('a').id; for (const [ride, seats] of [[1, false], [2, false], [3, true], [4, false], [5, false], [6, true]]) { city.move('a', at(101, ride), 0); assert.equal(city.ride('b', id), seats, String(ride)); assert.equal(city.ride('c', id), false); city.ride('b', null); }
});
it('riding along: two on the benches of a boat and fourteen in a tram, everybody on a seat of their own', () => {
  for (const [take, most] of [[[0, 6], 2], [[2, 1], 14]]) {
    const city = new City(), at = (x, ride) => [x, 0, 100, 0, 0, 1, ...(ride ? [ride] : [])], names = Array.from({ length: most + 2 }, (_, i) => `p${i}`), [host, ...guests] = names; for (const k of names) { city.enter(k, { name: k, look: '{}', build: null }); city.move(k, at(100), 0); }
    assert.ok(city.board(host, { take }, 0), String(take)); city.move(host, at(100, 20 + take[0] + 20 * take[1]), 100);
    for (const [i, k] of guests.entries()) assert.equal(city.ride(k, city.all.get(host).id), i < most, `${take} ${k}`); assert.deepEqual(city.riding().seats, Array.from({ length: most }, (_, i) => i));
  }
});
it('riding along: beside whoever has a hover car, but not on a drone', () => {
  const city = new City(), at = (x, ride) => [x, 0, 100, 0, 0, 1, ...(ride ? [ride] : [])], ride = (kind, n) => 20 + kind + 20 * n;
  for (const k of ['a', 'b']) city.enter(k, { name: k, look: '{}', build: null }); const id = city.all.get('a').id; city.move('a', at(100), 0); city.move('b', at(102), 0);
  for (const [take, good] of [[[4, 9], false], [[3, 7], true]]) {
    assert.ok(city.board('a', { take }, 0)); city.move('a', at(100, ride(...take)), 100); assert.equal(city.all.get('a').at[6], ride(...take)); assert.equal(city.ride('b', id), good); city.board('a', { leave: at(100).slice(0, 4) }, 200);
  }
});
it('riding along: sixteen in the lounge of the airship, everybody in a seat of their own, and one that is left is given away again', () => {
  const city = new City(), at = (x, y, speed = 0, ride) => [x, y, 100, 0, speed, 0, ...(ride ? [ride] : [])], SHIP = 25, names = Array.from({ length: 19 }, (_, i) => `p${i}`);
  for (const k of names) city.enter(k, { name: k, look: '{}', build: null }); const id = (k) => city.all.get(k).id, [host, ...guests] = names;
  city.move(host, at(100, 60), 0); assert.ok(city.board(host, { take: [5, 0] }, 0)); city.move(host, at(100, 60, 0, SHIP), 100); assert.equal(city.all.get(host).at[6], SHIP);
  for (const k of guests) city.move(k, at(101, 0), 100); assert.equal(city.ride(guests[0], id(host)), false); // still down in the street
  for (const k of guests) city.move(k, at(101, 58), 200); city.move(host, at(100, 60, 9, SHIP), 300); assert.equal(city.ride(guests[0], id(host)), false); city.move(host, at(100, 60, 1, SHIP), 400);
  for (const [i, k] of guests.entries()) assert.equal(city.ride(k, id(host)), i < 16, k);
  const { all, seats } = city.riding(); assert.equal(all.length, 16); assert.deepEqual(seats, Array.from({ length: 16 }, (_, i) => i));
  assert.equal(city.ride(guests[17], id(guests[0])), false); // not with somebody who rides along
  assert.equal(city.ride(guests[3], null), true); assert.equal(city.ride(guests[17], id(host)), true); assert.equal(city.riding().seats.at(-1), 3);
  city.board(host, { leave: [100, 60, 100, 0] }, 500); city.move(host, at(100, 60), 600); assert.equal(city.parted(), true); assert.equal(city.riding().all.length, 0);
});
it('riding along: a passenger who looks at the big map says nothing, and is taken along further than they would be left behind', () => {
  const city = new City(), at = (x, ride) => [x, 0, 100, 0, 0, 1, ...(ride ? [ride] : [])];
  for (const k of ['a', 'b']) city.enter(k, { name: k, look: '{}', build: null }); const id = city.all.get('a').id;
  city.move('a', at(100, 11), 0); city.move('b', at(102), 0); assert.equal(city.ride('b', id), true);
  city.move('a', at(150, 11), 500); assert.equal(city.all.get('b').at[0], 102); // they may still speak for themselves
  for (let i = 1; i < 9; i++) { city.move('a', at(150 + i * 40, 11), 500 + i * 1000); assert.equal(city.parted(), false); } assert.equal(city.all.get('b').at[0], 470);
  city.move('a', at(480), 9000); assert.equal(city.parted(), true); assert.equal(city.all.get('b').at[0], 470);
});
