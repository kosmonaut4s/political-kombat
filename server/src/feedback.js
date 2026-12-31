// Feedback + admin: server-side auth, persistent JSON storage on a Fly volume.
// Secrets come only from env (ADMIN_PASSWORD / ADMIN_PASSWORD_HASH, ADMIN_SECRET).
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIGHTERS } from './validate.js';

export const CATEGORIES = ['add', 'remove', 'bug', 'like'];
const DEFAULT_CONFIG = { announcement: '', announcementFrom: '', announcementUntil: '', feedbackEnabled: true, maintenance: '', onlineEnabled: true, statsEnabled: true, berlinFree: false };
export const STATUSES = ['new', 'doing', 'done'];
/** `visitors`: everybody once a day, added up. */
const emptyStats = () => ({ visits: 0, visitors: 0, fights: 0, onlineRooms: 0, likes: 0, fighters: {}, days: {} });
const emptyDay = () => ({ visits: 0, visitors: 0, fights: 0, onlineRooms: 0 });
/** The visitors of a day are told apart up to this many, so that nobody can fill the memory with invented ones. */
const MAX_VISITORS = 200_000;
/** Messages that are kept. When there are more, those that are done make room; one that is still waiting for an answer never does. */
const MAX_ITEMS = 1000;
/** Counters are written to disk at most this often, everything else at once. */
const SAVE_EVERY_MS = 5000;
const MAX_BODY = 16_384;
const HOUR = 3600_000;
const DAY = 24 * HOUR;
/** The numbers of single days are there for a look back at the last weeks, the totals stay. */
const KEEP_DAYS = 60;
const SWEEP_MS = 5 * 60_000;
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
/** The limits remember up to this many keys (purpose and address) at a time, so that nobody can fill the memory with invented addresses. */
const MAX_RATE_KEYS = 10_000;
/** The version the admin page and /health name; the one place for it is package.json. */
export const SERVER_VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

