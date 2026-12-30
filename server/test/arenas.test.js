import { it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import { ProfileStore } from '../src/profiles.js';
import { ARENA, ARENAS } from '../src/catalog.js';
import { DAY, MINUTE, start } from './economy.kit.js';

const [A, B] = ARENAS.map((a) => a.id), { price, fee, share } = ARENA, NONE = '{"wallet":{"credits":0}}';
/** Somebody from level 2 on, with credits they have earned. */
const rich = (s, nick, n = 5000) => s.join(nick, { rich: n, xp: 100, save: NONE });
const buy = (p, arena = A, more = {}, key) => p.do('/arenas/buy', { arena, price, ...more }, key), enter = (p, arena = A, key) => p.do('/arenas/enter', { arena, fee }, key);
const of = async (p, id = A) => (await p.get('/arenas')).arenas.find((a) => a.id === id);
const mine = async (p) => (await p.get('/arenas')).mine;

it('arenas: every id once and as agreed', () => {
  assert.equal(new Set(ARENAS.map((a) => a.id)).size, ARENAS.length); for (const a of ARENAS) { assert.match(a.id, /^[a-z0-9-]{2,32}$/); assert.ok(a.name); }
  assert.ok(share > 0 && share < fee && ARENA.cap % share === 0);
});

it('buying: when many want it at the same moment one gets it, the others lose nothing', async (t) => {
  const s = await start(t), all = []; for (let i = 0; i < 8; i++) all.push(await rich(s, `Bieter ${i}`));
  const got = await Promise.all(all.map((p) => buy(p))); assert.equal(got.filter((r) => r.status === 200).length, 1); assert.equal(got.filter((r) => r.error === 'taken').length, 7);
  const winner = all[got.findIndex((r) => r.status === 200)]; for (const p of all) assert.equal(p.credits(), p === winner ? 5000 - price : 5000);
  assert.equal((await of(all[0])).owner, winner.nick); assert.equal((await s.ask('GET', '/arenas')).arenas[0].owner, winner.nick); assert.equal((await s.ask('GET', '/arenas')).mine, null); s.right();
});

it('buying: needs the credits, the level, the price that was seen and an arena that exists', async (t) => {
  const s = await start(t), poor = await rich(s, 'Arm', price - 1), fresh = await s.join('Neu', { rich: 5000 }), a = await rich(s, 'Anna');
  assert.equal((await buy(poor)).error, 'poor'); assert.equal((await buy(fresh)).error, 'level'); assert.equal((await of(a)).owner, null); assert.equal(poor.credits(), price - 1);
  for (const p of [1, 0, -price, String(price), null, undefined]) assert.equal((await buy(a, A, { price: p })).error, 'price', String(p));
  for (const id of ['x', '__proto__', null, undefined, 5, { a: 1 }, [A]]) for (const act of ['buy', 'extend', 'enter']) assert.equal((await a.do(`/arenas/${act}`, { arena: id, price, fee })).status, 404, `${act} ${id}`);
  assert.equal((await s.ask('POST', '/arenas/buy', null, { key: 'abcdefgh', arena: A, price })).status, 401); assert.equal(a.credits(), 5000);
  assert.equal((await buy(poor, A, { until: 1, owner: a.id })).error, 'poor'); s.right();
});

it('the week: safe for seven days, then until somebody pays, one arena each', async (t) => {
  const s = await start(t), { clock } = s, a = await rich(s, 'Anna'), b = await rich(s, 'Bernd'), { until } = await buy(a);
  assert.equal(until, clock.t + 7 * DAY); assert.equal((await buy(a)).error, 'own'); assert.equal((await buy(a, B)).error, 'one-arena'); assert.equal(a.credits(), 5000 - price);
  clock.t = until - 1; assert.equal((await buy(b)).error, 'taken'); assert.equal((await of(b)).open, false);
  clock.t = until; assert.equal((await of(b)).open, true); assert.equal((await of(b)).owner, 'Anna');
  clock.t += 30 * DAY; await enter(b); assert.equal((await mine(a)).total, share); // still hers
  assert.equal((await buy(b)).status, 200); assert.equal((await of(a)).owner, 'Bernd'); assert.equal(await mine(a), null); assert.equal((await mine(b)).total, 0); assert.equal(a.credits(), 5000 - price + share);
  // whoever has one whose week is over gives it up for another one
  assert.equal((await buy(a, B)).status, 200); clock.t += 7 * DAY; assert.equal((await buy(b, B)).status, 200); assert.equal((await of(a)).owner, null); assert.equal((await of(a, B)).owner, 'Bernd'); s.right();
});

it('extension: by the owner, in the last two days or later, once', async (t) => {
  const s = await start(t), { clock } = s, a = await rich(s, 'Anna'), b = await rich(s, 'Bernd'), { until } = await buy(a), extend = (p, more) => p.do('/arenas/extend', { arena: A, price, ...more });
  assert.equal((await extend(b)).error, 'not-yours'); clock.t = until - 2 * DAY - 1; assert.equal((await extend(a)).error, 'early'); assert.equal((await mine(a)).extend, false);
  clock.t += 1; assert.equal((await mine(a)).extend, true); assert.equal((await extend(a, { price: 1 })).error, 'price');
  const all = await Promise.all(Array.from({ length: 5 }, () => extend(a))); assert.deepEqual(all.map((r) => r.until ?? r.error).sort(), [until + 7 * DAY, 'early', 'early', 'early', 'early']); assert.equal(a.credits(), 5000 - 2 * price);
  clock.t = until + 1; assert.equal((await buy(b)).error, 'taken');
  // too late, but nobody has bought it: seven days from now
  clock.t = until + 20 * DAY; assert.equal((await extend(a)).until, clock.t + 7 * DAY); clock.t += 7 * DAY; await buy(b); assert.equal((await extend(a)).error, 'not-yours'); s.right();
});

it('entry: free without an owner and for the owner; otherwise the owner gets a share and the rest is gone', async (t) => {
  const s = await start(t), a = await rich(s, 'Anna'), b = await rich(s, 'Bernd', 100), broke = await s.join('Pleite', { save: NONE });
  assert.equal((await enter(b)).moved, 0); assert.equal(b.credits(), 100); await buy(a);
  assert.equal((await b.do('/arenas/enter', { arena: A, fee: 0 })).error, 'price'); assert.equal(b.credits(), 100); // it was free when they looked
  assert.equal((await enter(a)).moved, 0); assert.equal((await enter(broke)).error, 'poor'); assert.equal((await mine(a)).visits, 0);
  assert.equal((await enter(b)).moved, -fee); assert.equal(b.credits(), 100 - fee); assert.equal(a.credits(), 5000 - price + share); assert.equal(s.ledger.balance('fees'), fee - share);
  const m = await mine(a); assert.deepEqual([m.today, m.total, m.visitsToday, m.visits], [share, share, 1, 1]); assert.equal(await mine(b), null); s.right();
});

it('entry: the same request counts once', async (t) => {
  const s = await start(t), a = await rich(s, 'Anna'), b = await rich(s, 'Bernd', 100); await buy(a);
  const all = await Promise.all(Array.from({ length: 10 }, () => enter(b, A, 'one-and-the-same'))); assert.ok(all.every((r) => r.moved === -fee)); assert.equal(all.filter((r) => r.again).length, 9);
  assert.equal(b.credits(), 100 - fee); assert.equal((await mine(a)).visits, 1); assert.equal((await enter(b, B, 'one-and-the-same')).error, 'key');
  const c = await rich(s, 'Clara'), two = await Promise.all([1, 2].map(() => buy(c, B, {}, 'buy-this-once'))); assert.ok(two.every((r) => r.status === 200)); assert.equal(c.credits(), 5000 - price); s.right();
});

it('entry: the same visitor counts so many times a day, an arena brings so much a day, and a gift goes to nobody', async (t) => {
  const s = await start(t), { clock } = s, a = await rich(s, 'Anna'), b = await rich(s, 'Bernd'); await buy(a);
  for (let i = 0; i < ARENA.each + 2; i++) assert.equal((await enter(b)).moved, -fee);
  assert.equal((await mine(a)).today, ARENA.each * share); assert.equal((await mine(a)).visits, ARENA.each + 2); assert.equal(b.credits(), 5000 - (ARENA.each + 2) * fee);
  const gift = await s.join('Neu'); assert.equal((await enter(gift)).moved, -fee); assert.equal(gift.credits(), 100 - fee); assert.equal((await mine(a)).today, ARENA.each * share);
  for (let i = 0; i < ARENA.cap / share; i++) await enter(await rich(s, `Gast ${i}`, 50)); assert.equal((await mine(a)).today, ARENA.cap);
  clock.t += DAY; await enter(b); const m = await mine(a); assert.equal(m.today, share); assert.equal(m.total, ARENA.cap + share); assert.equal(m.visitsToday, 1); s.right();
});

it('an owner who goes, or from whom the admin takes it, leaves a free arena', async (t) => {
  const s = await start(t), a = await rich(s, 'Anna'), b = await rich(s, 'Bernd'), c = await rich(s, 'Clara'); await buy(a); await enter(c); s.clock.t += MINUTE;
  assert.equal((await s.ask('DELETE', '/profile', a.token)).status, 200); assert.equal((await of(b)).owner, null); assert.equal((await enter(c)).moved, 0); assert.equal((await buy(b)).status, 200); assert.equal((await mine(b)).visits, 0);
  assert.equal((await s.ask('DELETE', `/admin/arenas/${A}`, b.token)).status, 401); assert.equal((await s.ask('DELETE', `/admin/arenas/${A}`, 'admin')).status, 200); assert.equal((await s.ask('DELETE', `/admin/arenas/${A}`, 'admin')).status, 404);
  assert.equal((await of(b)).owner, null); assert.equal(b.credits(), 5000 - price); s.right();
});

it('all credits together stay explainable, and everything is there after a restart', async (t) => {
  const dir = mkdtempSync(path(tmpdir(), 'pk-arena-')), store = new ProfileStore(dir), s = await start(t, { store }), a = await rich(s, 'Anna'), b = await rich(s, 'Bernd'); await buy(a); s.clock.t += MINUTE; await enter(b);
  const was = await a.get('/arenas'); s.right(); assert.equal(a.credits() + b.credits() + s.ledger.balance('fees'), 10_000 - price);
  // a second server on the same files, as after a restart
  const next = await start(t, { store: new ProfileStore(dir) }); t.after(() => rmSync(dir, { recursive: true, force: true })); next.clock.t = s.clock.t;
  assert.deepEqual(await next.ask('GET', '/arenas', a.token), was); assert.equal((await next.ask('POST', '/arenas/buy', b.token, { key: 'after-restart', arena: A, price })).error, 'taken'); next.right();
});
