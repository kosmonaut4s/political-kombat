// Profiles of players: a nickname, a password if they want one, and how far they have come in the whole game.
// Without a password only the browser that made the profile gets in, by a random token; the server keeps nothing but hashes of tokens and passwords.
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import { TooLong, caller, cors, createLimiter, json, readBody } from './feedback.js';
import { publicName } from './validate.js';

const derive = promisify(scrypt);
const MAX_PROFILES = 50_000;
/** A profile is open in so many browsers at most; the one that has not been used for the longest time makes room. */
const MAX_TOKENS = 10;
const MAX_SAVE = 12_000;
const PARTS = ['progress', 'wallet', 'energy', 'scenes', 'guide', 'avatar', 'style'];
const RESERVED = new Set(['admin', 'administrator', 'moderator', 'system', 'server', 'spieler', 'player']);

/** The nickname as it is shown, or null. Latin letters only: otherwise somebody could look like somebody else. */
export function cleanNick(value) {
  if (typeof value !== 'string' || value.length > 40) return null;
  const nick = value.normalize('NFKC').trim().replace(/ +/g, ' ');
  if (!/^[\p{Script=Latin}\d][\p{Script=Latin}\d ._-]{1,14}[\p{Script=Latin}\d]$/u.test(nick)) return null;
  return RESERVED.has(keyOf(nick)) || publicName(nick) !== nick ? null : nick;
}
/** Two names that only differ in case, spaces or dots are the same one. */
const keyOf = (nick) => nick.toLowerCase().replace(/[ ._-]/g, '');
const cleanPassword = (p) => (typeof p === 'string' && p.length >= 8 && p.length <= 128 ? p : null);
/** What the game knows how to read. The game checks every value again before it uses it. */
function cleanSave(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const text = JSON.stringify(Object.fromEntries(PARTS.filter((k) => Object.hasOwn(value, k)).map((k) => [k, value[k]])));
  return text.length <= MAX_SAVE ? text : null;
}
const digest = (token) => createHash('sha256').update(token).digest('hex');
async function lock(password) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await derive(password, salt, 64)).toString('hex')}`; }
async function fits(password, locked) {
  // somebody who does not exist takes as long as a wrong password
  const [salt, want] = (locked || `${'0'.repeat(32)}:${'0'.repeat(128)}`).split(':').map((h) => Buffer.from(h, 'hex'));
  return timingSafeEqual(await derive(password, salt, 64), want) && !!locked;
}

export class ProfileStore {
  /** Is called with the number of a profile before it goes, in the same transaction: credits that belong to somebody else must not go with it. */
  farewell = null;
  constructor(dir) {
    if (dir) mkdirSync(dir, { recursive: true });
    this.db = new DatabaseSync(dir ? join(dir, 'profiles.db') : ':memory:');
    this.db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000;
      CREATE TABLE IF NOT EXISTS profile (id TEXT PRIMARY KEY, key TEXT NOT NULL UNIQUE, nick TEXT NOT NULL, password TEXT, save TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1, made INTEGER NOT NULL, seen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS token (hash TEXT PRIMARY KEY, profile TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, seen INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS token_profile ON token(profile);`);
  }
  get size() { return this.db.prepare('SELECT count(*) AS n FROM profile').get().n; }
  byNick(nick) { return this.db.prepare('SELECT * FROM profile WHERE key = ?').get(keyOf(nick)); }
  byId(id) { return this.db.prepare('SELECT * FROM profile WHERE id = ?').get(id); }
  byToken(token) { return this.db.prepare('SELECT p.*, t.hash FROM token t JOIN profile p ON p.id = t.profile WHERE t.hash = ?').get(digest(token)); }
  /** null: somebody else has this name */
  create(nick, save, now) {
    const id = randomUUID();
    const { changes } = this.db.prepare('INSERT INTO profile (id, key, nick, save, made, seen) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (key) DO NOTHING').run(id, keyOf(nick), nick, save, now, now);
    return Number(changes) ? id : null;
  }
  admit(id, now) {
    const token = randomBytes(32).toString('base64url');
    this.db.prepare('INSERT INTO token (hash, profile, seen) VALUES (?, ?, ?)').run(digest(token), id, now);
    this.db.prepare('DELETE FROM token WHERE profile = ?1 AND hash NOT IN (SELECT hash FROM token WHERE profile = ?1 ORDER BY seen DESC, rowid DESC LIMIT ?2)').run(id, MAX_TOKENS);
    return token;
  }
  use(p, now) { this.db.prepare('UPDATE token SET seen = ? WHERE hash = ?').run(now, p.hash); this.db.prepare('UPDATE profile SET seen = ? WHERE id = ?').run(now, p.id); }
  /** Only on top of what the browser has seen: whoever has played on another device meanwhile loses nothing. */
  keep(id, save, rev) { return Number(this.db.prepare('UPDATE profile SET save = ?, rev = rev + 1 WHERE id = ? AND rev = ?').run(save, id, rev).changes) > 0; }
  rename(id, nick) {
    const other = this.byNick(nick);
    if (other && other.id !== id) return false;
    this.db.prepare('UPDATE profile SET nick = ?, key = ? WHERE id = ?').run(nick, keyOf(nick), id); return true;
  }
  /** A new password ends every other login. */
  setPassword(p, locked) { this.db.prepare('UPDATE profile SET password = ? WHERE id = ?').run(locked, p.id); this.db.prepare('DELETE FROM token WHERE profile = ? AND hash <> ?').run(p.id, p.hash); }
  leave(p) { this.db.prepare('DELETE FROM token WHERE hash = ?').run(p.hash); }
  remove(id) {
    this.db.exec('BEGIN IMMEDIATE');
    try { this.farewell?.(id); this.db.prepare('DELETE FROM profile WHERE id = ?').run(id); this.db.exec('COMMIT'); } catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* SQLite has already done it */ } throw e; }
  }
  close() { this.db.close(); }
}

