import { it } from 'node:test';
import assert from 'node:assert/strict';
import { DAY, start } from './economy.kit.js';
import { CATS, DAY as MOST, DISTRICTS, FULL, Revival } from '../src/revival.js';
import { EGGS } from '../src/catalog.js';

const D = 'alexanderplatz', { spots } = DISTRICTS[D], here = (me, spot) => me.at(spots[spot][1], spots[spot][2]), fix = (me, spot, key) => me.do('/life/do', { district: D, spot }, key);
const of = async (me) => (await me.get('/life')).districts[0];

it('revival: a repair counts only on the spot, once a week for each player, and for everybody', async (t) => {
  const { join, ask, wait, right } = await start(t), a = await join('Anna'), b = await join('Bernd');
  assert.deepEqual((await ask('GET', '/life')).districts, Object.keys(DISTRICTS).map((id) => ({ id, points: CATS.map(() => 0), stage: 0, lit: {} })));
  assert.equal((await fix(a, 'kasten')).error, 'far'); a.at(0, 0); assert.equal((await fix(a, 'kasten')).error, 'far');
  here(a, 'kasten'); const r = await fix(a, 'kasten', 'key-same-12345'); assert.equal(r.points, 4); assert.deepEqual(r.districts[0].done, ['kasten']);
  assert.equal((await fix(a, 'kasten', 'key-same-12345')).points, 4); assert.equal((await fix(a, 'kasten')).error, 'again');
  wait(1000); here(b, 'kasten'); await fix(b, 'kasten'); const d = await of(b); assert.equal(d.points[0], 8); assert.deepEqual(d.lit, { kasten: 2 }); assert.equal(d.mine, 4); assert.deepEqual(d.board.map((r) => [r.nick, r.you, r.n]), [['Anna', false, 4], ['Bernd', true, 4]]);
  for (const bad of [{ spot: 'nix' }, { spot: 'toString' }, { spot: 'kasten', district: '__proto__' }, { spot: 3 }]) assert.equal((await a.do('/life/do', { district: D, ...bad })).status, 404);
  wait(7 * DAY, DAY); here(a, 'kasten'); assert.equal((await fix(a, 'kasten')).points, 4); right();
});
it('revival: nobody can do more than so much on one day', async (t) => {
  const { join, clock } = await start(t), a = await join('Anna'); let got = 0; here(a, 'cafe');
  for (let i = 0; i < 3; i++) { const j = await a.do('/jobs/start', { kind: 'parcel' }); clock.t += 20_000; await a.do('/jobs/done', { id: j.id }); }
  // one round over the whole square is less than that, and every repair is written down, whether it brings points or not
  for (const s of Object.keys(spots)) { here(a, s); const r = await fix(a, s); assert.equal(r.ok, true); got += r.points; }
  assert.equal(got, MOST - 6); assert.equal((await of(a)).today, MOST); assert.equal((await of(a)).own.length, Object.keys(spots).length);
  clock.t += 7 * DAY; here(a, 'lautsprecher'); assert.equal((await fix(a, 'lautsprecher')).points, 4);
});
it('revival: the reward is for whoever has repaired everything themselves, in the eyes of the server, and only once', async (t) => {
  const { join, clock, right } = await start(t), a = await join('Anna'), b = await join('Bernd'), take = (me) => me.do('/wallet/claim', { kind: 'set', won: true, file: `licht-${D}` }), all = Object.keys(spots), had = a.credits();
  assert.equal((await take(a)).error, 'light'); for (const s of all.slice(1)) { here(a, s); await fix(a, s); } assert.equal((await take(a)).error, 'light'); assert.equal(a.credits(), had);
  here(b, all[0]); await fix(b, all[0]); assert.equal((await take(b)).error, 'light');
  here(a, all[0]); await fix(a, all[0]); assert.equal((await take(a)).moved, 100); clock.t += 60_000; assert.equal((await take(a)).error, 'again'); assert.equal(a.credits(), had + 100);
  for (const file of ['licht-__proto__', 'licht-', 'licht-mitte', ['licht-alexanderplatz']]) assert.equal((await a.do('/wallet/claim', { kind: 'set', won: true, file })).ok ?? false, false); right();
});
it('revival: every further district is repaired on the same day, brings its own reward, and the points of the day stay what they are', async (t) => {
  const { join, clock, right } = await start(t), a = await join('Anna'), had = a.credits(), take = (id) => a.do('/wallet/claim', { kind: 'set', won: true, file: `licht-${id}` }); let got = 0;
  const all = Object.entries(DISTRICTS).flatMap(([id, d]) => Object.entries(d.spots).map(([spot, [, x, z]]) => ({ id, spot, x, z }))), first = all.filter((e) => e.id === D), second = all.filter((e) => e.id !== D); assert.equal(second.length, 2 * 14);
  for (const { id, spot, x, z } of first) { a.at(x, z); got += (await a.do('/life/do', { district: id, spot })).points; } assert.equal((await take('potsdamer')).error, 'light');
  for (const { id, spot, x, z } of second) { a.at(x, z); const r = await a.do('/life/do', { district: id, spot }); assert.equal(r.ok, true); got += r.points; } assert.equal(got, 14 * 4);
  const { districts } = await a.get('/life'); assert.deepEqual(districts.map((d) => d.own.length), [14, 14, 14]); assert.deepEqual(districts.map((d) => Object.keys(d.lit).length), [14, 14, 14]);
  for (const id of ['potsdamer', 'regierung', D]) { clock.t += 60_000; assert.equal((await take(id)).moved, 100); clock.t += 60_000; assert.equal((await take(id)).error, 'again'); } assert.equal(a.credits(), had + 300); right();
  // a place of one district is no place of the other
  assert.equal((await a.do('/life/do', { district: D, spot: 'ampelturm' })).status, 404);
});
it('revival: a job, a find and a won arena count where they happen, for what needs it most', async (t) => {
  const { join, clock, eco } = await start(t), a = await join('Anna'), job = async () => { const j = await a.do('/jobs/start', { kind: 'parcel' }); clock.t += 20_000; return a.do('/jobs/done', { id: j.id }); };
  a.at(0, 0); await job(); assert.equal((await of(a)).mine, 0);
  here(a, 'cafe'); for (let i = 0; i < 5; i++) await job(); assert.deepEqual((await of(a)).points, [2, 2, 2, 0, 0, 0, 0]);
  await a.do('/wallet/claim', { kind: 'file', won: true, file: 'gully' }); assert.equal((await of(a)).mine, 6);
  assert.equal(Revival.of(EGGS.uhr[1], EGGS.uhr[2]), D); clock.t += 60_000; await a.do('/wallet/claim', { kind: 'file', won: true, file: 'uhr' }); assert.equal((await of(a)).points[3], 5);
  clock.t += 60_000; await a.do('/wallet/claim', { kind: 'arena', won: true }); assert.equal((await of(a)).points[4], 2);
  // the same idea is only built once, and it does not use up the day
  eco.built(a.id, 'i1', 2350, -200); eco.built(a.id, 'i1', 2350, -200); eco.built(a.id, 'i2', 0, 0); assert.equal((await of(a)).mine, 23); assert.equal((await of(a)).today, 13);
  for (const p of ['b:1:1', 'b:1:1', 'b:2:1', 'b:3:1', 'b:4:1']) eco.voted(a.id, p, 2350, -200); assert.equal((await of(a)).today, 16);
});
it('revival: the stage follows from all parts, a part that is whole takes no more, and only the admin can set it', async (t) => {
  const { join, ask, profiles } = await start(t), a = await join('Anna'), put = (points, who = 'admin') => ask('PUT', '/admin/life', who, { district: D, points });
  assert.equal((await put(CATS.map(() => 50), a.token)).status, 401); assert.equal((await put([1, 2])).status, 400); assert.equal((await put(CATS.map(() => FULL + 1))).status, 400);
  for (const [n, stage] of [[0, 0], [14, 0], [15, 1], [50, 2], [89, 2], [90, 3]]) assert.equal((await put(CATS.map(() => n))).districts[0].stage, stage);
  await put(CATS.map((_, i) => (i ? 90 : FULL))); here(a, 'kasten'); assert.equal((await fix(a, 'kasten')).points, 0); assert.deepEqual((await of(a)).own, ['kasten']); assert.deepEqual((await of(a)).board, []);
  await put(CATS.map((_, i) => (i ? 90 : 98))); here(a, 'laterne'); assert.equal((await fix(a, 'laterne')).points, 2);
  // where somebody has repaired something the light stays, until the admin starts again from nothing
  assert.deepEqual((await of(a)).lit, { kasten: 1, laterne: 1 }); await put(CATS.map((_, i) => (i ? 0 : FULL))); assert.deepEqual((await of(a)).lit, { kasten: 1, laterne: 1 });
  // what somebody has built stays when they go
  profiles.remove?.(a.id); assert.equal((await ask('GET', '/life')).districts[0].points[0], FULL); assert.deepEqual((await ask('GET', '/life')).districts[0].lit, { kasten: 1, laterne: 1 });
  await put(CATS.map(() => 0)); assert.deepEqual((await ask('GET', '/life')).districts[0].lit, {});
});
