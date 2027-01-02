import { it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join as path } from 'node:path';
import { ProfileStore } from '../src/profiles.js';
import { PlaceStore } from '../src/places.js';
import { BANK, Ledger, purse } from '../src/ledger.js';
import { CHALLENGES, DAY_CAP, EGGS, FIGHTS, FILES, ITEMS, calm, feeOf, levelOf, priceRange, weekOf } from '../src/catalog.js';
import { DAY, MINUTE, start } from './economy.kit.js';

it('wallet: takes over what lay in the browser, once and at most 2000, otherwise 100', async (t) => {
  const { join, right, profiles } = await start(t);
  for (const [credits, want] of [[340, 340], [999_999, 2000], [-5, 0], [12.9, 12], ['50', 100], [undefined, 100], [null, 100]]) {
    const p = await join(`Anna${want}${typeof credits}`.slice(0, 14), { save: JSON.stringify({ wallet: { credits } }) }), w = await p.get('/wallet');
    assert.equal(w.credits, want); assert.equal(w.gift, want); assert.equal(w.level, 1);
    profiles.keep(p.id, '{"wallet":{"credits":1500}}', 1); assert.equal((await p.get('/wallet')).credits, want);
  }
  assert.equal((await join('Leer', { save: '{"wallet":{"credits":1e999}}' })).credits(), 100);
  right();
});

it('ledger: nobody can change or take away a line, not even with the database in hand', async (t) => {
  const { join, profiles, ledger } = await start(t); await join('Anna');
  assert.throws(() => profiles.db.exec('UPDATE ledger SET amount = 5'), /only added to/); assert.throws(() => profiles.db.exec('DELETE FROM ledger'), /only added to/);
  for (const n of [0, -5, 1.5, NaN, Infinity, '5', 2 ** 60]) assert.throws(() => ledger.tx(() => ledger.move(BANK, 'p:x', n, 'test', 1)), String(n));
  assert.throws(() => profiles.db.exec("UPDATE account SET balance = -1 WHERE id <> 'bank'"), /CHECK/);
});

it('earning: the server says how much, how often and how soon again', async (t) => {
  const { join, clock, right } = await start(t), a = await join('Anna');
  assert.equal((await a.do('/wallet/claim', { kind: 'boss', won: true, amount: 5000 })).moved, 30);
  const soon = await a.do('/wallet/claim', { kind: 'fight', won: true }); assert.equal(soon.error, 'soon'); assert.equal(soon.wait, 20_000);
  clock.t += 20_000; assert.equal((await a.do('/wallet/claim', { kind: 'fight', won: true })).wallet.credits, 140);
  for (const bad of [{ kind: 'x' }, { kind: '__proto__', won: true }, { kind: 'constructor', won: true }, { kind: 'fight' }, { kind: 'fight', won: 1 }, { kind: ['fight'], won: true }, { kind: 'file', won: true, file: 'nope' }, { kind: 'file', won: false, file: 'tor' }, { kind: 'set', won: true, file: 'tor' }]) assert.equal((await a.do('/wallet/claim', bad)).status, 400, JSON.stringify(bad));
  clock.t += MINUTE; assert.equal((await a.do('/wallet/claim', { kind: 'file', won: true, file: 'tor' })).moved, 30);
  clock.t += MINUTE; assert.equal((await a.do('/wallet/claim', { kind: 'file', won: true, file: 'tor' })).error, 'again');
  // the end of the story of the light: once for each player, however late they ask again
  clock.t += MINUTE; for (const bad of [{ kind: 'tale', won: true }, { kind: 'tale', won: true, file: 'tor' }, { kind: 'tale', won: false, file: 'licht' }]) assert.equal((await a.do('/wallet/claim', bad)).status, 400, JSON.stringify(bad));
  assert.equal((await a.do('/wallet/claim', { kind: 'tale', won: true, file: 'licht' })).moved, 60);
  clock.t += MINUTE; assert.equal((await a.do('/wallet/claim', { kind: 'tale', won: true, file: 'licht' })).error, 'again');
  clock.t += MINUTE; assert.equal((await a.do('/wallet/claim', { kind: 'tale', won: true, file: 'lobby' })).moved, 60);
  clock.t += MINUTE; assert.equal((await a.do('/wallet/claim', { kind: 'tale', won: true, file: 'lobby' })).error, 'again');
  for (let i = 0; i < FIGHTS.masked.day; i++) { clock.t += MINUTE; assert.equal((await a.do('/wallet/claim', { kind: 'masked', won: true })).status, 200); }
  clock.t += MINUTE; assert.equal((await a.do('/wallet/claim', { kind: 'masked', won: true })).error, 'day');
  // all kinds together
  let last; for (let i = 0; i < 40; i++) { clock.t += MINUTE; const kind = ['attacked', 'provoked', 'offered', 'rival'][i % 4]; last = await a.do('/wallet/claim', { kind, won: true }); if (last.status !== 200) break; }
  assert.equal(last.error, 'day'); const { earned } = (await a.get('/wallet')).today; assert.ok(earned <= DAY_CAP && earned > DAY_CAP - 35, String(earned));
  clock.t += DAY; assert.equal((await a.do('/wallet/claim', { kind: 'masked', won: true })).status, 200);
  assert.ok(FILES.length === 32); right();
});

