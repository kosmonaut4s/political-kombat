import { it } from 'node:test';
import assert from 'node:assert/strict';
import { publicText } from '../src/validate.js';
import { NEXT } from '../src/missions.js';
import { BANK, aside, purse } from '../src/ledger.js';
import { ITEMS } from '../src/catalog.js';
import { DAY, HOUR, MINUTE, start } from './economy.kit.js';

const P = (x, z = 0) => ({ x, z }), BASE = { title: 'Akte ins Amt bringen', text: 'Bitte zügig.', slots: 2, reward: 50, minutes: 10, days: 2 };
const GOALS = { explore: { points: [P(0), P(100)] }, collect: { points: [P(0), P(100), P(200)] }, transport: { points: [P(0), P(400)] }, search: { points: [P(300)] }, talk: { points: [P(50)] }, timed: { points: [P(0), P(400)], seconds: 60 }, contest: { points: [P(0), P(400)], winners: 1 }, fight: { points: [P(50)], wins: 2, slots: 1 } };
const draft = (type, more) => ({ type, ...BASE, ...GOALS[type], ...more });
/** A mission that is out, by somebody who may do that. */
async function make(who, type, more) { const d = await who.do('/missions/draft', draft(type, more)); assert.equal(d.status, 200, JSON.stringify(d)); const p = await who.do('/missions/publish', { id: d.mission.id }); assert.equal(p.status, 200, JSON.stringify(p)); return d.mission.id; }
const RICH = { rich: 5000, xp: 500 };

it('drafts: only fixed parts, within limits, nowhere near a memorial, no links and nothing rude', async (t) => {
  const { join, right } = await start(t), a = await join('Anna', RICH), bad = async (error, type, more) => assert.equal((await a.do('/missions/draft', draft(type, more))).error, error, `${type} ${JSON.stringify(more)}`);
  await bad('type', 'script', {}); await bad('type', '__proto__', {}); await bad('type', 'constructor', {});
  for (const points of [undefined, [], [P(0)], 'x', [null, null], [P(0), P('1')], [P(0), P(5001)], [P(0), { x: 1 }], Array(11).fill(P(0))]) await bad('points', 'timed', { points });
  await bad('apart', 'explore', { points: [P(0), P(10)] }); await bad('calm', 'talk', { points: [P(-60, 560)] }); await bad('calm', 'explore', { points: [P(0), P(1132, 152)] });
  for (const slots of [0, 21, 1.5, '3', null]) await bad('slots', 'explore', { slots });
  for (const reward of [4, 201, -50, 1e30, 50.5, '50']) await bad('reward', 'explore', { reward });
  await bad('reward', 'fight', { reward: 51 }); await bad('slots', 'fight', { slots: 6 }); await bad('wins', 'fight', { wins: 0 }); await bad('slots', 'contest', { slots: 1 }); await bad('winners', 'contest', { winners: 2 }); await bad('winners', 'contest', { winners: 0 });
  await bad('minutes', 'explore', { minutes: 61 }); await bad('days', 'explore', { days: 8 }); await bad('seconds', 'timed', { seconds: 5 }); await bad('too-fast', 'timed', { points: [P(0), P(3000)] }); await bad('too-fast', 'explore', { points: [P(-4000), P(4000)], minutes: 2 });
  for (const title of ['', 'ab', 'x'.repeat(61), 5, null, 'Komm auf www.x.de', 'Los zu example.com', 'h i t l e r', 'Du Wíchser']) await bad('title', 'explore', { title });
  await bad('text', 'explore', { text: 'https://x.y' }); await bad('text', 'explore', { text: 'x'.repeat(401) });
  const d = await a.do('/missions/draft', draft('explore', { evil: 'eval()', state: 'PUBLISHED', creator: 'x', paid: 9 })); assert.equal(d.mission.state, 'DRAFT'); assert.equal(d.mission.evil, undefined);
  const e = await a.do('/missions/draft', draft('talk', { id: d.mission.id, title: 'Etwas anderes' })); assert.equal(e.mission.title, 'Etwas anderes'); assert.equal(e.mission.type, 'talk');
  for (let i = 1; i < 10; i++) assert.equal((await a.do('/missions/draft', draft('explore'))).status, 200);
  assert.equal((await a.do('/missions/draft', draft('explore'))).error, 'many'); assert.equal((await (await join('Bernd')).do('/missions/draft', draft('talk', { id: d.mission.id }))).status, 404); right();
});

