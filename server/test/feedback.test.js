import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FeedbackStore, createFeedbackHandler, networkOf } from '../src/feedback.js';
import { createGameServer } from '../src/index.js';

async function withServer(fn) {
  const store = new FeedbackStore(null);
  const handle = createFeedbackHandler({ store, env: { ADMIN_PASSWORD: 'test-pw' } });
  const srv = createServer(async (req, res) => { if (!(await handle(req, res, null))) { res.writeHead(404); res.end(); } });
  await new Promise((r) => srv.listen(0, r));
  try { await fn(`http://127.0.0.1:${srv.address().port}`, store); } finally { srv.close(); }
}
describe('feedback/admin', () => {
  it('accepts feedback, rejects bad admin, serves admin list + config', async () => {
    await withServer(async (base) => {
      let r = await fetch(`${base}/feedback`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ category: 'add', text: 'Mehr Arenen bitte' }) });
      assert.equal(r.status, 201);
      r = await fetch(`${base}/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'wrong' }) });
      assert.equal(r.status, 401);
      r = await fetch(`${base}/admin/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: 'test-pw' }) });
      const { token } = await r.json(); assert.ok(token);
      r = await fetch(`${base}/admin/feedback`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal((await r.json()).items[0].text, 'Mehr Arenen bitte');
      r = await fetch(`${base}/admin/config`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ announcement: 'Neu!', feedbackEnabled: true, maintenance: '' }) });
      assert.equal(r.status, 200);
      r = await fetch(`${base}/config`); assert.equal((await r.json()).announcement, 'Neu!');
    });
  });
  it('stats, status/reply, scheduling, toggles, export', async () => {
    await withServer(async (base) => {
      const post = (path, body, browser = 'Firefox') => fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': browser }, body: JSON.stringify(body) });
      let r = await post('/feedback', { category: 'bug', text: 'Knopf kaputt' });
      const { id } = await r.json(); assert.ok(id);
      r = await post('/stats', { event: 'visit' }); assert.equal(r.status, 200);
      r = await post('/stats', { event: 'visit', visitor: 'token-of-an-older-game' }); assert.equal(r.status, 200);
      r = await post('/stats', { event: 'visit' }, 'Safari'); assert.equal(r.status, 200);
      r = await post('/stats', { event: 'fight', fighter: 'merkel' }); assert.equal(r.status, 200);
      r = await post('/stats', { event: 'nope' }); assert.equal(r.status, 400);
      r = await post('/admin/login', { password: 'test-pw' });
      const { token } = await r.json();
      r = await fetch(`${base}/admin/feedback/${id}`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ status: 'doing', reply: 'Schauen wir uns an!' }) });
      assert.equal(r.status, 200);
      r = await fetch(`${base}/feedback/${id}`);
      const mine = await r.json(); assert.equal(mine.status, 'doing'); assert.equal(mine.reply, 'Schauen wir uns an!');
      r = await fetch(`${base}/admin/stats`, { headers: { authorization: `Bearer ${token}` } });
      const { stats } = await r.json(); assert.equal(stats.visits, 3); assert.equal(stats.fights, 1); assert.equal(stats.fighters.merkel, 1);
      assert.equal(stats.uniqueVisitors, 2); assert.equal(stats.uniqueToday, 2); assert.equal(stats.unique7d, 2);
      assert.equal(stats.visitsToday, 3); assert.equal(stats.visits7d, 3);
      r = await fetch(`${base}/admin/status`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal((await r.json()).feedbackNew, 0);
      const future = new Date(Date.now() + 86400000).toISOString();
      r = await fetch(`${base}/admin/config`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ announcement: 'Morgen!', announcementFrom: future, onlineEnabled: false, berlinFree: true }) });
      assert.equal(r.status, 200);
      r = await fetch(`${base}/config`); const cfg = await r.json();
      assert.equal(cfg.announcement, ''); assert.equal(cfg.onlineEnabled, false); assert.equal(cfg.berlinFree, true);
      r = await fetch(`${base}/admin/export`, { headers: { authorization: `Bearer ${token}` } });
      assert.match(r.headers.get('content-disposition'), /backup/);
      assert.equal((await r.json()).items.length, 1);
    });
  });
});