export function hashPassword(password, salt = randomUUID()) {
  return `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
}
function passwordOk(password, env) {
  if (typeof password !== 'string' || !password) return false;
  if (env.ADMIN_PASSWORD_HASH) {
    const [salt, hex] = env.ADMIN_PASSWORD_HASH.split(':');
    if (!salt || !hex) return false;
    const got = scryptSync(password, salt, 64);
    const want = Buffer.from(hex, 'hex');
    return got.length === want.length && timingSafeEqual(got, want);
  }
  if (env.ADMIN_PASSWORD) {
    const a = Buffer.from(password), b = Buffer.from(env.ADMIN_PASSWORD);
    return a.length === b.length && timingSafeEqual(a, b);
  }
  return false;
}

export class TooLong extends Error {}

/**
 * The address a request comes from. Fly's proxy writes its header itself; X-Forwarded-For begins with whatever the caller has put there,
 * so everybody could look like somebody else in every request.
 */
export const caller = (req, env = process.env) => networkOf((env.FLY_APP_NAME && req.headers['fly-client-ip']) || req.socket.remoteAddress || '?');

/**
 * What everybody is counted by. With IPv6 a connection has a whole network of addresses (a /64) and could come with a new one in every
 * request, so only the network counts. An IPv4 address in the spelling of IPv6 is an IPv4 address.
 */
export function networkOf(address) {
  if (!address.includes(':')) return address;
  const hex = (a, b) => ((Number(a) << 8) | Number(b)).toString(16);
  const [head, tail] = address.split('%')[0].replace(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/, (_, a, b, c, d) => `${hex(a, b)}:${hex(c, d)}`).split('::');
  const left = head ? head.split(':') : [], right = tail ? tail.split(':') : [];
  const g = [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right].map((x) => parseInt(x, 16) || 0);
  if (g[5] === 0xffff && !g.slice(0, 5).some(Boolean)) return [g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255].join('.');
  return `${g.slice(0, 4).map((x) => x.toString(16)).join(':')}::/64`;
}

export class FeedbackStore {
  constructor(dir) {
    this.dir = dir || null;
    this.file = dir ? join(dir, 'feedback.json') : null;
    this.data = { items: [], config: { ...DEFAULT_CONFIG }, stats: emptyStats() };
    if (this.file && existsSync(this.file)) {
      try { const d = JSON.parse(readFileSync(this.file, 'utf8')); if (!Array.isArray(d.items)) throw new Error('no items'); this.data = { items: d.items, config: { ...DEFAULT_CONFIG, ...d.config }, stats: { ...emptyStats(), ...d.stats } }; } catch (error) { this.#setAside(error); }
    }
    this.timer = null;
    /** null, or why the last attempt to write failed: a full or read-only disk must not take the online fights down with it */
    this.failed = null;
    /** Who has been here today, see `isNew`. Never part of `data`, so it never gets to the disk. */
    this.today = null;
    if (this.dropTokens()) this.save();
  }
  /**
   * Until 0.3.1 every browser had a token of its own, and the file kept a hash of each. What they were for stays as numbers; they
   * themselves go, and with them the salt. True when there was something to throw away.
   */
  dropTokens() {
    const { stats } = this.data, days = Object.values(stats.days ??= {}).filter((d) => d && typeof d === 'object'), had = (o) => 'uniqueHashes' in o;
    if (!had(stats) && !days.some(had)) return false;
    for (const d of days) if (had(d)) { d.visitors = (d.visitors || 0) + (d.uniqueHashes?.length || 0); delete d.uniqueHashes; }
    stats.visitors = days.reduce((n, d) => n + (d.visitors || 0), 0); delete stats.uniqueHashes;
    return true;
  }
  /** Starts empty, but keeps the damaged file for a repair by hand. */
  #setAside(error) {
    const kept = `${this.file}.damaged-${Date.now()}`;
    try { renameSync(this.file, kept); console.error(`stored data is damaged (${error.message}), kept as ${kept}`); }
    catch { this.file = null; console.error(`stored data cannot be read (${error.message}), nothing is saved until the next start`); }
  }
  save() {
    clearTimeout(this.timer); this.timer = null;
    if (!this.file) return;
    try {
      mkdirSync(this.dir, { recursive: true });
      const tmp = `${this.file}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.data));
      renameSync(tmp, this.file);
      this.failed = null;
    } catch (e) {
      if (!this.failed) console.error(`feedback: ${this.file} cannot be written, everything stays in memory:`, e.message);
      this.failed = e.message;
    }
  }
  saveSoon() {
    if (this.file && !this.timer) { this.timer = setTimeout(() => this.save(), SAVE_EVERY_MS); this.timer.unref(); }
  }
  /** Writes what is still waiting, or could not be written before; for the end of the program. */
  flush() { if (this.timer || this.failed) this.save(); }
  /** null when there is no room left */
  add(item) {
    const all = this.data.items;
    if (all.length >= MAX_ITEMS) {
      const old = all.findLastIndex((i) => i.status === 'done' || !i.text);
      if (old < 0) return null;
      all.splice(old, 1);
    }
    all.unshift(item); this.save(); return item;
  }
  /** A heart without a word needs no answer. As messages, a thousand of them would push out everything people have written. */
  like() { this.data.stats.likes += 1; this.saveSoon(); }
  remove(id) { const n = this.data.items.length; this.data.items = this.data.items.filter((i) => i.id !== id); this.save(); return this.data.items.length < n; }
  setConfig(patch) {
    const c = this.data.config;
    for (const k of ['announcement', 'maintenance']) if (typeof patch[k] === 'string') c[k] = patch[k].slice(0, 280);
    for (const k of ['announcementFrom', 'announcementUntil']) if (typeof patch[k] === 'string') c[k] = patch[k].slice(0, 40);
    for (const k of ['feedbackEnabled', 'onlineEnabled', 'statsEnabled', 'berlinFree']) if (typeof patch[k] === 'boolean') c[k] = patch[k];
    this.save(); return c;
  }
  publicConfig(nowMs = Date.now()) {
    const c = { ...this.data.config };
    const from = Date.parse(c.announcementFrom), until = Date.parse(c.announcementUntil);
    if ((Number.isFinite(from) && nowMs < from) || (Number.isFinite(until) && nowMs > until)) c.announcement = '';
    return c;
  }
  update(id, patch) {
    const item = this.data.items.find((i) => i.id === id);
    if (!item) return null;
    if (STATUSES.includes(patch.status)) item.status = patch.status;
    if (typeof patch.reply === 'string') { item.reply = patch.reply.slice(0, 1000); item.replyAt = new Date().toISOString(); }
    this.save(); return item;
  }
  /**
   * True when somebody comes for the first time on that day. `who` (address and browser) is only looked at in the form of a fingerprint
   * with a random key. Key and fingerprints are nowhere but in memory, and with the day they are gone: from then on nobody can tell who
   * was there, not even with the address in hand. The browser keeps nothing for it, so there is nothing to ask the visitor for.
   */
  isNew(day, who) {
    if (this.today?.day !== day) this.today = { day, key: randomBytes(32), seen: new Set() };
    const { key, seen } = this.today, mark = createHmac('sha256', key).update(who).digest('base64');
    if (seen.has(mark) || seen.size >= MAX_VISITORS) return false;
    seen.add(mark); return true;
  }
  count(event, fighter, nowMs = Date.now(), who = '') {
    const st = this.data.stats;
    if (event === 'visit') st.visits += 1;
    else if (event === 'fight') { st.fights += 1; if (FIGHTERS.includes(fighter)) st.fighters[fighter] = (st.fighters[fighter] || 0) + 1; }
    else if (event === 'onlineRoom') st.onlineRooms += 1;
    else return false;
    const day = dayKey(nowMs);
    const d = (st.days[day] ??= emptyDay());
    d[event === 'visit' ? 'visits' : event === 'fight' ? 'fights' : 'onlineRooms'] += 1;
    if (event === 'visit' && who && this.isNew(day, who)) { st.visitors += 1; d.visitors = (d.visitors || 0) + 1; }
    this.prune(nowMs);
    this.saveSoon(); return true;
  }
  /** Forgets who was here yesterday, and the numbers of days long ago. Goes by the calendar and is asked for regularly, so that it also happens when nobody comes or nothing is counted any more. */
  prune(nowMs = Date.now()) {
    if (this.today && this.today.day !== dayKey(nowMs)) this.today = null;
    const { days } = this.data.stats, first = dayKey(nowMs - (KEEP_DAYS - 1) * DAY), old = Object.keys(days).filter((k) => k < first);
    for (const k of old) delete days[k];
    if (old.length) this.saveSoon();
  }
  /** Admin view: totals, and visitors (everybody once a day) of today, of the last seven days and of all time. The names of the fields are those of the older versions, so that game and server fit together in any order. */
  publicStats(nowMs = Date.now()) {
    const st = this.data.stats;
    const last7 = Array.from({ length: 7 }, (_, i) => dayKey(nowMs - i * DAY));
    const sum = (keys, field) => keys.reduce((n, k) => n + (st.days[k]?.[field] || 0), 0);
    const days = {};
    for (const [k, v] of Object.entries(st.days)) days[k] = { visits: v.visits || 0, fights: v.fights || 0, onlineRooms: v.onlineRooms || 0, uniqueVisitors: v.visitors || 0 };
    return {
      visits: st.visits, fights: st.fights, onlineRooms: st.onlineRooms, likes: st.likes, fighters: st.fighters, days,
      visitsToday: sum([dayKey(nowMs)], 'visits'), visits7d: sum(last7, 'visits'),
      uniqueVisitors: st.visitors, uniqueToday: sum([dayKey(nowMs)], 'visitors'), unique7d: sum(last7, 'visitors'),
    };
  }
}

