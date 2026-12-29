import { it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { ProfileStore } from '../src/profiles.js';
import { createPlacesHandler } from '../src/places.js';

async function start(t) {
  const profiles = new ProfileStore(null), handle = createPlacesHandler({ profiles, authed: (req) => req.headers.authorization === 'Bearer admin', env: {} });
  const srv = createServer(async (req, res) => { if (!(await handle(req, res, null))) { res.writeHead(404); res.end(); } });
  await new Promise((r) => srv.listen(0, r)); t.after(() => { srv.closeAllConnections(); srv.close(); profiles.close(); });
  const join = (nick) => { const id = profiles.create(nick, '{}', 1); return { id, token: profiles.admit(id, 1) }; };
  const ask = async (method, path, token, body) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}${path}`, { method, headers: { ...(token && { authorization: `Bearer ${token}` }) }, ...(body && { body: JSON.stringify(body) }) }); return { status: r.status, ...await r.json() }; };
  return { profiles, join, ask };
}
const AT = { x: 10, z: -20, name: 'Pariser Platz' };

it('places: everybody has one reaction for each place and can change it or take it back', async (t) => {
  const { join, ask } = await start(t), a = join('Anna').token, b = join('Bernd').token, vote = (who, mood, place = 'b:10:-20') => ask('PUT', '/places/vote', who, { ...AT, place, mood });
  await vote(a, 'like'); await vote(a, 'fire'); assert.deepEqual((await vote(b, 'fire')).votes, { fire: 2 });
  assert.deepEqual((await vote(a, 'like', 'reichstag')).votes, { like: 1 });
  const r = await ask('GET', '/places?place=b:10:-20', a); assert.equal(r.mine, 'fire'); assert.deepEqual(r.votes, { fire: 2 });
  // everybody sees them, also without a profile, and nothing of who it was
  const all = await ask('GET', '/places/all', null); assert.deepEqual(all.places, [{ place: 'b:10:-20', x: 10, z: -20, votes: { fire: 2 } }, { place: 'reichstag', x: 10, z: -20, votes: { like: 1 } }]);
  assert.deepEqual((await vote(a, null)).votes, { fire: 1 });
  for (const bad of [{ mood: 'poo' }, { place: '<b>' }, { place: 'b:1' }, { x: 'a' }, { z: 6000 }]) assert.equal((await ask('PUT', '/places/vote', a, { ...AT, place: 'gate', mood: 'like', ...bad })).status, 400);
  assert.equal((await vote(null, 'like')).status, 401); assert.equal((await vote('x'.repeat(43), 'like')).status, 401);
});
it('places: five ideas each, which only their author and the admin can read; one that is done makes room', async (t) => {
  const { profiles, join, ask } = await start(t), anna = join('Anna'), b = join('Bernd').token, a = anna.token, idea = (text, who = a) => ask('POST', '/places/idea', who, { ...AT, text, heading: 1 });
  for (let i = 0; i < 5; i++) assert.equal((await idea(`Idee ${i}`)).ideas.length, i + 1);
  assert.equal((await idea('noch eine')).error, 'five'); assert.equal((await idea('  a ', b)).status, 400);
  assert.deepEqual((await ask('GET', '/places', b)).ideas, []);
  for (const who of [null, a, b]) assert.equal((await ask('GET', '/admin/places', who)).status, 401);
  const box = await ask('GET', '/admin/places', 'admin'), [one] = box.ideas; assert.equal(box.ideas.length, 5); assert.equal(one.nick, 'Anna'); assert.deepEqual([one.x, one.z, one.name], [10, -20, 'Pariser Platz']);
  // nobody takes away what belongs to somebody else
  await ask('DELETE', `/places/idea/${one.id}`, b); assert.equal((await ask('GET', '/places', a)).ideas.length, 5);
  assert.equal((await ask('PUT', `/admin/places/${one.id}`, a, { status: 'done' })).status, 401);
  await ask('PUT', `/admin/places/${one.id}`, 'admin', { status: 'done', reply: 'Gebaut!' });
  const mine = (await idea('jetzt geht es')).ideas; assert.equal(mine.length, 6); assert.deepEqual(mine.filter((i) => i.status === 'done').map((i) => i.reply), ['Gebaut!']);
  assert.equal((await ask('DELETE', `/places/idea/${mine[0].id}`, a)).ideas.length, 5);
  await ask('PUT', '/places/vote', a, { ...AT, place: 'gate', mood: 'like' }); assert.deepEqual((await ask('GET', '/admin/places', 'admin')).places.map((p) => [p.place, p.votes]), [['gate', { like: 1 }]]);
  // with the profile all of it goes
  profiles.remove(anna.id); assert.deepEqual(await ask('GET', '/admin/places', 'admin'), { status: 200, ok: true, ideas: [], places: [] });
});