/** `store` null: the disk could not be used. The fights go on, and the game keeps everything in the browser until later. */
export function createProfileHandler({ store, env = process.env, now = () => Date.now() }) {
  const { limited } = createLimiter(now);
  const view = (p) => ({ nick: p.nick, password: !!p.password, rev: p.rev, save: JSON.parse(p.save) });
  return async function handle(req, res, allowedOrigins) {
    const url = (req.url || '/').split('?')[0];
    if (url !== '/profile' && !url.startsWith('/profile/')) return false;
    cors(req, res, allowedOrigins);
    try { await answer(req, res, allowedOrigins, url); } catch (e) {
      if (!(e instanceof TooLong)) console.error('profile:', e.message);
      if (res.headersSent) res.end(); else { res.setHeader('connection', 'close'); json(res, e instanceof TooLong ? 413 : 500, { ok: false }); }
    }
    return true;
  };

  async function answer(req, res, allowedOrigins, url) {
    const no = (code, error) => json(res, code, { ok: false, error });
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (req.headers.origin && allowedOrigins && !allowedOrigins.includes(req.headers.origin)) { no(403, 'origin'); return; }
    if (!store) { no(503, 'storage'); return; }
    const ip = caller(req, env), at = `${req.method} ${url}`;
    if (limited(`all:${ip}`, 3000)) { no(429, 'rate'); return; }

    if (at === 'POST /profile') {
      const b = await readBody(req), nick = cleanNick(b?.nick), save = cleanSave(b?.save);
      if (!nick) { no(400, 'nick'); return; }
      if (!save) { no(400, 'save'); return; }
      if (store.byNick(nick)) { no(409, 'taken'); return; }
      // a whole class behind one router still fits
      if (limited(`new:${ip}`, 40)) { no(429, 'rate'); return; }
      if (store.size >= MAX_PROFILES) { no(503, 'full'); return; }
      const id = store.create(nick, save, now());
      if (!id) { no(409, 'taken'); return; }
      json(res, 201, { ok: true, token: store.admit(id, now()), ...view(store.byNick(nick)) }); return;
    }
    if (at === 'POST /profile/login') {
      const b = await readBody(req), nick = typeof b?.nick === 'string' ? b.nick.slice(0, 40).normalize('NFKC') : '', password = cleanPassword(b?.password);
      if (limited(`login:${ip}`, 30) || limited(`login-to:${digest(keyOf(nick))}`, 100)) { no(429, 'rate'); return; }
      const p = store.byNick(nick);
      if (!password || !await fits(password, p?.password)) { no(401, 'login'); return; }
      json(res, 200, { ok: true, token: store.admit(p.id, now()), ...view(p) }); return;
    }

    const token = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization || '')?.[1], me = token && store.byToken(token);
    if (!me) { no(401, 'token'); return; }
    if (at === 'GET /profile') { store.use(me, now()); json(res, 200, { ok: true, ...view(me) }); return; }
    if (at === 'DELETE /profile') { store.remove(me.id); json(res, 200, { ok: true }); return; }
    if (at === 'POST /profile/logout') {
      // nobody could ever get in again
      if (!me.password) { no(409, 'no-password'); return; }
      store.leave(me); json(res, 200, { ok: true }); return;
    }
    if (at === 'PUT /profile/save') {
      const b = await readBody(req), save = cleanSave(b?.save);
      if (!save || !Number.isSafeInteger(b.rev)) { no(400, 'save'); return; }
      const done = store.keep(me.id, save, b.rev), p = store.byToken(token);
      if (!p) { no(401, 'token'); return; }
      if (done) json(res, 200, { ok: true, rev: p.rev }); else json(res, 409, { ok: false, error: 'rev', ...view(p) });
      return;
    }
    if (at === 'PUT /profile/nick') {
      const nick = cleanNick((await readBody(req))?.nick);
      if (!nick) { no(400, 'nick'); return; }
      if (limited(`nick:${me.id}`, 10)) { no(429, 'rate'); return; }
      if (!store.rename(me.id, nick)) { no(409, 'taken'); return; }
      json(res, 200, { ok: true, nick }); return;
    }
    if (at === 'PUT /profile/password') {
      const b = await readBody(req), password = cleanPassword(b?.password);
      if (!password) { no(400, 'password'); return; }
      if (limited(`password:${me.id}`, 10)) { no(429, 'rate'); return; }
      if (me.password && !await fits(typeof b.old === 'string' ? b.old.slice(0, 128) : '', me.password)) { no(403, 'old'); return; }
      const locked = await lock(password), p = store.byToken(token);
      // another browser may have set one while this one was calculating
      if (!p || p.password !== me.password) { no(409, 'old'); return; }
      store.setPassword(p, locked); json(res, 200, { ok: true }); return;
    }
    no(404, 'unknown');
  }
}
