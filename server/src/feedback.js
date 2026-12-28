// Feedback + admin: server-side auth, persistent JSON storage on a Fly volume.
// Secrets come only from env (ADMIN_PASSWORD / ADMIN_PASSWORD_HASH, ADMIN_SECRET).
import { createHmac, randomBytes, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const CATEGORIES = ['add', 'remove', 'bug', 'like'];
const DEFAULT_CONFIG = { announcement: '', announcementFrom: '', announcementUntil: '', feedbackEnabled: true, maintenance: '', onlineEnabled: true, statsEnabled: true };
export const STATUSES = ['new', 'doing', 'done'];
const emptyStats = () => ({ visits: 0, fights: 0, onlineRooms: 0, fighters: {}, days: {}, uniqueHashes: [] });
const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10);
const HOUR = 3600_000;
const MAX_RATE_KEYS = 10_000;
// shortcut: beyond these numbers visitors are no longer told apart, a database is due long before that.
const LIMITS = { maxVisitors: 50_000, maxVisitorsPerDay: 5_000, maxFighters: 100 };

/** Address a limit counts for. Only Fly's own header is used, and only on Fly: anybody can send any other one. */
export function clientIp(req, env = process.env) {
  return (env.FLY_APP_NAME && req.headers['fly-client-ip']) || req.socket.remoteAddress || '?';
}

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