it('a whole district: only when all of its odd things are written down, once, and also for somebody who hands them in late', async (t) => {
  const { join, clock, right, eco } = await start(t), a = await join('Anna'), b = await join('Bernd'), north = Object.keys(EGGS).filter((id) => EGGS[id][0] === 'nord'), set = (p, file = 'satz-nord') => p.do('/wallet/claim', { kind: 'set', won: true, file }), find = async (p, file) => { clock.t += MINUTE; return p.do('/wallet/claim', { kind: 'file', won: true, file }); };
  assert.equal(north.length, 4); const none = await set(a); assert.equal(none.status, 409); assert.equal(none.error, 'missing'); assert.deepEqual(none.missing, north);
  for (const id of north.slice(1)) assert.equal((await find(a, id)).moved, 30);
  assert.deepEqual((await set(a)).missing, [north[0]]); assert.equal(a.credits(), 190);
  // the day is full: what is refused is not written down, and counts as soon as it is taken
  eco.ledger.tx(() => eco.ledger.move(BANK, purse(a.id), DAY_CAP - 100, 'win:test', clock.t)); assert.equal((await find(a, north[0])).error, 'day'); assert.deepEqual((await set(a)).missing, [north[0]]);
  clock.t += DAY; assert.equal((await find(a, north[0])).moved, 30); assert.equal((await set(a)).error, 'soon'); clock.t += MINUTE;
  assert.equal((await set(a)).moved, 100); clock.t += MINUTE; assert.equal((await set(a)).error, 'again'); assert.equal((await set(a, 'satz-ost')).error, 'missing');
  assert.deepEqual((await set(b)).missing, north); right();
});

it('losing costs what there is and no more; what a robot offers has a fixed price', async (t) => {
  const { join, right } = await start(t), a = await join('Anna', { save: '{"wallet":{"credits":50}}' });
  assert.equal((await a.do('/wallet/claim', { kind: 'masked', won: false })).moved, -45); assert.equal((await a.do('/wallet/claim', { kind: 'masked', won: false })).moved, -5); assert.equal((await a.do('/wallet/claim', { kind: 'masked', won: false })).moved, 0);
  const none = await a.do('/wallet/spend', { kind: 'tip' }); assert.equal(none.status, 402); assert.equal(none.error, 'poor');
  const b = await join('Bernd'); for (const [kind, price] of Object.entries({ tip: 5, tour: 10, rival: 10, file: 20, energy: 30, vending: 5, stall: 10 })) assert.equal((await b.do('/wallet/spend', { kind, price: 1 })).moved, -price);
  assert.equal(b.credits(), 10); assert.equal((await b.do('/wallet/spend', { kind: 'taxi' })).error, 'poor'); assert.equal((await b.do('/wallet/spend', { kind: 'toString' })).status, 400); right();
});

