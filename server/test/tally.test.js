import { it } from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import { createGameServer } from '../src/index.js';
import { ProfileStore } from '../src/profiles.js';
import { PROTOCOL } from '../src/validate.js';
import { GAP, MOST, QUARTERS, quarterAt, Tally } from '../src/tally.js';

const H = 500_000 * 3_600_000, zero = QUARTERS.map(() => 0), only = (i, n) => zero.map((_, k) => (k === i ? n : 0));

it('tally: a vote goes to the district that is nearest', () => { QUARTERS.forEach(([x, z], i) => assert.equal(quarterAt(x + 40, z - 30), i)); });
it('tally: one person can only cast so many votes, and has all of them again in the next hour', () => {
  const t = new Tally(), [x, z] = QUARTERS[5]; assert.equal(t.vote('a', x, z, H), true); assert.equal(t.vote('a', x, z, H + GAP - 1), false); assert.equal(t.vote('b', x, z, H + 1), true);
  let n = 1; for (let i = 1; i < 200; i++) if (t.vote('a', x, z, H + i * GAP)) n++; assert.equal(n, MOST); assert.deepEqual(t.state(H + 1).votes, only(5, MOST + 1)); assert.deepEqual(t.state(H).last, zero);
  const next = H + 3_600_000; assert.deepEqual(t.state(next), { t: 'tally', hour: 500_001, votes: zero, last: only(5, MOST + 1) }); assert.equal(t.vote('a', ...QUARTERS[0], next), true); assert.deepEqual(t.state(next).votes, only(0, 1));
  // an hour in which nobody has done anything has no winner
  assert.deepEqual(t.state(next + 2 * 3_600_000).last, zero);
});
it('tally: is still known after a restart, and does not grow without end', () => {
  const store = new ProfileStore(null), a = new Tally(store.db); a.vote('a', ...QUARTERS[2], H); a.vote('b', ...QUARTERS[2], H); assert.deepEqual(new Tally(store.db).state(H + 5).votes, only(2, 2));
  for (let i = 1; i < 100; i++) a.vote('a', ...QUARTERS[1], H + i * 3_600_000); assert.ok(store.db.prepare('SELECT count(*) AS n FROM tally').get().n <= 50); assert.ok(a.hours.size <= 51); store.close();
});
it('tally: everybody in the city hears of a vote, it counts where the server believes the player to be, and whoever comes later hears of it as well', async (t) => {
  const server = createGameServer({ tallyMs: 20 }), { port } = await server.listen(0, '127.0.0.1'); t.after(() => server.close());
  const come = (name, at) => new Promise((yes, no) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`), heard = []; ws.once('error', no); ws.on('message', (d) => { const m = JSON.parse(d); if (m.t === 'tally') heard.push(m.votes); });
    ws.once('open', () => { ws.send(JSON.stringify({ t: 'tally' })); ws.send(JSON.stringify({ t: 'city', protocol: PROTOCOL, name, look: '{}' })); if (at) ws.send(JSON.stringify({ t: 'at', at: [at[0], 0, at[1], 0, 0, 1] })); yes({ heard, say: () => ws.send(JSON.stringify({ t: 'tally' })) }); });
  });
  const until = async (who, votes) => { for (let i = 0; i < 150; i++) { if (JSON.stringify(who.heard.at(-1)) === JSON.stringify(votes)) return; await new Promise((y) => setTimeout(y, 20)); } assert.deepEqual(who.heard.at(-1), votes); };
  const a = await come('Anna', QUARTERS[4]), b = await come('Bernd'); await until(a, zero); await until(b, zero); a.say(); await until(a, only(4, 1)); await until(b, only(4, 1));
  // nobody knows where Bernd is, so he has no vote
  b.say(); await new Promise((y) => setTimeout(y, 100)); const c = await come('Carla'); await until(c, only(4, 1));
});