export const cors = (req, res, allowedOrigins) => {
  const origin = req.headers.origin;
  if (origin && (!allowedOrigins || allowedOrigins.includes(origin))) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-headers', 'content-type, authorization');
    res.setHeader('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS');
  }
};
export const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
/** The JSON of a request, null when it is none. Whatever is longer than allowed ends in a `TooLong`. */
export const readBody = (req) => new Promise((resolve, reject) => {
  let raw = '';
  req.on('data', (c) => { raw += c; if (raw.length > MAX_BODY) { raw = ''; req.pause(); reject(new TooLong()); } });
  req.on('end', () => { try { const v = JSON.parse(raw || '{}'); resolve(v && typeof v === 'object' ? v : null); } catch { resolve(null); } });
  req.on('error', () => resolve(null)); req.on('close', () => resolve(null));
});

/** Counts what an address (or anything else) has asked for within the last hour. */
export function createLimiter(now) {
  const hits = new Map(); // purpose and address -> times within the last hour, the most recently used key last
  // addresses are only there against misuse: an hour after the last request nothing of them is left, whether anybody comes by or not
  const forget = () => { const t = now(); for (const [k, v] of hits) if (t - v[v.length - 1] >= HOUR) hits.delete(k); };
  setInterval(forget, SWEEP_MS).unref();
  const limited = (key, max) => {
    const t = now();
    const list = (hits.get(key) || []).filter((x) => t - x < HOUR), over = list.length >= max;
    if (!over) list.push(t);
    hits.delete(key); hits.set(key, list);
    if (hits.size > MAX_RATE_KEYS) hits.delete(hits.keys().next().value); // the one that was not used for the longest time makes room
    return over;
  };
  return { limited, forget };
}