it('public texts: harmless words stay, tricks do not help', () => {
  for (const ok of ['Eine Gerade am Fluss', 'Bitte um 10.30 Uhr, z.B. am Tor.', 'Größe\nzählt 😀', 'Uhrensammlung', 'Žydrūnas wartet', '']) assert.equal(publicText(ok, 400), ok);
  assert.equal(publicText('<b>Hallo</b>\u0000 \u200bWelt', 400), 'bHallo/b Welt');
  for (const no of ['hitler', 'H1TLER!', 'h.i.t.l.e.r', 'H i t l e r', 'hit\u200bler', 'ｈｉｔｌｅｒ', 'Нitler', 'nazis raus hier', 'http://a', 'WWW.a', 'a。com', 'schau auf spiel.gg vorbei', 'mail@x.de', 5, null, 'x'.repeat(5000)]) assert.equal(publicText(no, 400), null, String(no));
});

it('publishing lays the reward aside, needs a level and credits that were earned', async (t) => {
  const { join, ledger, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd', { rich: 500 }), c = await join('Clara', { save: '{"wallet":{"credits":2000}}' });
  const id = await make(a, 'explore'); assert.equal(ledger.balance(aside(id)), 100); assert.equal(a.credits(), 5000); assert.equal((await a.do('/missions/publish', { id })).error, 'state');
  assert.equal((await b.do('/missions/publish', { id: (await b.do('/missions/draft', draft('explore'))).mission.id })).error, 'level');
  ledger.tx(() => ledger.move(BANK, purse(c.id), 1, 'test', 1, { xp: 500 })); const d = (await c.do('/missions/draft', draft('explore'))).mission.id;
  assert.equal((await c.do('/missions/publish', { id: d })).error, 'gift'); assert.equal((await c.get('/missions/mine')).made[0].state, 'DRAFT'); // taken back as a whole
  for (let i = 1; i < 5; i++) await make(a, 'explore'); const more = (await a.do('/missions/draft', draft('explore'))).mission.id; assert.equal((await a.do('/missions/publish', { id: more })).error, 'many'); right();
});

it('explore: the server sees that somebody was there, pays once, and nobody is there faster than they can be', async (t) => {
  const { join, wait, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), id = await make(a, 'explore');
  assert.equal((await b.do('/missions/accept', { id })).error, 'not-in-city'); b.at(-500, 0);
  assert.equal((await a.do('/missions/accept', { id })).error, 'own');
  const all = await Promise.all(Array.from({ length: 5 }, () => b.do('/missions/accept', { id }))); assert.equal(all.filter((r) => r.status === 200).length, 1); assert.equal(all.find((r) => r.status === 200).mission.part.state, 'ACCEPTED');
  b.at(0, 0); assert.deepEqual(wait(1000), []); // 500 metres in a second
  const [[who, m]] = wait(10_000, 250); assert.equal(who, b.id); assert.deepEqual([m.t, m.id, m.state, m.seen], ['mission', id, 'IN_PROGRESS', [1, 0]]);
  b.at(60, 0); wait(5000, 250); assert.equal(b.credits(), 100); assert.equal((await b.do('/missions/claim', { id })).error, 'goal');
  b.at(100, 5); const done = wait(2000, 250); assert.equal(done.at(-1)[1].state, 'REWARDED'); assert.equal(b.credits(), 150); wait(MINUTE, 250); assert.equal(b.credits(), 150);
  assert.equal((await b.do('/missions/accept', { id })).error, 'again'); const w = await b.get('/wallet'); assert.equal(w.xp, 40); const h = await b.get('/wallet/history'); assert.equal(h.list[0].kind, 'mission'); right();
});

it('transport and collect: in the right order, or in any', async (t) => {
  const { join, wait, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), way = await make(a, 'transport'), any = await make(a, 'collect');
  b.at(400, 0); await b.do('/missions/accept', { id: way }); wait(MINUTE, 250); assert.equal((await b.get('/missions/mine')).doing[0].part.state, 'ACCEPTED');
  b.at(0, 0); wait(20_000, 250); b.at(400, 0); wait(20_000, 250); assert.equal(b.credits(), 150);
  await b.do('/missions/accept', { id: any }); for (const x of [200, 0, 100]) { b.at(x, 0); wait(10_000, 250); } assert.equal(b.credits(), 200); right();
});

it('search: only whoever has made it knows where; talk: one has to stay', async (t) => {
  const { join, wait, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), id = await make(a, 'search'), seen = (await b.get('/missions')).missions[0];
  assert.equal(seen.points, undefined); assert.equal(seen.area.r, 150); assert.ok(Math.hypot(seen.area.x - 300, seen.area.z) <= 121); assert.equal(JSON.stringify(seen).includes(b.id) || JSON.stringify(seen).includes(a.id), false); assert.deepEqual((await a.get('/missions/mine')).made[0].points, [P(300)]);
  b.at(300, 20); assert.equal((await b.do('/missions/accept', { id })).mission.points, undefined); wait(5000, 250); assert.equal(b.credits(), 100); b.at(300, 3); wait(2000, 250); assert.equal(b.credits(), 150);
  const talk = await make(a, 'talk'); b.at(50, 0); await b.do('/missions/accept', { id: talk }); wait(9000, 250); b.at(90, 0); wait(1000, 250); b.at(50, 0); wait(9000, 250);
  // whoever loses the line has not stayed
  b.gone(); wait(MINUTE, 250); b.at(50, 0); wait(5000, 250); assert.equal(b.credits(), 150); wait(6000, 250); assert.equal(b.credits(), 200); right();
});

it('timed: too slow means once more from the first place', async (t) => {
  const { join, wait, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), id = await make(a, 'timed');
  b.at(0, 0); await b.do('/missions/accept', { id }); wait(1000, 250); b.at(200, 0); wait(61_000, 250); b.at(400, 0); wait(5000, 250); assert.equal(b.credits(), 100);
  b.at(0, 0); wait(10_000, 250); b.at(400, 0); wait(20_000, 250); assert.equal(b.credits(), 150); right();
});

it('places are limited, whoever leaves or is too late makes room, and a cancelled mission still pays who is on the way', async (t) => {
  const { join, wait, clock, ledger, right } = await start(t), a = await join('Anna', RICH), people = []; for (let i = 0; i < 6; i++) { const p = await join(`Läufer ${i}`); p.at(0, 0); people.push(p); }
  const id = await make(a, 'explore', { slots: 2 }), all = await Promise.all(people.map((p) => p.do('/missions/accept', { id }))); assert.equal(all.filter((r) => r.status === 200).length, 2); assert.equal(all.filter((r) => r.error === 'full').length, 4);
  assert.equal((await people[5].get('/missions')).missions.length, 0); await people[0].do('/missions/leave', { id }); assert.equal((await people[0].do('/missions/leave', { id })).error, 'state'); assert.equal((await people[2].do('/missions/accept', { id })).status, 200);
  for (const p of people) p.gone(); clock.t += 10 * MINUTE; assert.equal((await people[3].get('/missions')).missions[0].left, 2); assert.equal((await people[1].get('/missions/mine')).doing[0].part.state, 'EXPIRED');
  people[1].at(0, 0); await people[1].do('/missions/accept', { id }); const c = await a.do('/missions/cancel', { id }); assert.equal(c.mission.state, 'CANCELLED'); assert.equal(a.credits(), 5050); assert.equal(ledger.balance(aside(id)), 50); assert.equal((await a.do('/missions/cancel', { id })).error, 'state');
  people[3].at(0, 0); assert.equal((await people[3].do('/missions/accept', { id })).status, 404); wait(3000, 250); people[1].at(100, 0); wait(5000, 250); assert.equal(people[1].credits(), 150); assert.equal(ledger.balance(aside(id)), 0);
  // the time of a whole mission is over
  const late = await make(a, 'explore'); assert.equal(a.credits(), 4950); clock.t += 2 * DAY; await a.get('/wallet'); assert.equal(a.credits(), 5050); assert.equal((await a.get('/missions/mine')).made.find((m) => m.id === late).state, 'EXPIRED'); right();
});

it('fight: the server sees who was there, the two sides decide the rest, and silence counts as yes', async (t) => {
  const { join, wait, clock, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), c = await join('Clara'), id = await make(a, 'fight', { slots: 2 });
  for (const p of [b, c]) { p.at(500, 0); await p.do('/missions/accept', { id }); } assert.equal((await b.do('/missions/claim', { id })).error, 'goal');
  for (const p of [b, c]) p.at(50, 0); wait(40_000, 250); assert.equal(b.credits(), 100); assert.equal((await b.do('/missions/claim', { id })).state, 'COMPLETED'); assert.equal((await b.do('/missions/claim', { id })).error, 'state'); await c.do('/missions/claim', { id });
  assert.equal((await b.do('/missions/decide', { id, nick: 'Bernd', ok: true })).status, 404); assert.equal((await a.do('/missions/decide', { id, nick: 'Bernd' })).status, 400);
  assert.equal((await a.do('/missions/decide', { id, nick: 'Clara', ok: false })).mission.left, 1); assert.equal((await c.do('/missions/accept', { id })).error, 'again'); assert.equal(c.credits(), 100); assert.equal((await c.do('/missions/rate', { id, stars: 1 })).reputation.stars, 1);
  clock.t += DAY; await a.get('/wallet'); assert.equal(b.credits(), 150); assert.equal((await a.do('/missions/decide', { id, nick: 'Bernd', ok: true })).status, 404);
  const quick = await make(a, 'fight'); await b.do('/missions/accept', { id: quick }); wait(21_000, 250); await b.do('/missions/claim', { id: quick }); const yes = await Promise.all([1, 2, 3].map(() => a.do('/missions/decide', { id: quick, nick: 'Bernd', ok: true }))); assert.equal(yes.filter((r) => r.status === 200).length, 1); assert.equal(yes.find((r) => r.status === 200).mission.state, 'COMPLETED'); assert.equal(b.credits(), 200); right();
});

it('contest: the fastest is paid when all are done, and the rest comes back', async (t) => {
  const { join, wait, clock, ledger, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), c = await join('Clara'), id = await make(a, 'contest'); assert.equal(ledger.balance(aside(id)), 50);
  const run = async (p, ms, m = id) => { p.at(0, 0); assert.equal((await p.do('/missions/accept', { id: m })).status, 200); wait(500, 250); p.at(200, 0); wait(ms, 250); p.at(400, 0); wait(9000, 250); p.gone(); };
  await run(b, 40_000); assert.equal(b.credits(), 100); b.at(0, 0); assert.equal((await b.do('/missions/accept', { id })).error, 'again'); b.gone(); await run(c, 20_000);
  assert.equal(c.credits(), 150); assert.equal(b.credits(), 100); assert.equal((await b.get('/missions/mine')).doing[0].state, 'COMPLETED'); assert.equal((await b.do('/missions/rate', { id, stars: 4 })).status, 200);
  const two = await make(a, 'contest', { slots: 5, winners: 3 }); await run(b, 5000, two); clock.t += 2 * DAY; await a.get('/wallet'); assert.equal(b.credits(), 150); assert.equal(a.credits(), 5000); right();
});

it('rating: only who has done it, once, and everybody counts the same', async (t) => {
  const { join, wait, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), c = await join('Clara'); b.at(100, 0);
  for (let i = 0; i < 2; i++) { const id = await make(a, 'explore', { points: [P(100)] }); await b.do('/missions/accept', { id }); wait(1000); assert.equal((await c.do('/missions/rate', { id, stars: 1 })).status, 403); assert.equal((await a.do('/missions/rate', { id, stars: 5 })).status, 403); for (const stars of [0, 6, 2.5, '5', null]) assert.equal((await b.do('/missions/rate', { id, stars })).error, 'stars'); const r = await b.do('/missions/rate', { id, stars: 5 - i }); assert.deepEqual(r.reputation, { n: 1, stars: 5 - i / 2 }); assert.equal((await b.do('/missions/rate', { id, stars: 5 })).error, 'again'); }
  assert.deepEqual((await a.get('/wallet')).reputation, { n: 1, stars: 4.5 }); right();
});

it('limits: three deals between the same two on a day, in both directions; three missions at a time', async (t) => {
  const { join, wait, clock, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd', RICH), go = { points: [P(100)] }; a.at(100, 0); b.at(100, 0);
  const done = async (maker, doer) => { const id = await make(maker, 'explore', go), r = await doer.do('/missions/accept', { id }); wait(500); return r; };
  await done(a, b); await done(b, a); assert.equal((await done(a, b)).status, 200); const no = await done(b, a); assert.equal(no.error, 'pair'); /* paid twice, two missions of its own laid aside */ assert.equal(b.credits(), 5100 + 2 * 50 - 2 * 100); clock.t += DAY; assert.equal((await done(b, a)).status, 200);
  const c = await join('Clara'), makers = []; c.at(-900, 0); for (let i = 0; i < 4; i++) makers.push(await join(`Macher ${i}`, RICH)); const r = []; for (const m of makers) r.push(await c.do('/missions/accept', { id: await make(m, 'explore', go) })); assert.deepEqual(r.map((e) => e.error), [undefined, undefined, undefined, 'many']); right();
});

it('a maker who goes still pays who is on the way; a player who goes makes room', async (t) => {
  const { join, wait, ledger, ask, right, profiles } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), c = await join('Clara'), id = await make(a, 'explore'); await a.do('/missions/draft', draft('talk'));
  for (const p of [b, c]) { p.at(0, 0); await p.do('/missions/accept', { id }); } assert.equal((await ask('DELETE', '/profile', c.token)).status, 200); assert.equal((await a.get('/missions/mine')).made.find((m) => m.id === id).left, 1);
  assert.equal((await ask('DELETE', '/profile', a.token)).status, 200); assert.equal(ledger.balance(aside(id)), 50); right();
  wait(1000, 250); b.at(100, 0); wait(5000, 250); assert.equal(b.credits(), 150); assert.equal(ledger.balance(aside(id)), 0); assert.equal((await b.do('/missions/rate', { id, stars: 5 })).status, 403); assert.equal(profiles.db.prepare("SELECT count(*) AS n FROM mission WHERE state = 'DRAFT'").get().n, 0); right();
});

it('reports: once each, ten a day, only the admin reads them; taking down gives everything back', async (t) => {
  const { join, ledger, ask, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), id = await make(a, 'explore'), report = (more) => b.do('/community/report', { what: 'mission', id, reason: 'spam', text: 'dauernd', ...more });
  b.at(0, 0); await b.do('/missions/accept', { id }); assert.equal((await report()).status, 200); assert.equal((await report()).error, 'again'); assert.equal((await report({ reason: 'x' })).error, 'reason'); assert.equal((await report({ what: 'x' })).error, 'target'); assert.equal((await report({ id: {} })).status, 404);
  assert.equal((await report({ what: 'player', nick: 'anna' })).status, 200); assert.equal((await report({ what: 'player', nick: 'Bernd' })).error, 'self'); assert.equal((await report({ what: 'player', nick: 'Niemand' })).error, 'player'); assert.equal((await a.do('/community/report', { what: 'mission', id, reason: 'spam' })).error, 'self');
  for (const who of [null, a.token]) { assert.equal((await ask('GET', '/admin/reports', who)).status, 401); assert.equal((await ask('DELETE', `/admin/missions/${id}`, who)).status, 401); }
  const { reports } = await ask('GET', '/admin/reports', 'admin'); assert.equal(reports.length, 2); const m = reports.find((r) => r.what === 'mission'); assert.deepEqual([m.about, m.reporter, m.content, m.same], ['Anna', 'Bernd', 'Akte ins Amt bringen\nBitte zügig.', 1]);
  assert.equal((await ask('PUT', `/admin/reports/${m.id}`, 'admin', { status: 'done', note: 'weg' })).status, 200); assert.equal((await ask('PUT', '/admin/reports/x', 'admin', { status: 'done' })).status, 404);
  assert.equal((await ask('DELETE', `/admin/missions/${id}`, 'admin')).status, 200); assert.equal((await ask('DELETE', `/admin/missions/${id}`, 'admin')).status, 404); assert.equal(a.credits(), 5100); assert.equal(ledger.balance(aside(id)), 0); assert.equal((await a.get('/missions/mine')).made[0].note, 'moderation');
  for (let i = 0; i < 9; i++) await join(`Störer ${i}`); const all = []; for (let i = 0; i < 9; i++) all.push(await report({ what: 'player', nick: `Störer ${i}` })); assert.equal(all.filter((r) => r.status === 200).length, 8); assert.equal(all[8].error, 'day'); right();
});

it('hiding: whoever hides somebody no longer sees what they offer, and has nothing to do with them', async (t) => {
  const { join, right } = await start(t), a = await join('Anna', RICH), b = await join('Bernd'), id = await make(a, 'explore'); b.at(0, 0);
  assert.deepEqual((await b.do('/community/hide', { nick: 'ANNA' })).hidden.map((h) => h.nick), ['Anna']); assert.equal((await b.do('/community/hide', { nick: 'Bernd' })).error, 'self');
  assert.equal((await b.get('/missions')).missions.length, 0); assert.equal((await b.do('/missions/accept', { id })).status, 404); assert.deepEqual((await a.get('/community/hidden')).hidden, []);
  await b.do('/community/unhide', { nick: 'Anna' }); assert.equal((await b.get('/missions')).missions.length, 1); await a.do('/community/hide', { nick: 'Bernd' }); assert.equal((await b.do('/missions/accept', { id })).status, 404); right();
});

it('steps: only the ones that are allowed exist, and an end is an end', () => {
  for (const [from, to] of Object.entries(NEXT)) for (const s of to) assert.ok(NEXT[s], `${from} ${s}`);
  for (const end of ['REWARDED', 'CANCELLED', 'EXPIRED']) assert.deepEqual(NEXT[end], []);
});

/** The same numbers in every run. */
function dice(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
for (const seed of [1, 2, 3]) it(`whatever people do, no credit is made or lost (${seed})`, async (t) => {
  const s = await start(t), { join, wait, clock, right, ledger, ask, profiles } = s, roll = dice(seed), any = (l) => l[Math.floor(roll() * l.length)], people = [], tradable = ITEMS.filter((i) => i.trade).map((i) => i.id), done = {}, asked = {}; let fresh = 0;
  for (let i = 0; i < 6; i++) people.push(await join(`Spieler ${i}`, { rich: 3000, xp: 3000 }));
  // somebody else may delete the profile at the same moment: then there is no list, and nothing but that may be the reason
  const list = async (p, path, what) => { const r = await p.get(path); if (r.status !== 200) assert.equal(r.error, 'token', `${path} ${r.status} ${r.error}`); return r[what] ?? []; };
  const offers = (p) => list(p, '/market', 'offers'), open = (p) => list(p, '/missions', 'missions'), mine = (p, w) => list(p, '/missions/mine', w);
  const OPS = {
    win: (p) => p.do('/wallet/claim', { kind: any(['fight', 'boss', 'masked', 'street']), won: roll() < 0.6 }), pay: (p) => p.do('/wallet/spend', { kind: any(['tip', 'taxi', 'energy']) }), buy: (p) => p.do('/shop/buy', { item: any(tradable) }),
    offer: async (p) => { const o = any(await list(p, '/shop', 'things')); return o && p.do('/market/offer', { item: o.item, price: ITEMS.find((i) => i.id === o.item).price }); }, trade: async (p) => { const o = any(await offers(p)); return o && p.do('/market/buy', { id: o.id, price: o.price }); }, back: async (p) => { const o = any(await list(p, '/market/mine', 'offers')); return o && p.do('/market/withdraw', { id: o.id }); },
    publish: async (p) => { const type = any(Object.keys(GOALS)), d = await p.do('/missions/draft', draft(type)); return d.mission && p.do('/missions/publish', { id: d.mission.id }); }, accept: async (p) => { const m = any(await open(p)); return m && p.do('/missions/accept', { id: m.id }); },
    cancel: async (p) => { const m = any(await mine(p, 'made')); return m && p.do('/missions/cancel', { id: m.id }); }, leave: async (p) => { const m = any(await mine(p, 'doing')); return m && p.do('/missions/leave', { id: m.id }); }, claim: async (p) => { const m = any(await mine(p, 'doing')); return m && p.do('/missions/claim', { id: m.id }); },
    decide: async (p) => { const m = any((await mine(p, 'made')).filter((e) => e.type === 'fight')), w = m && any(m.people); return w && p.do('/missions/decide', { id: m.id, nick: w.nick, ok: roll() < 0.5 }); },
    walk: (p) => { p.at(any([0, 50, 100, 200, 300, 400]), 0); wait(25_000, 1000); return { status: 200 }; }, later: () => { clock.t += any([MINUTE, HOUR, 9 * HOUR, DAY]); return { status: 200 }; }, down: async (p) => { const m = any(await open(p)); return m && roll() < 0.3 ? ask('DELETE', `/admin/missions/${m.id}`, 'admin') : null; },
    go: async (p) => { if (roll() > 0.15) return null; const i = people.indexOf(p), r = await ask('DELETE', '/profile', p.token); people[i] = await join(`Neu ${++fresh}`, { rich: 3000, xp: 3000 }); return r; },
  };
  for (const p of people) p.at(0, 0);
  for (let i = 0; i < 800; i++) {
    const several = Array.from({ length: 1 + Math.floor(roll() * 3) }, () => [any(Object.keys(OPS)), any(people)]);
    for (const [k, r] of await Promise.all(several.map(async ([k, p]) => [k, await OPS[k](p)]))) if (r) { asked[k] = (asked[k] ?? 0) + 1; assert.notEqual(r.status, 500); if (r.status === 200) done[k] = (done[k] ?? 0) + 1; }
    if (i % 5 === 0) right();
  }
  right(); assert.equal(profiles.db.prepare('SELECT sum(balance) AS n FROM account').get().n, 0); assert.equal(profiles.db.prepare("SELECT count(*) AS n FROM account WHERE balance < 0 AND id <> 'bank'").get().n, 0);
  // what is laid aside is exactly what somebody can still earn
  for (const m of profiles.db.prepare('SELECT * FROM mission').all()) { const n = (states) => profiles.db.prepare(`SELECT count(*) AS n FROM part WHERE mission = ? AND state IN ${states}`).get(m.id).n, contest = m.type === 'contest', busy = n("('ACCEPTED', 'IN_PROGRESS')"); assert.equal(ledger.balance(aside(m.id)), m.state === 'DRAFT' ? 0 : contest ? (m.state === 'PUBLISHED' || busy ? m.reward * m.winners : 0) : m.reward * (m.state === 'PUBLISHED' ? m.slots - m.paid : busy + n("('COMPLETED')")), `${m.type} ${m.state}`); }
  for (const k of ['win', 'pay', 'buy', 'offer', 'publish', 'accept', 'walk']) assert.ok(done[k] > 3, `${k}: ${done[k]} of ${asked[k]}`); assert.ok(profiles.db.prepare("SELECT count(*) AS n FROM ledger WHERE kind IN ('mission', 'market')").get().n > 5);
});