it('the same request twice is done once; the same key for something else is refused', async (t) => {
  const { join, right, ask } = await start(t), a = await join('Anna'), b = await join('Bernd');
  const all = await Promise.all(Array.from({ length: 20 }, () => a.do('/wallet/spend', { kind: 'tip' }, 'the-same-key'))); assert.equal(a.credits(), 95); assert.equal(all.filter((r) => r.again).length, 19); assert.ok(all.every((r) => r.moved === -5));
  assert.equal((await a.do('/wallet/spend', { kind: 'taxi' }, 'the-same-key')).error, 'key'); assert.equal((await a.do('/wallet/claim', { kind: 'tip' }, 'the-same-key')).error, 'key');
  // it belongs to one player, and what was refused can be sent again
  assert.equal((await b.do('/wallet/spend', { kind: 'tip' }, 'the-same-key')).moved, -5);
  for (const key of [undefined, 5, '', 'short', 'x'.repeat(65), 'with space', null]) assert.equal((await ask('POST', '/wallet/spend', a.token, { key, kind: 'tip' })).error, 'key');
  for (const body of ['', '[]', '5', 'nonsense', '{"__proto__":{"key":"abcdefgh"},"kind":"tip"}']) assert.equal((await ask('POST', '/wallet/spend', a.token, body)).status, 400, body);
  assert.equal((await ask('POST', '/wallet/spend', a.token, { key: 'abcdefgh', kind: 'x'.repeat(20_000) })).status, 413);
  assert.equal((await ask('POST', '/wallet/spend', null, { key: 'abcdefgh', kind: 'tip' })).status, 401); assert.equal(a.credits(), 95); right();
});

it('history: page by page, the newest first, only the own one', async (t) => {
  const { join, right } = await start(t), a = await join('Anna', { rich: 1000 }); await join('Bernd', { rich: 77 });
  for (let i = 0; i < 60; i++) await a.do('/wallet/spend', { kind: 'tip' });
  const one = await a.get('/wallet/history'), two = await a.get(`/wallet/history?before=${one.next}`); assert.equal(one.list.length, 50); assert.equal(two.list.length, 12); assert.equal(two.next, null);
  assert.equal([...one.list, ...two.list].reduce((n, e) => n + e.amount, 0), a.credits()); assert.ok(one.list.every((e, i, l) => !i || e.id < l[i - 1].id));
  for (const before of ['x', '-1', '1.5', '1e99']) assert.equal((await a.get(`/wallet/history?before=${before}`)).status, 400); right();
});

it('jobs: paid once, to whoever has begun it, not too fast, not too late, not too often', async (t) => {
  const { join, clock, right } = await start(t), a = await join('Anna'), b = await join('Bernd'), begin = async () => (await a.do('/jobs/start', { kind: 'parcel' })).id;
  assert.equal((await a.do('/jobs/start', { kind: 'rob' })).status, 400);
  let id = await begin(); assert.equal((await a.do('/jobs/done', { id })).error, 'soon'); clock.t += 10_000; assert.equal((await b.do('/jobs/done', { id })).error, 'job');
  const all = await Promise.all(Array.from({ length: 10 }, () => a.do('/jobs/done', { id }))); assert.equal(all.filter((r) => r.status === 200).length, 1); assert.equal(a.credits(), 130);
  id = await begin(); clock.t += 15 * MINUTE + 1; assert.equal((await a.do('/jobs/done', { id })).error, 'late');
  // several at once do not run side by side
  const first = await begin(), second = await begin(); clock.t += 11_000; assert.equal((await a.do('/jobs/done', { id: first })).error, 'job'); assert.equal((await a.do('/jobs/done', { id: second })).status, 200);
  for (let i = 2; i < 20; i++) { id = await begin(); clock.t += 11_000; assert.equal((await a.do('/jobs/done', { id })).left, 19 - i); }
  assert.equal((await a.do('/jobs/start', { kind: 'lost' })).error, 'day'); clock.t += DAY; assert.equal((await a.do('/jobs/start', { kind: 'lost' })).status, 200);
  for (const id of [null, 5, {}, '']) assert.equal((await a.do('/jobs/done', { id })).status, 404); right();
});