export class FeedbackStore {
  constructor(dir, limits = {}) {
    this.limits = { ...LIMITS, ...limits };
    this.dir = dir || null;
    this.file = dir ? join(dir, 'feedback.json') : null;
    this.data = { items: [], config: { ...DEFAULT_CONFIG }, stats: emptyStats(), statsSalt: '' };
    if (this.file && existsSync(this.file)) {
      try { const d = JSON.parse(readFileSync(this.file, 'utf8')); if (!Array.isArray(d.items)) throw new Error('no items'); this.data = { items: d.items, config: { ...DEFAULT_CONFIG, ...d.config }, stats: { ...emptyStats(), ...d.stats }, statsSalt: typeof d.statsSalt === 'string' ? d.statsSalt : '' }; } catch (error) { this.#setAside(error); }
    }
    if (!Array.isArray(this.data.stats.uniqueHashes)) this.data.stats.uniqueHashes = [];
  }
  /** Starts empty, but keeps the damaged file for a repair by hand. */
  #setAside(error) {
    const kept = `${this.file}.damaged-${Date.now()}`;
    try { renameSync(this.file, kept); console.error(`stored data is damaged (${error.message}), kept as ${kept}`); }
    catch { this.file = null; console.error(`stored data cannot be read (${error.message}), nothing is saved until the next start`); }
  }
  save() {
    if (!this.file) return;
    mkdirSync(this.dir, { recursive: true });
    const tmp = `${this.file}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data));
    renameSync(tmp, this.file);
  }
  add(item) { this.data.items.unshift(item); this.data.items = this.data.items.slice(0, 1000); this.save(); return item; }
  remove(id) { const n = this.data.items.length; this.data.items = this.data.items.filter((i) => i.id !== id); this.save(); return this.data.items.length < n; }
  setConfig(patch) {
    const c = this.data.config;
    for (const k of ['announcement', 'maintenance']) if (typeof patch[k] === 'string') c[k] = patch[k].slice(0, 280);
    for (const k of ['announcementFrom', 'announcementUntil']) if (typeof patch[k] === 'string') c[k] = patch[k].slice(0, 40);
    for (const k of ['feedbackEnabled', 'onlineEnabled', 'statsEnabled']) if (typeof patch[k] === 'boolean') c[k] = patch[k];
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
  count(event, fighter, nowMs = Date.now(), visitorToken = '') {
    const st = this.data.stats;
    if (event === 'visit') st.visits += 1;
    else if (event === 'fight') {
      st.fights += 1;
      const known = Object.hasOwn(st.fighters, fighter);
      if (fighter && (known || Object.keys(st.fighters).length < this.limits.maxFighters)) st.fighters[fighter] = (known ? st.fighters[fighter] : 0) + 1;
    }
    else if (event === 'onlineRoom') st.onlineRooms += 1;
    else return false;
    const day = dayKey(nowMs);
    st.days[day] = st.days[day] || { visits: 0, fights: 0, onlineRooms: 0, uniqueHashes: [] };
    if (!Array.isArray(st.days[day].uniqueHashes)) st.days[day].uniqueHashes = [];
    st.days[day][event === 'visit' ? 'visits' : event === 'fight' ? 'fights' : 'onlineRooms'] += 1;
    // Unique visitors: only a salted hash of the random browser token is kept.
    if (event === 'visit' && /^[A-Za-z0-9-]{16,64}$/.test(visitorToken)) {
      if (!this.data.statsSalt) this.data.statsSalt = randomUUID() + randomUUID();
      const hash = createHmac('sha256', this.data.statsSalt).update(visitorToken).digest('hex');
      const note = (list, max) => { if (list.length < max && !list.includes(hash)) list.push(hash); };
      note(st.uniqueHashes, this.limits.maxVisitors);
      note(st.days[day].uniqueHashes, this.limits.maxVisitorsPerDay);
    }
    const keys = Object.keys(st.days).sort();
    for (const k of keys.slice(0, Math.max(0, keys.length - 60))) delete st.days[k];
    try { this.save(); } catch (error) { console.error(`statistics not saved: ${error.message}`); } // never worth a fight
    return true;
  }
  /** Admin view: totals + unique visitors (today / last 7 days / all time), hashes never leave the server. */
  publicStats(nowMs = Date.now()) {
    const st = this.data.stats;
    const last7 = Array.from({ length: 7 }, (_, i) => dayKey(nowMs - i * 86400000));
    const sum = (keys, field) => keys.reduce((n, k) => n + (st.days[k]?.[field] || 0), 0);
    const uniqueIn = (keys) => new Set(keys.flatMap((k) => st.days[k]?.uniqueHashes || [])).size;
    const days = {};
    for (const [k, v] of Object.entries(st.days)) days[k] = { visits: v.visits || 0, fights: v.fights || 0, onlineRooms: v.onlineRooms || 0, uniqueVisitors: (v.uniqueHashes || []).length };
    return {
      visits: st.visits, fights: st.fights, onlineRooms: st.onlineRooms, fighters: st.fighters, days,
      visitsToday: sum([dayKey(nowMs)], 'visits'), visits7d: sum(last7, 'visits'),
      uniqueVisitors: st.uniqueHashes.length, uniqueToday: uniqueIn([dayKey(nowMs)]), unique7d: uniqueIn(last7),
    };
  }
}

export function createFeedbackHandler({ store, env = process.env, now = () => Date.now(), getRooms = () => 0, startedAt = Date.now(), serverVersion = '0.3.0' } = {}) {
  const hasPassword = Boolean(env.ADMIN_PASSWORD_HASH || env.ADMIN_PASSWORD);
  // Without ADMIN_SECRET a login lasts until the next start of the server. The password itself never signs anything.
  const secret = env.ADMIN_SECRET || randomBytes(32).toString('hex');
  const hits = new Map(); // purpose and address -> times within the last hour, the most recently used key last
  const limited = (key, max) => {
    const t = now();
    for (const [k, times] of hits) { if (hits.size <= MAX_RATE_KEYS && t - times.at(-1) < HOUR) break; hits.delete(k); }
    const list = (hits.get(key) || []).filter((x) => t - x < HOUR);
    if (list.length >= max) return true;
    list.push(t); hits.delete(key); hits.set(key, list);
    return false;
  };
  const sign = (exp) => createHmac('sha256', secret).update(String(exp)).digest('hex');
  const authed = (req) => {
    if (!hasPassword) return false;
    const [exp, sig] = String(req.headers.authorization || '').replace(/^Bearer /, '').split('.');
    if (!exp || !sig || Number(exp) < now()) return false;
    const a = Buffer.from(sig), b = Buffer.from(sign(exp));
    return a.length === b.length && timingSafeEqual(a, b);
  };
  const cors = (req, res, allowedOrigins) => {
    const origin = req.headers.origin;
    if (origin && (!allowedOrigins || allowedOrigins.includes(origin))) {
      res.setHeader('access-control-allow-origin', origin);
      res.setHeader('access-control-allow-headers', 'content-type, authorization');
      res.setHeader('access-control-allow-methods', 'GET, POST, PUT, DELETE, OPTIONS');
    }
  };
  const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }); res.end(JSON.stringify(obj)); };
  const body = (req) => new Promise((resolve) => {
    let raw = ''; req.on('data', (c) => { raw += c; if (raw.length > 16384) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve(null); } });
    req.on('error', () => resolve(null)); req.on('close', () => resolve(null));
  });

  return async function handle(req, res, allowedOrigins) {
    const url = req.url.split('?')[0];
    if (!['/feedback', '/config', '/stats', '/admin/login', '/admin/feedback', '/admin/config', '/admin/stats', '/admin/status', '/admin/export'].includes(url) && !url.startsWith('/admin/feedback/') && !url.startsWith('/feedback/')) return false;
    cors(req, res, allowedOrigins);
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    if (req.method !== 'GET' && req.headers.origin && allowedOrigins && !allowedOrigins.includes(req.headers.origin)) { json(res, 403, { ok: false, error: 'origin' }); return true; }
    const ip = clientIp(req, env);
    if (url === '/config' && req.method === 'GET') { json(res, 200, store.publicConfig(now())); return true; }
    if (url === '/stats' && req.method === 'POST') {
      if (!store.data.config.statsEnabled) { json(res, 403, { ok: false, error: 'disabled' }); return true; }
      if (limited(`stats:${ip}`, 120)) { json(res, 429, { ok: false, error: 'rate' }); return true; }
      const b = await body(req);
      const fighter = typeof b?.fighter === 'string' && /^[a-z0-9-]{1,40}$/.test(b.fighter) ? b.fighter : '';
      if (!b || !['visit', 'fight'].includes(b.event)) { json(res, 400, { ok: false }); return true; }
      store.count(b.event, fighter, now(), typeof b.visitor === 'string' ? b.visitor : '');
      json(res, 200, { ok: true }); return true;
    }
    if (url.startsWith('/feedback/') && req.method === 'GET') {
      const item = store.data.items.find((i) => i.id === url.slice(10));
      if (!item) { json(res, 404, { ok: false }); return true; }
      json(res, 200, { id: item.id, category: item.category, text: item.text, at: item.at, status: item.status || 'new', reply: item.reply || '', replyAt: item.replyAt || '' });
      return true;
    }
    if (url === '/feedback' && req.method === 'POST') {
      if (!store.data.config.feedbackEnabled) { json(res, 403, { ok: false, error: 'disabled' }); return true; }
      if (limited(`feedback:${ip}`, 10)) { json(res, 429, { ok: false, error: 'rate' }); return true; }
      const b = await body(req);
      if (!b || b.website) { json(res, 200, { ok: true }); return true; } // honeypot: silent drop
      const category = CATEGORIES.includes(b.category) ? b.category : null;
      const text = String(b.text || '').trim().slice(0, 1000);
      if (!category || (category !== 'like' && text.length < 3)) { json(res, 400, { ok: false, error: 'invalid' }); return true; }
      const item = store.add({ id: randomUUID(), category, text, lang: b.lang === 'en' ? 'en' : 'de', version: String(b.version || '').slice(0, 20), at: new Date(now()).toISOString(), status: 'new', reply: '' });
      json(res, 201, { ok: true, id: item.id, status: 'new' }); return true;
    }
    if (url === '/admin/login' && req.method === 'POST') {
      if (!hasPassword) { json(res, 503, { ok: false, error: 'not-configured' }); return true; }
      if (limited(`login:${ip}`, 10) || limited('login', 100)) { json(res, 429, { ok: false, error: 'rate' }); return true; }
      const b = await body(req);
      if (!passwordOk(b?.password, env)) { json(res, 401, { ok: false }); return true; }
      const exp = now() + 12 * 3600_000;
      json(res, 200, { ok: true, token: `${exp}.${sign(exp)}` }); return true;
    }
    if (url.startsWith('/admin/')) {
      if (!authed(req)) { json(res, 401, { ok: false }); return true; }
      if (url === '/admin/feedback' && req.method === 'GET') { json(res, 200, { items: store.data.items }); return true; }
      if (url.startsWith('/admin/feedback/') && req.method === 'DELETE') { json(res, 200, { ok: store.remove(url.slice(16)) }); return true; }
      if (url.startsWith('/admin/feedback/') && req.method === 'PUT') {
        const item = store.update(url.slice(16), await body(req) || {});
        json(res, item ? 200 : 404, item ? { ok: true, item } : { ok: false }); return true;
      }
      if (url === '/admin/config' && req.method === 'GET') { json(res, 200, { config: store.data.config }); return true; }
      if (url === '/admin/config' && req.method === 'PUT') { json(res, 200, { ok: true, config: store.setConfig(await body(req) || {}) }); return true; }
      if (url === '/admin/stats' && req.method === 'GET') { json(res, 200, { stats: store.publicStats(now()) }); return true; }
      if (url === '/admin/status' && req.method === 'GET') {
        json(res, 200, { ok: true, serverVersion, uptimeSeconds: Math.floor((now() - startedAt) / 1000), rooms: getRooms(), feedback: store.data.items.length, feedbackNew: store.data.items.filter((i) => (i.status || 'new') === 'new').length, now: new Date(now()).toISOString() });
        return true;
      }
      if (url === '/admin/export' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store', 'content-disposition': 'attachment; filename="political-kombat-backup.json"' });
        res.end(JSON.stringify({ exportedAt: new Date(now()).toISOString(), items: store.data.items, config: store.data.config, stats: store.publicStats(now()) }, null, 2));
        return true;
      }
    }
    json(res, 404, { ok: false }); return true;
  };
}
