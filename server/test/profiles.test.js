import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ProfileStore, cleanNick, createProfileHandler } from '../src/profiles.js';

const SAVE = { progress: { story: 3 }, wallet: { credits: 120 } };
async function withServer(fn, { store = new ProfileStore(null), origins = null } = {}) {
  const handle = createProfileHandler({ store, env: {} });
  const srv = createServer(async (req, res) => { if (!(await handle(req, res, origins))) { res.writeHead(404); res.end(); } });
  await new Promise((r) => srv.listen(0, r));
  const ask = async (method, path, body, token, headers = {}) => { const r = await fetch(`http://127.0.0.1:${srv.address().port}${path}`, { method, headers: { 'content-type': 'application/json', ...(token && { authorization: `Bearer ${token}` }), ...headers }, body: body && JSON.stringify(body) }); return { status: r.status, ...(await r.json().catch(() => ({}))) }; };
  try { await fn(ask, store); } finally { srv.closeAllConnections(); await new Promise((r) => srv.close(r)); store?.close(); }
}

describe('profiles', () => {
  it('takes names people can read, and no others', () => {
    for (const n of ['Anna', 'Žydrūnas', 'Jörg 2', 'a-b_c.d']) assert.equal(cleanNick(n), n);
    assert.equal(cleanNick('  Anna   B '), 'Anna B');
    for (const n of ['', 'ab', 'x'.repeat(17), '<b>x</b>', 'Аnna', 'Admin', 'ad.min', 'A\u0000nna', 'H1tler', '-ab-', 5, null]) assert.equal(cleanNick(n), null, String(n));
  });
  it('needs nothing but a nickname, which belongs to one player whatever its case', () => withServer(async (ask) => {
    const a = await ask('POST', '/profile', { nick: 'Anna', save: SAVE });
    assert.equal(a.status, 201); assert.equal(a.password, false); assert.deepEqual(a.save, SAVE);
    assert.equal((await ask('POST', '/profile', { nick: 'aNNa', save: SAVE })).error, 'taken');
    assert.equal((await ask('POST', '/profile', { nick: 'An.na', save: SAVE })).error, 'taken');
    assert.equal((await ask('GET', '/profile', null, a.token)).nick, 'Anna');
    assert.equal((await ask('GET', '/profile')).status, 401);
    assert.equal((await ask('GET', '/profile', null, 'x'.repeat(43))).status, 401);
    // without a password the name alone lets nobody in, and nobody can lock themselves out
    assert.equal((await ask('POST', '/profile/login', { nick: 'Anna', password: '00000000' })).status, 401);
    assert.equal((await ask('POST', '/profile/login', { nick: 'Anna' })).status, 401);
    assert.equal((await ask('POST', '/profile/logout', null, a.token)).error, 'no-password');
  }));
  it('gets in elsewhere with a password; a new one needs the old one and ends the other logins', () => withServer(async (ask) => {
    const { token } = await ask('POST', '/profile', { nick: 'Anna', save: SAVE });
    assert.equal((await ask('PUT', '/profile/password', { password: 'kurz' }, token)).status, 400);
    assert.equal((await ask('PUT', '/profile/password', { password: 'erstes-wort' }, token)).status, 200);
    assert.equal((await ask('POST', '/profile/login', { nick: 'Anna', password: 'falsches-wort' })).status, 401);
    const b = await ask('POST', '/profile/login', { nick: 'anna', password: 'erstes-wort' });
    assert.equal(b.status, 200); assert.deepEqual(b.save, SAVE); assert.equal(b.password, true);
    assert.equal((await ask('PUT', '/profile/password', { password: 'zweites-wort' }, b.token)).status, 403);
    assert.equal((await ask('PUT', '/profile/password', { password: 'zweites-wort', old: 'erstes-wort' }, b.token)).status, 200);
    assert.equal((await ask('GET', '/profile', null, token)).status, 401);
    assert.equal((await ask('POST', '/profile/logout', null, b.token)).status, 200);
    assert.equal((await ask('GET', '/profile', null, b.token)).status, 401);
  }));
  it('keeps the save, never over a newer one, and only what the game knows', () => withServer(async (ask) => {
    const { token, rev } = await ask('POST', '/profile', { nick: 'Anna', save: SAVE });
    const next = await ask('PUT', '/profile/save', { rev, save: { wallet: { credits: 5 }, fremd: 1 } }, token);
    assert.equal(next.status, 200); assert.equal(next.rev, rev + 1);
    const late = await ask('PUT', '/profile/save', { rev, save: SAVE }, token);
    assert.equal(late.status, 409); assert.deepEqual(late.save, { wallet: { credits: 5 } }); assert.equal(late.rev, rev + 1);
    assert.equal((await ask('PUT', '/profile/save', { rev: rev + 1, save: { style: 'x'.repeat(13_000) } }, token)).status, 400);
    assert.equal((await ask('PUT', '/profile/save', { rev: rev + 1, save: { style: 'x'.repeat(30_000) } }, token)).status, 413);
    assert.equal((await ask('PUT', '/profile/save', { rev: rev + 1, save: [] }, token)).status, 400);
  }));
  it('can be renamed and deleted', () => withServer(async (ask) => {
    const { token } = await ask('POST', '/profile', { nick: 'Anna', save: SAVE }); await ask('POST', '/profile', { nick: 'Bert', save: SAVE });
    assert.equal((await ask('PUT', '/profile/nick', { nick: 'bert' }, token)).error, 'taken');
    assert.equal((await ask('PUT', '/profile/nick', { nick: 'ANNA' }, token)).nick, 'ANNA');
    assert.equal((await ask('PUT', '/profile/nick', { nick: 'Clara' }, token)).nick, 'Clara');
    assert.equal((await ask('POST', '/profile', { nick: 'Anna', save: SAVE })).status, 201);
    assert.equal((await ask('DELETE', '/profile', null, token)).status, 200);
    assert.equal((await ask('GET', '/profile', null, token)).status, 401);
    assert.equal((await ask('POST', '/profile', { nick: 'Clara', save: SAVE })).status, 201);
  }));
  it('stops whoever tries out passwords, refuses other websites and says so when there is no disk', async () => {
    await withServer(async (ask) => { const got = []; for (let i = 0; i < 32; i++) got.push((await ask('POST', '/profile/login', { nick: 'Anna', password: '' })).status); assert.equal(got[29], 401); assert.equal(got[30], 429); });
    await withServer(async (ask) => { assert.equal((await ask('POST', '/profile', { nick: 'Anna', save: SAVE }, null, { origin: 'https://fremd.example' })).status, 403); }, { origins: ['https://pk.example'] });
    await withServer(async (ask) => { assert.equal((await ask('POST', '/profile', { nick: 'Anna', save: SAVE })).status, 503); }, { store: null });
  });
  it('survives a restart, and neither token nor password can be read from the disk', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'pk-')); let token;
    try {
      await withServer(async (ask) => { ({ token } = await ask('POST', '/profile', { nick: 'Anna', save: SAVE })); await ask('PUT', '/profile/password', { password: 'geheimes-wort' }, token); }, { store: new ProfileStore(dir) });
      const disk = readFileSync(join(dir, 'profiles.db'), 'latin1'); assert.ok(disk.includes('Anna')); assert.ok(!disk.includes(token)); assert.ok(!disk.includes('geheimes-wort'));
      await withServer(async (ask) => { assert.deepEqual((await ask('GET', '/profile', null, token)).save, SAVE); }, { store: new ProfileStore(dir) });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