it('shop: a catalog of things that exist once, cost whole credits and change no fight', () => {
  assert.ok(ITEMS.length >= 24); assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length); assert.equal(new Set(ITEMS.map((i) => i.name)).size, ITEMS.length);
  for (const i of ITEMS) { assert.ok(Number.isInteger(i.price) && i.price > 0 && i.level >= 1); assert.match(i.id, /^[a-z-]+$/); if (i.kind === 'upgrade') { assert.equal(i.trade, false); assert.ok(i.effect); } else assert.equal(i.effect, undefined); }
  for (const kind of ['skin', 'colour', 'pattern', 'accessory', 'emote', 'title', 'upgrade']) assert.ok(ITEMS.some((i) => i.kind === kind), kind);
});

it('shop: buying, wearing one of each kind, a level that is needed', async (t) => {
  const { join, right } = await start(t), a = await join('Anna', { rich: 3000, xp: 0 }), b = await join('Bernd', { rich: 3000, xp: 2000 });
  assert.equal((await a.do('/shop/buy', { item: 'skin-aktenwolf' })).error, 'level');
  const all = await Promise.all(Array.from({ length: 8 }, () => b.do('/shop/buy', { item: 'farbe-beamtenbeige' }))); assert.equal(all.filter((r) => r.status === 200).length, 1); assert.ok(all.filter((r) => r.status !== 200).every((r) => r.error === 'owned')); assert.equal(b.credits(), 3020);
  await b.do('/shop/buy', { item: 'farbe-spreegruen' }); await b.do('/shop/wear', { kind: 'colour', item: 'farbe-beamtenbeige' });
  assert.deepEqual((await b.do('/shop/wear', { kind: 'colour', item: 'farbe-spreegruen' })).things.filter((o) => o.worn).map((o) => o.item), ['farbe-spreegruen']);
  assert.ok((await b.do('/shop/wear', { kind: 'colour', item: null })).things.every((o) => !o.worn));
  assert.equal((await b.do('/shop/wear', { kind: 'skin', item: 'farbe-spreegruen' })).status, 400); assert.equal((await b.do('/shop/wear', { kind: 'skin', item: 'skin-aktenwolf' })).status, 404); assert.equal((await b.do('/shop/wear', { kind: 'upgrade', item: 'plus-idee' })).status, 400);
  for (const item of [undefined, 'x', { a: 1 }, '__proto__']) assert.equal((await b.do('/shop/buy', { item })).status, 404);
  const { items, things } = await b.get('/shop'); assert.equal(items.length, ITEMS.length); assert.equal(things.length, 2); right();
});

it('shop: one more open idea for whoever has bought it', async (t) => {
  const { join, eco, profiles } = await start(t), a = await join('Anna', { rich: 1000, xp: 500 }), places = new PlaceStore(profiles), add = () => places.add(a.id, { text: 'x', name: '', x: 0, z: 0, heading: 0 }, 1, eco.ideas(a.id, 5));
  for (let i = 0; i < 5; i++) assert.equal(add(), null);
  assert.equal(add(), 'five'); assert.equal((await a.do('/shop/buy', { item: 'plus-idee' })).bound, true); assert.equal(add(), null); assert.equal(add(), 'five');
});

/** Somebody who may trade, with something to sell that was paid with earned credits. */
async function seller(s, nick, item = 'farbe-beamtenbeige') {
  const p = await s.join(nick, { rich: 2000, xp: 2000, save: '{"wallet":{"credits":0}}' }); assert.equal((await p.do('/shop/buy', { item })).bound, false); return p;
}

