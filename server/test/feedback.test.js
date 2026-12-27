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
});
