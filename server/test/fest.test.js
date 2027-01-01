import { it } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createGameServer } from '../src/index.js';
import { City } from '../src/city.js';
import { FEST, FIGHTS, festOn, resultOf, SQUARES } from '../src/catalog.js';
import { PROTOCOL, validateMessage } from '../src/validate.js';
import { DAY, start } from './economy.kit.js';

/** the pig on the first square; after it come the rain of files, the bear, the vote, and the hole */
const N = 45 * 88_001, BEGAN = (N * FEST.every + FEST.begins) * 1000, [X, Z, R] = SQUARES[0], at = (x, z) => [x, 0, z, 0, 0, 1];
const city = (...names) => { const c = new City(); for (const n of names) { c.enter(n, { name: n, look: '{}', build: null }); c.move(n, at(X, Z), BEGAN); } return c; };

it('fest: the clock says when and where, and the square before is another one', () => {
  assert.equal(festOn(BEGAN - 1), null); assert.deepEqual(festOn(BEGAN), { n: N, began: BEGAN, x: X, z: Z, r: R }); assert.equal(festOn(BEGAN + (FEST.lasts + FEST.after) * 1000), null);
  const seen = Array.from({ length: SQUARES.length }, (_, i) => { const f = festOn(BEGAN + i * FEST.every * 1000); return `${f.x} ${f.z}`; }); assert.equal(new Set(seen).size, SQUARES.length);
});
it('fest: only whoever is there counts, only while it runs, and nobody twice at once', () => {
  const c = city('a'), t = BEGAN + 5000; assert.equal(c.hunted(null, t), null);
  assert.equal(c.touch('b', N, t), false); assert.equal(c.touch('a', N + 1, t), false); assert.equal(c.touch('a', N, BEGAN - 1), false); assert.equal(c.touch('a', N, BEGAN + FEST.lasts * 1000 + 1), false);
  c.move('a', at(X + R + FEST.beside + 1, Z), t); assert.equal(c.touch('a', N, t), false); c.move('a', at(X + R + FEST.beside - 1, Z), t); assert.equal(c.touch('a', N, t), true);
  assert.equal(c.touch('a', N, t + 1000), false); assert.equal(c.touch('a', N, t + 1500), true); assert.deepEqual(c.hunted('a', t + 1500), { t: 'fest', n: N, sum: 2, goal: 10, by: 1 });
  assert.equal(c.hunted(null, BEGAN + 400_000), null);
});
it('fest: the more join in, the more it takes, and when it is full nothing counts any more', () => {
  const c = city('a', 'b'); let t = BEGAN; for (let i = 0; i < 8; i++) { t += 2000; assert.equal(c.touch('a', N, t), true); assert.equal(c.touch('b', N, t), true); }
  const h = c.hunted('b', t); assert.equal(h.goal, 16); assert.equal(h.sum, 16); assert.equal(h.won, 16); assert.equal(c.touch('a', N, t + 5000), false);
  // the next one begins at nothing
  const next = BEGAN + FEST.every * 1000 + 100, f = festOn(next); c.move('a', at(f.x, f.z), next); assert.equal(c.touch('a', N + 1, next, 0), true); assert.equal(c.hunted('a', next).sum, 1);
});
it('fest: a file counts once, whoever is first, only while it is there, and never without its number', () => {
  const c = city('a', 'b'), n = N + 1, began = BEGAN + FEST.every * 1000, f = festOn(began), t = began + 20_000; for (const p of ['a', 'b']) c.move(p, at(f.x, f.z), t);
  assert.equal(c.touch('a', n, t), false); assert.equal(c.touch('a', n, t, 10), true); assert.deepEqual(c.hunted('a', t), { t: 'fest', n, sum: 1, goal: 10, by: 1, file: 10 });
  assert.equal(c.touch('b', n, t, 10), false); assert.deepEqual(c.hunted(null, t), { t: 'fest', n, sum: 1, goal: 10, gone: [10] });
  // not thrown yet, and gone again; the one that was refused costs nobody anything
  assert.equal(c.touch('b', n, t, 21), false); assert.equal(c.touch('b', n, t, 0), false); assert.equal(c.touch('b', n, t, 11), true); assert.deepEqual(c.hunted('b', t), { t: 'fest', n, sum: 2, goal: 16, by: 2, file: 11 });
  // the pig has no files, and neither has the bear, which counts without them
  const p = city('a'); assert.equal(p.touch('a', N, BEGAN + 5000, 3), false);
  const bear = N + 2, b = festOn(BEGAN + 2 * FEST.every * 1000), then = b.began + 5000; p.move('a', at(b.x, b.z), then); assert.equal(p.touch('a', bear, then, 3), false); assert.equal(p.touch('a', bear, then), true);
  // the gold in the hole is not numbered either
  const hole = N + 4, h = festOn(BEGAN + 4 * FEST.every * 1000), now = h.began + 5000; p.move('a', at(h.x, h.z), now); assert.equal(p.touch('a', hole, now, 0), false); assert.equal(p.touch('a', hole, now), true);
});
/** The vote of this round, with people on its square. */
const VOTE = N + 3, HALL = festOn(BEGAN + 3 * FEST.every * 1000), hall = (...names) => { const c = city(...names); for (const p of names) c.move(p, at(HALL.x, HALL.z), HALL.began); return c; };
it('fest: a vote counts at each of its three doors, as often as somebody comes back, and at no other', () => {
  const c = hall('a', 'b'), t = HALL.began + 5000; assert.equal(c.touch('a', VOTE, t), false); assert.equal(c.touch('a', VOTE, t, 3), false); assert.equal(c.touch('a', VOTE, t, 2), true); assert.deepEqual(c.hunted('a', t), { t: 'fest', n: VOTE, sum: 1, goal: 10, votes: [0, 0, 1], by: 1, file: 2 });
  assert.equal(c.touch('a', VOTE, t + 1000, 2), false); assert.equal(c.touch('a', VOTE, t + 2000, 2), true); assert.equal(c.touch('b', VOTE, t + 2000, 0), true); assert.deepEqual(c.hunted(null, t + 2000), { t: 'fest', n: VOTE, sum: 3, goal: 16, votes: [1, 0, 2] });
  assert.equal(c.law, null);
});
it('fest: what was decided holds for everybody who comes in later, but not for ever', (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: HALL.began }); const c = hall('a'); let now = HALL.began; for (let i = 0; i < 10; i++) { now += 2000; assert.equal(c.touch('a', VOTE, now, i < 6 ? 0 : 1), true); }
  t.mock.timers.setTime(now + 30_000); c.enter('z', { name: 'z', look: '{}', build: null }); assert.deepEqual(c.people('z').law, { n: VOTE, gate: 0, ago: 30 }); t.mock.timers.setTime(now + FEST.holds * 1000); assert.equal('law' in c.people('z'), false);
});
it('fest: who has as many for as against has lost, and abstentions only win with more than anything else', () => {
  assert.deepEqual([[6, 4, 0], [5, 5, 0], [4, 6, 0], [3, 3, 4], [4, 2, 4], [0, 0, 0]].map(resultOf), [0, 1, 1, 2, 0, 1]);
});
it('fest: nothing but the number of a show gets through', () => {
  for (const n of ['1', -1, 1.5, null, undefined, [1], 1e12]) assert.equal(validateMessage({ t: 'fest', n }).ok, false, String(n));
  assert.deepEqual(validateMessage({ t: 'fest', n: 5, sum: 99, paid: 1e6 }).msg, { t: 'fest', n: 5 }); assert.deepEqual(validateMessage({ t: 'fest', n: 5, file: 7 }).msg, { t: 'fest', n: 5, file: 7 });
  for (const file of ['1', -1, 1.5, null, [1], 1000]) assert.equal(validateMessage({ t: 'fest', n: 5, file }).ok, false, String(file));
});
it('fest: it is paid once for each show, so often a day, and never to somebody without a profile', async (t) => {
  const { join, eco, clock, right } = await start(t), a = await join('Anna'), { win, day, each } = FIGHTS.fest, had = a.credits();
  assert.equal(eco.fest(null), 0); assert.equal(eco.fest('nobody'), 0); assert.equal(eco.fest(a.id), win); assert.equal(eco.fest(a.id), 0); assert.equal((await a.do('/wallet/claim', { kind: 'fest', won: true })).status, 403);
  let got = win; for (let i = 0; i < day + 3; i++) { clock.t += each * 1000 + 1; got += eco.fest(a.id); } assert.equal(got, win * day); assert.equal(a.credits(), had + got);
  clock.t += DAY; assert.equal(eco.fest(a.id), win); right();
});
it('fest: everybody in the city hears of a touch, who comes later as well, and whoever is not in the city is refused', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: BEGAN + 3000 });
  const server = createGameServer(), { port } = await server.listen(0, '127.0.0.1'); t.after(() => server.close());
  const join = () => new Promise((yes, no) => { const ws = new WebSocket(`ws://127.0.0.1:${port}`), heard = [], waits = new Set(); ws.on('message', (d) => { heard.push(JSON.parse(d)); for (const w of [...waits]) w(); }); ws.once('error', no); ws.once('open', () => yes({ say: (m) => ws.send(JSON.stringify(m)), hear: (kind) => new Promise((ok, bad) => { const timer = setTimeout(() => bad(new Error(`not heard: ${kind}`)), 3000), look = () => { const i = heard.findIndex((m) => m.t === kind); if (i >= 0) { clearTimeout(timer); waits.delete(look); ok(heard.splice(i, 1)[0]); } }; waits.add(look); look(); }) })); });
  const come = async (name) => { const c = await join(); c.say({ t: 'city', protocol: PROTOCOL, name, look: '{}' }); c.me = await c.hear('city'); assert.equal(c.me.fests, 3); c.say({ t: 'at', at: at(X, Z) }); return c; };
  const a = await come('Anna'), b = await come('Bernd'); a.say({ t: 'fest', n: N }); const hit = { t: 'fest', n: N, sum: 1, goal: 10, by: a.me.you };
  assert.deepEqual(await a.hear('fest'), hit); assert.deepEqual(await b.hear('fest'), hit);
  const c = await come('Carla'); assert.deepEqual(await c.hear('fest'), { t: 'fest', n: N, sum: 1, goal: 10 });
  // full: only whoever has helped is told what they get, and without a profile that is nothing
  for (let i = 1; i < 10; i++) { t.mock.timers.setTime(BEGAN + 3000 + i * 2000); a.say({ t: 'fest', n: N }); const m = await a.hear('fest'), o = await b.hear('fest'); assert.equal(m.sum, i + 1); assert.equal('paid' in o, false); if (i === 9) { assert.equal(m.won, 21); assert.equal(m.paid, 0); } }
  const d = await join(); d.say({ t: 'fest', n: N }); assert.equal((await d.hear('error')).code, 'not-in-city');
});