it('market: a thing changes hands once, the seller gets the price without the fee', async (t) => {
  const s = await start(t), { join, right, ledger } = s, a = await seller(s, 'Anna'), before = a.credits(), item = 'farbe-beamtenbeige';
  const o = await a.do('/market/offer', { item, price: 100 }); assert.equal(o.fee, 5); assert.deepEqual((await a.get('/shop')).things, []); assert.equal((await a.do('/shop/buy', { item })).error, 'owned'); assert.equal((await a.do('/market/offer', { item, price: 100 })).status, 404);
  assert.equal((await a.do('/market/buy', { id: o.id, price: 100 })).error, 'own');
  const buyers = []; for (let i = 0; i < 6; i++) buyers.push(await join(`Käufer ${i}`, { rich: 500 }));
  assert.equal((await buyers[0].do('/market/buy', { id: o.id, price: 99 })).error, 'price');
  const all = await Promise.all(buyers.map((b) => b.do('/market/buy', { id: o.id, price: 100 }))); assert.equal(all.filter((r) => r.status === 200).length, 1); assert.equal(all.filter((r) => r.error === 'offer').length, 5);
  assert.equal(a.credits(), before + 95); assert.equal(ledger.balance('fees'), 5); assert.equal(buyers.reduce((n, b) => n + b.credits(), 0), 6 * 600 - 100); right();
});

it('market: prices in whole credits within limits, nothing that is bound, not without the level', async (t) => {
  const s = await start(t), { join, right } = s, a = await seller(s, 'Anna'), item = 'farbe-beamtenbeige', [least, most] = priceRange(ITEMS.find((i) => i.id === item));
  for (const price of [least - 1, most + 1, 0, -5, 50.5, '50', null, undefined, 1e30]) assert.equal((await a.do('/market/offer', { item, price })).error, 'price', String(price));
  assert.equal((await a.do('/market/offer', { item, price: least })).status, 200);
  await a.do('/shop/buy', { item: 'titel-sachbearbeiter' }); assert.equal((await a.do('/market/offer', { item: 'titel-sachbearbeiter', price: 100 })).error, 'bound');
  // what was a gift cannot reach somebody else: not as credits and not as a thing
  const b = await join('Bernd', { save: '{"wallet":{"credits":2000}}' }), o = (await b.get('/market')).offers[0]; assert.equal((await b.do('/market/buy', { id: o.id, price: o.price })).error, 'gift');
  assert.equal((await b.do('/shop/buy', { item: 'zubehoer-aktenkoffer' })).bound, true); assert.equal((await b.do('/market/offer', { item: 'zubehoer-aktenkoffer', price: 200 })).error, 'level');
  assert.deepEqual([1, 19, 20, 39, 40, 2400].map(feeOf), [1, 1, 1, 1, 2, 120]); right();
});

it('market: withdrawn or after seven days it is back; lists have pages and filters', async (t) => {
  const s = await start(t), { join, clock, right, ask } = s, a = await seller(s, 'Anna'), item = 'farbe-beamtenbeige', b = await join('Bernd', { rich: 500 });
  let o = await a.do('/market/offer', { item, price: 50 }); assert.equal((await b.do('/market/withdraw', { id: o.id })).status, 404);
  await a.do('/market/withdraw', { id: o.id }); assert.equal((await a.do('/market/withdraw', { id: o.id })).status, 404); assert.equal((await a.get('/shop')).things.length, 1);
  o = await a.do('/market/offer', { item, price: 50 }); clock.t += 7 * DAY; assert.equal((await b.do('/market/buy', { id: o.id, price: 50 })).status, 404); assert.equal((await a.get('/shop')).things.length, 1);
  for (let i = 0; i < 25; i++) { const p = await seller(s, `Händler ${i}`, i % 2 ? 'muster-karo' : item); assert.equal((await p.do('/market/offer', { item: i % 2 ? 'muster-karo' : item, price: 40 + i })).status, 200); }
  const one = await b.get('/market?sort=price'); assert.equal(one.offers.length, 20); assert.equal(one.offers[0].price, 40); assert.equal(one.next, 1); assert.equal((await b.get('/market?page=1')).offers.length, 5); assert.equal((await b.get('/market?kind=pattern')).offers.length, 12); assert.equal((await b.get(`/market?item=${item}`)).offers.length, 13);
  for (const q of ['kind=x', "item=';--", 'sort=x', 'page=-1', 'page=1.5', 'page=1e9']) assert.equal((await b.get(`/market?${q}`)).status, 400, q);
  const shown = one.offers[0]; assert.deepEqual(Object.keys(shown).sort(), ['at', 'id', 'item', 'kind', 'price', 'seller', 'until']); assert.equal((await ask('DELETE', `/admin/offers/${shown.id}`, b.token)).status, 401); assert.equal((await ask('DELETE', `/admin/offers/${shown.id}`, 'admin')).status, 200); assert.equal((await b.do('/market/buy', { id: shown.id, price: 40 })).status, 404); right();
});

