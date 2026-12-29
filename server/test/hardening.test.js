// What a stranger can send must never stop the relay, get around a limit or cost stored data.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import WebSocket from 'ws';
import { FeedbackStore } from '../src/feedback.js';
import { createGameServer } from '../src/index.js';
import { PROTOCOL } from '../src/validate.js';

async function start(t, options = {}) {
  const server = createGameServer({ env: { ADMIN_PASSWORD: 'test-pw' }, feedbackStore: new FeedbackStore(null), ...options });
  const { port } = await server.listen(0, '127.0.0.1');
  t.after(() => server.close());
  const base = `http://127.0.0.1:${port}`;
  return {
    base,
    ws: `ws://127.0.0.1:${port}`,
    post: (path, body, headers = {}) => fetch(base + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }),
  };
}
function folder(t) {
  const dir = mkdtempSync(join(tmpdir(), 'pk-relay-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const open = (url) => new Promise((resolve, reject) => {
  const ws = new WebSocket(url);
  ws.once('open', () => resolve(ws)); ws.once('error', reject);
});
const next = (ws) => new Promise((resolve) => ws.once('message', (d) => resolve(JSON.parse(d.toString()))));
const quiet = (t) => t.mock.method(console, 'error', () => undefined);

describe('hardening', () => {
  it('answers malformed requests and keeps running', async (t) => {
    const { base, post } = await start(t);
    assert.equal((await post('/feedback', { category: 'bug', text: 'Knopf kaputt' })).status, 201);
    for (const path of ['//', '/feedback/%', '/feedback/%E0%A4%A', '/?a=%']) assert.equal((await fetch(base + path)).status, 404, path);
    for (const body of ['', 'null', '[]', '7', '{', '{"category":"bug","text":{"toString":1}}']) assert.ok((await post('/feedback', body)).status < 600, body);
    assert.equal((await fetch(`${base}/health`)).status, 200);
  });

  it('a failing disk costs an error message, not the relay', async (t) => {
    quiet(t);
    const store = new FeedbackStore(null);
    store.save = () => { throw new Error('disk full'); };
    const { base, ws, post } = await start(t, { feedbackStore: store });
    assert.equal((await post('/feedback', { category: 'bug', text: 'Knopf kaputt' })).status, 500);
    assert.equal((await post('/stats', { event: 'visit' })).status, 200);
    const socket = await open(ws);
    socket.send(JSON.stringify({ t: 'create', name: 'A', fighter: 'merz', outfit: 0, build: '1', protocol: PROTOCOL }));
    assert.equal((await next(socket)).t, 'room');
    assert.equal((await fetch(`${base}/health`)).status, 200);
  });

  it('a made-up sender address does not reset the login limit', async (t) => {
    const { post } = await start(t);
    const codes = [];
    for (let i = 0; i < 12; i += 1) codes.push((await post('/admin/login', { password: 'wrong' }, { 'x-forwarded-for': `10.0.0.${i}`, 'fly-client-ip': `10.0.1.${i}` })).status);
    assert.deepEqual(codes, [...Array(10).fill(401), 429, 429]);
  });

  it('on Fly every visitor has a limit of their own, and nobody can lock out the others', async (t) => {
    const { post } = await start(t, { env: { ADMIN_PASSWORD: 'test-pw', FLY_APP_NAME: 'relay' } });
    const login = async (ip) => (await post('/admin/login', { password: 'wrong' }, { 'fly-client-ip': ip })).status;
    for (let i = 0; i < 10; i += 1) assert.equal(await login('10.0.0.1'), 401);
    assert.equal(await login('10.0.0.1'), 429);
    for (let i = 0; i < 90; i += 1) assert.equal(await login(`10.0.1.${i}`), 401);
    // more wrong guesses than any shared limit would take, and the right password still gets in from elsewhere
    for (let i = 0; i < 20; i += 1) assert.equal(await login(`10.0.3.${i}`), 401);
    assert.equal((await post('/admin/login', { password: 'test-pw' }, { 'fly-client-ip': '10.0.2.1' })).status, 200);
  });

  it('a token is not signed with the password', async (t) => {
    const { base, post } = await start(t);
    const exp = Date.now() + 60_000, sig = createHmac('sha256', 'test-pw').update(String(exp)).digest('hex');
    assert.equal((await fetch(`${base}/admin/stats`, { headers: { authorization: `Bearer ${exp}.${sig}` } })).status, 401);
    const { token } = await (await post('/admin/login', { password: 'test-pw' })).json();
    assert.equal((await fetch(`${base}/admin/stats`, { headers: { authorization: `Bearer ${token}` } })).status, 200);
  });

  it('without a password the admin is closed', async (t) => {
    const { post } = await start(t, { env: { ADMIN_SECRET: 'only-a-secret' } });
    assert.equal((await post('/admin/login', { password: '' })).status, 503);
  });

  it('refuses writes that another website sends', async (t) => {
    const { post } = await start(t, { allowedOrigins: ['https://pk.example'] });
    const body = { category: 'bug', text: 'Knopf kaputt' };
    assert.equal((await post('/feedback', body, { origin: 'https://other.example' })).status, 403);
    assert.equal((await post('/feedback', body, { origin: 'https://pk.example' })).status, 201);
  });

  // per address it is different: the connection beyond the limit gets in and is closed with 1008, see integration.test.js
  it('limits connections in total, and frees the place again', async (t) => {
    const { ws } = await start(t, { maxConnections: 2 });
    const a = await open(ws); await open(ws);
    await assert.rejects(open(ws), /503/);
    a.close(); await new Promise((r) => a.once('close', r));
    let again; for (let i = 0; i < 20 && !again; i += 1) again = await open(ws).catch(() => new Promise((r) => setTimeout(r, 25)));
    assert.ok(again);
  });

  it('closes a connection that never enters a room, and leaves a waiting host alone', async (t) => {
    const { ws } = await start(t, { heartbeatMs: 20, roomlessMs: 60 });
    const idle = await open(ws), host = await open(ws);
    host.send(JSON.stringify({ t: 'create', name: 'A', fighter: 'merz', outfit: 0, build: '1', protocol: PROTOCOL }));
    assert.equal(await new Promise((r) => idle.once('close', r)), 1001);
    await new Promise((r) => setTimeout(r, 120));
    assert.equal(host.readyState, WebSocket.OPEN);
  });
});

describe('stored data', () => {
  it('survives a restart', (t) => {
    const dir = folder(t);
    new FeedbackStore(dir).add({ id: 'a', text: 'bleibt' });
    assert.equal(new FeedbackStore(dir).data.items[0].text, 'bleibt');
  });

  it('keeps a damaged file instead of overwriting it', (t) => {
    quiet(t);
    for (const damaged of ['{"items":[{"id":"a"', 'null', '{"config":{}}']) {
      const dir = folder(t);
      writeFileSync(join(dir, 'feedback.json'), damaged);
      const store = new FeedbackStore(dir);
      store.count('visit');
      store.flush(); // counters are written a little later, this writes them now
      const kept = readdirSync(dir).find((n) => n.startsWith('feedback.json.damaged-'));
      assert.ok(kept, damaged);
      assert.equal(readFileSync(join(dir, kept), 'utf8'), damaged);
      assert.equal(new FeedbackStore(dir).data.stats.visits, 1);
    }
  });

  it('an unreadable file is never replaced', (t) => {
    quiet(t);
    const dir = folder(t), file = join(dir, 'feedback.json');
    mkdirSync(file); // reading fails, whatever the platform
    const store = new FeedbackStore(dir);
    store.count('visit');
    store.flush();
    assert.ok(existsSync(file) || readdirSync(dir).some((n) => n.startsWith('feedback.json.damaged-')));
  });

  it('statistics stay small, whatever is sent', () => {
    const store = new FeedbackStore(null);
    for (let i = 0; i < 9; i += 1) { store.count('visit', '', Date.now(), `visitor-token-000${i}`); store.count('fight', `figur-${i}`); }
    store.count('fight', 'merz'); store.count('fight', 'constructor');
    const { stats } = store.data;
    assert.equal(stats.visits, 9); assert.equal(stats.fights, 11);
    // visitors are a number and nothing else, and only fighters there are get a counter
    assert.equal(stats.visitors, 9); assert.ok(!JSON.stringify(store.data).includes('visitor-token'));
    assert.deepEqual(stats.fighters, { merz: 1 });
  });
});