export function createFeedbackHandler({ store, env = process.env, now = () => Date.now(), getRooms = () => 0, startedAt = Date.now(), serverVersion = SERVER_VERSION } = {}) {
  const ready = Boolean(env.ADMIN_PASSWORD_HASH || env.ADMIN_PASSWORD);
  // never signed with the password itself: whoever got hold of a token could try out passwords on it at home. Without ADMIN_SECRET a restart ends all sessions
  const secret = env.ADMIN_SECRET || randomBytes(32).toString('hex');
  const { limited, forget } = createLimiter(now);
  const sweep = () => { const t = now(); forget(); store.prune(t); if (store.failed) store.save(); };
  sweep();
  setInterval(sweep, SWEEP_MS).unref();
  const sign = (exp) => createHmac('sha256', secret).update(String(exp)).digest('hex');
  const authed = (req) => {
    if (!ready) return false;
    const [exp, sig] = String(req.headers.authorization || '').replace(/^Bearer /, '').split('.');
    if (!exp || !sig || Number(exp) < now()) return false;
    const a = Buffer.from(sig), b = Buffer.from(sign(exp));
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const idIn = (path) => { try { return decodeURIComponent(path); } catch { return ''; } };

  /** whoever else has something for the admin asks here */
  handle.authed = authed;
  return handle;

  async function handle(req, res, allowedOrigins) {
    // not `new URL`: that throws for paths like "//"
    const url = (req.url || '/').split('?')[0];
    try { return await answer(req, res, allowedOrigins, url); } catch (e) {
      if (!(e instanceof TooLong)) console.error('feedback:', e);
      if (res.headersSent) res.end(); else { res.setHeader('connection', 'close'); json(res, e instanceof TooLong ? 413 : 500, { ok: false }); }
      return true;
    }
  }

  async function answer(req, res, allowedOrigins, url) {
    if (!['/feedback', '/config', '/stats', '/admin/login', '/admin/feedback', '/admin/config', '/admin/stats', '/admin/status', '/admin/export'].includes(url) && !url.startsWith('/admin/feedback/') && !url.startsWith('/feedback/')) return false;
    cors(req, res, allowedOrigins);
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    if (req.method !== 'GET' && req.headers.origin && allowedOrigins && !allowedOrigins.includes(req.headers.origin)) { json(res, 403, { ok: false, error: 'origin' }); return true; }
    const ip = caller(req, env);
    if (url === '/config' && req.method === 'GET') { json(res, 200, store.publicConfig(now())); return true; }
    if (url === '/stats' && req.method === 'POST') {
      if (!store.data.config.statsEnabled) { json(res, 403, { ok: false, error: 'disabled' }); return true; }
      if (limited(`stats:${ip}`, 120)) { json(res, 429, { ok: false, error: 'rate' }); return true; }
      const b = await readBody(req);
      const fighter = typeof b?.fighter === 'string' ? b.fighter : '';
      if (!b || !['visit', 'fight'].includes(b.event)) { json(res, 400, { ok: false }); return true; }
      // what older versions of the game send along as `visitor` is not looked at any more
      store.count(b.event, fighter, now(), `${ip} ${req.headers['user-agent'] || ''}`);
      json(res, 200, { ok: true }); return true;
    }
    if (url.startsWith('/feedback/') && req.method === 'GET') {
      const item = store.data.items.find((i) => i.id === idIn(url.slice(10)));
      if (!item) { json(res, 404, { ok: false }); return true; }
      json(res, 200, { id: item.id, category: item.category, text: item.text, at: item.at, status: item.status || 'new', reply: item.reply || '', replyAt: item.replyAt || '' });
      return true;
    }
    if (url === '/feedback' && req.method === 'POST') {
      if (!store.data.config.feedbackEnabled) { json(res, 403, { ok: false, error: 'disabled' }); return true; }
      if (limited(`feedback:${ip}`, 10)) { json(res, 429, { ok: false, error: 'rate' }); return true; }
      const b = await readBody(req);
      if (!b || b.website) { json(res, 200, { ok: true }); return true; } // honeypot: silent drop
      const category = CATEGORIES.includes(b.category) ? b.category : null;
      const text = String(b.text || '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, 1000);
      if (!category || (category !== 'like' && text.length < 3)) { json(res, 400, { ok: false, error: 'invalid' }); return true; }
      if (!text) { store.like(); json(res, 201, { ok: true, status: 'new' }); return true; }
      const item = store.add({ id: randomUUID(), category, text, lang: ['en', 'lt', 'ru'].includes(b.lang) ? b.lang : 'de', version: String(b.version || '').slice(0, 20), at: new Date(now()).toISOString(), status: 'new', reply: '' });
      if (!item) { json(res, 503, { ok: false, error: 'full' }); return true; }
      json(res, 201, { ok: true, id: item.id, status: 'new' }); return true;
    }
    if (url === '/admin/login' && req.method === 'POST') {
      if (!ready) { json(res, 503, { ok: false, error: 'not-configured' }); return true; }
      if (limited(`login:${ip}`, 10)) { json(res, 429, { ok: false, error: 'rate' }); return true; }
      const b = await readBody(req);
      if (!passwordOk(b?.password, env)) { json(res, 401, { ok: false }); return true; }
      const exp = now() + 12 * 3600_000;
      json(res, 200, { ok: true, token: `${exp}.${sign(exp)}` }); return true;
    }
    if (url.startsWith('/admin/')) {
      if (!authed(req)) { json(res, 401, { ok: false }); return true; }
      if (url === '/admin/feedback' && req.method === 'GET') { json(res, 200, { items: store.data.items }); return true; }
      if (url.startsWith('/admin/feedback/') && req.method === 'DELETE') { json(res, 200, { ok: store.remove(idIn(url.slice(16))) }); return true; }
      if (url.startsWith('/admin/feedback/') && req.method === 'PUT') {
        const item = store.update(idIn(url.slice(16)), await readBody(req) || {});
        json(res, item ? 200 : 404, item ? { ok: true, item } : { ok: false }); return true;
      }
      if (url === '/admin/config' && req.method === 'GET') { json(res, 200, { config: store.data.config }); return true; }
      if (url === '/admin/config' && req.method === 'PUT') { json(res, 200, { ok: true, config: store.setConfig(await readBody(req) || {}) }); return true; }
      if (url === '/admin/stats' && req.method === 'GET') { json(res, 200, { stats: store.publicStats(now()) }); return true; }
      if (url === '/admin/status' && req.method === 'GET') {
        json(res, 200, { ok: true, serverVersion, uptimeSeconds: Math.floor((now() - startedAt) / 1000), rooms: getRooms(), storage: store.failed ? 'failed' : store.file ? 'disk' : 'memory', feedback: store.data.items.length, feedbackNew: store.data.items.filter((i) => (i.status || 'new') === 'new').length, now: new Date(now()).toISOString() });
        return true;
      }
      if (url === '/admin/export' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="political-kombat-backup.json"' });
        res.end(JSON.stringify({ exportedAt: new Date(now()).toISOString(), items: store.data.items, config: store.data.config, stats: store.publicStats(now()) }, null, 2));
        return true;
      }
    }
    json(res, 404, { ok: false }); return true;
  }
}