it('market: ten open offers each, three deals a day between the same two', async (t) => {
  const s = await start(t), { clock, right } = s, a = await seller(s, 'Anna'), b = await seller(s, 'Bernd'), things = ITEMS.filter((i) => i.trade && i.price <= 300 && i.level <= 5).map((i) => i.id);
  s.ledger.tx(() => { for (const p of [a, b]) s.ledger.move(BANK, purse(p.id), 9000, 'test', clock.t); });
  const offers = []; for (const item of things) { await a.do('/shop/buy', { item }); offers.push(await a.do('/market/offer', { item, price: priceRange(ITEMS.find((i) => i.id === item))[0] })); }
  assert.ok(things.length > 10); assert.equal(offers.filter((o) => o.status === 200).length, 10); assert.equal(offers[10].error, 'many');
  const free = offers.slice(0, 10).filter((o) => o.item !== 'farbe-beamtenbeige'), got = await Promise.all(free.map((o) => b.do('/market/buy', { id: o.id, price: o.price }))); assert.equal(got.filter((r) => r.status === 200).length, 3); assert.ok(got.filter((r) => r.status !== 200).every((r) => r.error === 'pair'));
  clock.t += DAY; assert.equal((await b.do('/market/buy', { id: free[8].id, price: free[8].price })).status, 200); right();
});

it('event: the week by ISO 8601, a goal for everybody, paid once to whoever took part', async (t) => {
  for (const [day, id] of [['2026-12-29', '2026-W53'], ['2027-01-03', '2026-W53'], ['2027-01-04', '2027-W01'], ['2024-12-30', '2025-W01'], ['2021-01-01', '2020-W53'], ['2026-01-01', '2026-W01']]) assert.equal(weekOf(Date.parse(`${day}T23:59:59Z`)).id, id, day);
  assert.equal(new Set([0, 1, 2].map((i) => CHALLENGES[weekOf(i * 7 * DAY).n % CHALLENGES.length].id)).size, 3);
  const { join, clock, ledger, right } = await start(t);
  while (CHALLENGES[weekOf(clock.t).n % CHALLENGES.length].id !== 'botendienst') clock.t += 7 * DAY;
  const a = await join('Anna'), b = await join('Bernd'), week = weekOf(clock.t).id, work = (p, n) => ledger.tx(() => { for (let i = 0; i < n; i++) ledger.move(BANK, purse(p.id), 30, 'job', clock.t, { xp: 30 }); });
  work(a, 57); work(b, 2); assert.equal((await a.do('/events/claim', { week })).error, 'goal'); work(b, 0); work(a, 1);
  assert.equal((await b.do('/events/claim', { week })).error, 'goal'); // the goal is reached, but two jobs are too few
  const all = await Promise.all(Array.from({ length: 5 }, () => a.do('/events/claim', { week }))); assert.equal(all.filter((r) => r.moved === 100).length, 1); assert.equal(all.filter((r) => r.error === 'again').length, 4);
  const e = (await b.get('/events')).now; assert.equal(e.done, 60); assert.equal(e.mine, 2); assert.deepEqual(e.board.map((r) => [r.nick, r.points, r.you]), [['Anna', 58, false], ['Bernd', 2, true]]);
  work(b, 1); clock.t += 7 * DAY; assert.equal((await b.do('/events/claim', { week })).moved, 100); clock.t += 7 * DAY; assert.equal((await (await join('Clara')).do('/events/claim', { week })).status, 404); right();
});

