import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { FeedbackStore, createFeedbackHandler } from '../src/feedback.js';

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
      const post = (path, body, token) => fetch(`${base}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
      let r = await post('/feedback', { category: 'bug', text: 'Knopf kaputt' });
      const { id } = await r.json(); assert.ok(id);
      r = await post('/stats', { event: 'visit', visitor: 'visitor-token-aaaa-1111' }); assert.equal(r.status, 200);
      r = await post('/stats', { event: 'visit', visitor: 'visitor-token-aaaa-1111' }); assert.equal(r.status, 200);
      r = await post('/stats', { event: 'visit', visitor: 'visitor-token-bbbb-2222' }); assert.equal(r.status, 200);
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
      assert.ok(!JSON.stringify(stats).includes('visitor-token'), 'raw token must not be exposed');
      assert.ok(!('uniqueHashes' in stats), 'hashes must not leave the server');
      r = await fetch(`${base}/admin/status`, { headers: { authorization: `Bearer ${token}` } });
      assert.equal((await r.json()).feedbackNew, 0);
      const future = new Date(Date.now() + 86400000).toISOString();
      r = await fetch(`${base}/admin/config`, { method: 'PUT', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ announcement: 'Morgen!', announcementFrom: future, onlineEnabled: false }) });
      assert.equal(r.status, 200);
      r = await fetch(`${base}/config`); const cfg = await r.json();
      assert.equal(cfg.announcement, ''); assert.equal(cfg.onlineEnabled, false);
      r = await fetch(`${base}/admin/export`, { headers: { authorization: `Bearer ${token}` } });
      assert.match(r.headers.get('content-disposition'), /backup/);
      assert.equal((await r.json()).items.length, 1);
    });
  });
});