describe('feedback/admin under attack', () => {
  const env = { ADMIN_PASSWORD: 'test-pw' };
  /** The real server with all of it, on a port of its own. */
  async function withGame(options, fn) {
    const server = createGameServer({ feedbackStore: new FeedbackStore(null), env, ...options });
    const { port } = await server.listen(0, '127.0.0.1');
    try { await fn(port, server); } finally { await server.close(); }
  }
  /** `fetch` tidies up a path before it sends it, this does not. */
  const raw = (port, path) => new Promise((done) => {
    const s = connect(port, '127.0.0.1', () => s.write(`GET ${path} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
    let text = ''; s.on('data', (d) => { text += d; }); s.on('close', () => done(Number(text.split(' ')[1]) || 0)); s.on('error', () => done(0));
  });
  const post = (port, path, body, headers = {}) => fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });

  it('answers odd paths instead of ending', async () => {
    await withGame({}, async (port) => {
      assert.equal((await post(port, '/feedback', { category: 'bug', text: 'Knopf kaputt' })).status, 201); // only with a message to compare to is the address taken apart
      for (const path of ['//', '///', '/feedback/%', '/feedback/%E0%A4%A', '/?x=//', '/admin/feedback/%']) assert.ok([401, 404].includes(await raw(port, path)), path);
      const { token } = await (await post(port, '/admin/login', { password: 'test-pw' })).json();
      for (const method of ['DELETE', 'PUT']) assert.ok((await fetch(`http://127.0.0.1:${port}/admin/feedback/%`, { method, headers: { authorization: `Bearer ${token}` }, body: method === 'PUT' ? '{}' : undefined })).status < 500);
      assert.equal(await raw(port, '/health'), 200);
    });
  });
  it('counts log-in attempts by where they come from, not by what the caller says about it', async () => {
    await withGame({}, async (port) => {
      const got = [];
      for (let i = 0; i < 14; i++) got.push((await post(port, '/admin/login', { password: `no${i}` }, { 'x-forwarded-for': `10.0.0.${i}`, 'fly-client-ip': `10.0.1.${i}` })).status);
      assert.deepEqual(got, [...Array(10).fill(401), ...Array(4).fill(429)]);
    });
    // behind Fly's proxy all connections come from the same address, there its own header counts
    await withGame({ env: { ...env, FLY_APP_NAME: 'x' } }, async (port) => {
      for (let i = 0; i < 14; i++) assert.equal((await post(port, '/admin/login', { password: 'no' }, { 'fly-client-ip': `10.0.1.${i}` })).status, 401);
      for (let i = 0; i < 14; i++) assert.equal((await post(port, '/admin/login', { password: 'no' }, { 'fly-client-ip': '10.0.2.1' })).status, i < 10 ? 401 : 429);
      // one connection has a whole network of IPv6 addresses, the neighbour has another one
      for (let i = 0; i < 14; i++) assert.equal((await post(port, '/admin/login', { password: 'no' }, { 'fly-client-ip': `2001:db8:1:2::${i.toString(16)}` })).status, i < 10 ? 401 : 429);
      assert.equal((await post(port, '/admin/login', { password: 'no' }, { 'fly-client-ip': '2001:db8:1:3::1' })).status, 401);
    });
  });
  it('takes all spellings of an address for the same one', () => {
    for (const a of ['2001:db8::1', '2001:0db8:0000:0000:ffff:1:2:3', '2001:DB8:0:0:1::', '2001:db8::5%eth0']) assert.equal(networkOf(a), '2001:db8:0:0::/64', a);
    for (const a of ['192.0.2.7', '::ffff:192.0.2.7', '::FFFF:c000:0207', '0:0:0:0:0:ffff:192.0.2.7']) assert.equal(networkOf(a), '192.0.2.7', a);
    assert.notEqual(networkOf('2001:db8:0:1::1'), networkOf('2001:db8:0:2::1'));
    assert.equal(networkOf('::1'), '0:0:0:0::/64'); assert.equal(networkOf('?'), '?');
  });
  it('goes on when nothing can be written', async () => {
    // a file where the folder should be: not even root can write into that
    const dir = mkdtempSync(join(tmpdir(), 'pk-')), blocked = join(dir, 'taken'); writeFileSync(blocked, '');
    const store = new FeedbackStore(blocked);
    await withGame({ feedbackStore: store }, async (port, server) => {
      assert.equal((await post(port, '/feedback', { category: 'bug', text: 'Knopf kaputt' })).status, 201);
      assert.equal((await post(port, '/stats', { event: 'visit' })).status, 200);
      server.feedbackStore.flush();
      assert.ok(store.failed); assert.equal(store.data.items.length, 1); assert.equal(await raw(port, '/health'), 200);
      const { token } = await (await post(port, '/admin/login', { password: 'test-pw' })).json();
      const kept = async () => (await (await fetch(`http://127.0.0.1:${port}/admin/status`, { headers: { authorization: `Bearer ${token}` } })).json()).storage;
      assert.equal(await kept(), 'failed', 'the admin page warns because of this');
      // the disk is all right again, and the program ends before anybody writes anything new
      rmSync(blocked); server.feedbackStore.flush();
      assert.equal(await kept(), 'disk'); assert.equal(new FeedbackStore(blocked).data.items[0].text, 'Knopf kaputt');
    });
    rmSync(dir, { recursive: true });
  });
  it('keeps everything over a restart, counters too', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pk-'));
    await withGame({ feedbackStore: new FeedbackStore(dir) }, async (port) => {
      await post(port, '/feedback', { category: 'bug', text: 'Knopf kaputt' });
      for (const browser of ['Firefox', 'Firefox', 'Safari']) await post(port, '/stats', { event: 'visit' }, { 'user-agent': browser });
    });
    const again = new FeedbackStore(dir);
    assert.equal(again.data.items.length, 1); assert.equal(again.publicStats().visits, 3); assert.equal(again.publicStats().uniqueVisitors, 2);
    rmSync(dir, { recursive: true });
  });
  it('tells the visitors of a day apart and keeps nothing about them', async (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] });
    const dir = mkdtempSync(join(tmpdir(), 'pk-')), store = new FeedbackStore(dir), noon = Date.UTC(2026, 11, 28, 12), HOUR = 3_600_000; let now = noon;
    createFeedbackHandler({ store, env: {}, now: () => now });
    for (const who of ['192.0.2.7 Firefox', '192.0.2.7 Firefox', '192.0.2.7 Safari', '192.0.2.8 Firefox', '192.0.2.7 Firefox']) store.count('visit', '', now, who);
    const { key, seen } = store.today; assert.equal(seen.size, 3);
    assert.deepEqual([store.publicStats(now).visits, store.publicStats(now).uniqueToday], [5, 3]);
    // neither address nor browser nor anything made of them gets to the disk or to the admin page
    store.save();
    for (const text of [readFileSync(join(dir, 'feedback.json'), 'utf8'), JSON.stringify(store.publicStats(now))]) for (const x of ['192.0.2', 'Firefox', ...seen]) assert.ok(!text.includes(x), x);
    // the day is over: gone, although nobody has come since
    now = noon + 12 * HOUR; t.mock.timers.tick(5 * 60_000); assert.equal(store.today, null);
    // the next day everybody counts anew, and nothing connects the two days
    store.count('visit', '', now, '192.0.2.7 Firefox');
    assert.notDeepEqual(store.today.key, key); assert.ok(![...store.today.seen].some((x) => seen.has(x)));
    const s = store.publicStats(now); assert.deepEqual([s.uniqueToday, s.unique7d, s.uniqueVisitors, s.days['2026-12-28'].uniqueVisitors], [1, 4, 4, 3]);
    rmSync(dir, { recursive: true });
  });
  it('throws away the tokens older versions have collected and keeps what they were counted for', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pk-')), file = join(dir, 'feedback.json'), hash = (c) => c.repeat(64);
    writeFileSync(file, JSON.stringify({
      items: [{ id: 'x', category: 'bug', text: 'Knopf kaputt' }], config: { announcement: 'Hallo' }, statsSalt: 'salz',
      stats: { visits: 9, fights: 4, onlineRooms: 1, likes: 2, fighters: { merz: 4 }, uniqueHashes: [hash('a'), hash('b')], days: { '2026-12-27': { visits: 5, fights: 3, onlineRooms: 0, uniqueHashes: [hash('a'), hash('b')] }, '2026-12-28': { visits: 4, fights: 1, onlineRooms: 1, uniqueHashes: [hash('a')] } } },
    }));
    const store = new FeedbackStore(dir), s = store.publicStats(Date.UTC(2026, 11, 28, 12));
    assert.deepEqual([s.visits, s.uniqueVisitors, s.uniqueToday, s.unique7d, s.fights, s.likes], [9, 3, 1, 3, 4, 2]);
    // from the disk they go at once, not only when somebody writes the next message
    const text = readFileSync(file, 'utf8'); for (const x of ['uniqueHashes', 'salz', hash('a'), hash('b')]) assert.ok(!text.includes(x), x);
    assert.ok(text.includes('Knopf kaputt') && text.includes('Hallo'));
    assert.deepEqual(new FeedbackStore(dir).publicStats(Date.UTC(2026, 11, 28, 12)), s, 'a second start changes nothing');
    rmSync(dir, { recursive: true });
  });
  it('keeps the numbers of single days for sixty days, even if nobody comes or nothing is counted any more', () => {
    const DAY = 86_400_000, day = (n) => Date.UTC(2026, 0, 1) + n * DAY, days = (store) => Object.keys(store.data.stats.days).sort();
    // one visit a week: what counts is the calendar, not how many days had visitors
    const store = new FeedbackStore(null);
    for (let n = 0; n <= 210; n += 7) store.count('visit', '', day(n), '192.0.2.7 Firefox');
    assert.deepEqual(days(store), [154, 161, 168, 175, 182, 189, 196, 203, 210].map((n) => new Date(day(n)).toISOString().slice(0, 10)));
    // exactly sixty of them when somebody comes every day
    const busy = new FeedbackStore(null);
    for (let n = 0; n < 100; n++) busy.count('visit', '', day(n), '192.0.2.7 Firefox');
    assert.equal(days(busy).length, 60);
    // the operator has switched the statistics off, and the server is started again months later
    store.setConfig({ statsEnabled: false });
    createFeedbackHandler({ store, env: {}, now: () => day(250) });
    assert.deepEqual(days(store), ['2026-07-16', '2026-07-23', '2026-07-30']);
    createFeedbackHandler({ store, env: {}, now: () => day(400) });
    assert.deepEqual(days(store), []);
    assert.equal(store.data.stats.visits, 31, 'the totals stay');
  });
  it('forgets them while it is running, too', async (t) => {
    t.mock.timers.enable({ apis: ['setInterval'] });
    const store = new FeedbackStore(null); let now = Date.UTC(2026, 0, 1);
    store.count('visit', '', now, '192.0.2.7 Firefox');
    createFeedbackHandler({ store, env: {}, now: () => now });
    now += 59 * 86_400_000; t.mock.timers.tick(5 * 60_000); assert.equal(Object.keys(store.data.stats.days).length, 1);
    now += 86_400_000; t.mock.timers.tick(5 * 60_000); assert.equal(Object.keys(store.data.stats.days).length, 0);
  });
  it('refuses what is too long and counts only fighters there are', async () => {
    await withGame({}, async (port, { feedbackStore }) => {
      assert.equal((await post(port, '/feedback', { category: 'bug', text: 'x'.repeat(40_000) })).status, 413);
      for (const fighter of ['constructor', '__proto__', 'nobody', 'merkel', 'storyhero']) assert.equal((await post(port, '/stats', { event: 'fight', fighter })).status, 200);
      assert.deepEqual({ ...feedbackStore.data.stats.fighters }, { merkel: 1, storyhero: 1 }); assert.equal(feedbackStore.data.stats.fights, 5);
      for (const body of ['null', '[]', '"x"', '{']) assert.ok((await post(port, '/admin/login', body)).status === 401, body);
    });
  });
  it('hearts without a word are counted, and no number of them pushes a message out', async () => {
    await withGame({}, async (port, { feedbackStore: store }) => {
      const { id } = await (await post(port, '/feedback', { category: 'bug', text: 'Knopf kaputt\r\n\r\n\r\n\r\n\r\nwirklich' })).json();
      const r = await post(port, '/feedback', { category: 'like', text: '  ' });
      assert.equal(r.status, 201); assert.equal((await r.json()).id, undefined);
      assert.equal(store.publicStats().likes, 1); assert.deepEqual(store.data.items.map((i) => i.text), ['Knopf kaputt\n\nwirklich']);
      assert.equal((await post(port, '/feedback', { category: 'like', text: 'Der Einzug!' })).status, 201); assert.equal(store.data.items.length, 2);
      // full: nothing that waits for an answer is given up
      while (store.data.items.length < 1000) store.data.items.unshift({ id: `x${store.data.items.length}`, category: 'add', text: 'mehr', status: 'new' });
      assert.equal((await post(port, '/feedback', { category: 'bug', text: 'eins zu viel' })).status, 503);
      store.update('x500', { status: 'done' });
      assert.equal((await post(port, '/feedback', { category: 'bug', text: 'passt wieder' })).status, 201);
      assert.equal(store.data.items.length, 1000); assert.ok(store.data.items.some((i) => i.id === id)); assert.ok(!store.data.items.some((i) => i.id === 'x500'));
    });
  });
  it('does not sign with the password', async () => {
    let token = '';
    await withGame({}, async (port) => { ({ token } = await (await post(port, '/admin/login', { password: 'test-pw' })).json()); });
    const [exp, sig] = token.split('.');
    assert.notEqual(sig, createHmac('sha256', 'test-pw').update(exp).digest('hex'));
  });
});