it('level: from what is in the ledger', () => { assert.deepEqual([0, 99, 100, 399, 400, 900, 1e9].map(levelOf), [1, 1, 2, 2, 3, 4, 50]); });

it('calm: the memorials of the city, and not the streets', () => {
  for (const [x, z] of [[-60, 560], [-473, 252], [1505, 26], [331, 1386], [-60, 700]]) assert.equal(calm(x, z), true, `${x} ${z}`);
  for (const [x, z] of [[-22, 296], [740, -116], [628, 334]]) assert.equal(calm(x, z), false, `${x} ${z}`);
});

it('a profile that goes leaves the ledger whole, and everything is there after a restart', async (t) => {
  const dir = mkdtempSync(path(tmpdir(), 'pk-eco-'));
  const first = new ProfileStore(dir), ledger = new Ledger(first), id = first.create('Anna', '{}', 1); ledger.tx(() => ledger.open(first.byId(id), 1)); first.close();
  const s = await start(t, { store: new ProfileStore(dir) }); t.after(() => rmSync(dir, { recursive: true, force: true })); // after the store is closed
  const { profiles, right, ask } = s, a = { id, token: profiles.admit(id, 1) };
  assert.equal((await ask('GET', '/wallet', a.token)).credits, 100);
  const b = await seller(s, 'Bernd'), o = await b.do('/market/offer', { item: 'farbe-beamtenbeige', price: 50 }), c = await s.join('Clara', { rich: 100 });
  assert.equal((await ask('DELETE', '/profile', b.token)).status, 200); assert.equal((await c.do('/market/buy', { id: o.id, price: 50 })).status, 404); assert.equal((await b.get('/wallet')).status, 401); right();
});

it('says so when there is no disk, and keeps away from what is not its own', async (t) => {
  const { createEconomyHandler } = await import('../src/economyApi.js'), h = createEconomyHandler({ profiles: null, authed: () => false, env: {} }), out = {};
  const res = { setHeader() {}, writeHead: (c) => { out.code = c; }, end: (b) => { out.body = b; } }, req = (url) => ({ url, method: 'GET', headers: {}, socket: {} });
  assert.equal(await h(req('/wallet'), res, null), true); assert.equal(out.code, 503); assert.equal(await h(req('/walletx'), res, null), false); assert.equal(await h(req('/admin/feedback'), res, null), false); assert.deepEqual(h.tick([]), []); h.close();
  const s = await start(t), a = await s.join('Anna'); assert.equal((await a.get('/market/nothing')).status, 404); assert.equal((await s.ask('GET', '/admin/ledger', a.token)).status, 401); assert.deepEqual((await s.ask('GET', '/admin/ledger', 'admin')).wrong, []);
  const l = await s.ask('GET', '/admin/ledger?nick=anna', 'admin'); assert.equal(l.account.balance, 100); assert.equal(l.list[0].kind, 'start'); assert.equal((await s.ask('GET', '/admin/ledger?nick=Niemand', 'admin')).status, 404);
});

it('the admin gives credits to a player, once for each key and written down', async (t) => {
  const s = await start(t), a = await s.join('Anna'), give = (body, who = 'admin') => s.ask('PUT', '/admin/credits', who, { nick: 'anna', amount: 1000, key: 'gift-0001-abc', ...body });
  assert.equal((await give({}, a.token)).status, 401); assert.equal(a.credits(), 100);
  assert.equal((await give({})).credits, 1100); assert.equal((await give({})).credits, 1100); assert.equal(a.credits(), 1100);
  for (const amount of [0, -5, 1.5, 100_001, '1000', null]) assert.equal((await give({ amount, key: 'gift-0002-abc' })).status, 400);
  assert.equal((await give({ nick: 'Niemand' })).status, 404); assert.equal((await give({ key: undefined })).status, 400);
  assert.equal((await a.get('/wallet/history')).list[0].kind, 'admin'); assert.equal(a.credits(), 1100); s.right();
});
