// Feedback + admin: server-side auth, persistent JSON storage on a Fly volume.
// Secrets come only from env (ADMIN_PASSWORD / ADMIN_PASSWORD_HASH, ADMIN_SECRET).
import { createHmac, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const CATEGORIES = ['add', 'remove', 'bug', 'like'];
const DEFAULT_CONFIG = { announcement: '', feedbackEnabled: true, maintenance: '' };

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
  constructor(dir) {
    this.dir = dir || null;
    this.file = dir ? join(dir, 'feedback.json') : null;
    this.data = { items: [], config: { ...DEFAULT_CONFIG } };
    if (this.file && existsSync(this.file)) {
      try { const d = JSON.parse(readFileSync(this.file, 'utf8')); if (Array.isArray(d.items)) this.data = { items: d.items, config: { ...DEFAULT_CONFIG, ...d.config } }; } catch { /* keep defaults */ }
    }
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
    if (typeof patch.announcement === 'string') c.announcement = patch.announcement.slice(0, 280);
    if (typeof patch.maintenance === 'string') c.maintenance = patch.maintenance.slice(0, 280);
    if (typeof patch.feedbackEnabled === 'boolean') c.feedbackEnabled = patch.feedbackEnabled;
    this.save(); return c;
  }
}

export function createFeedbackHandler({ store, env = process.env, now = () => Date.now() } = {}) {
  const secret = env.ADMIN_SECRET || env.ADMIN_PASSWORD_HASH || env.ADMIN_PASSWORD || '';
  const hits = new Map(); // ip -> timestamps (feedback + login)
  const limited = (ip, max) => {
    const t = now(), list = (hits.get(ip) || []).filter((x) => t - x < 3600_000);
    list.push(t); hits.set(ip, list);
    return list.length > max;
  };
  const sign = (exp) => createHmac('sha256', secret).update(String(exp)).digest('hex');
  const authed = (req) => {
    if (!secret) return false;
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
    req.on('error', () => resolve(null));
  });

  return async function handle(req, res, allowedOrigins) {
    const url = new URL(req.url, 'http://x').pathname;
    if (!['/feedback', '/config', '/admin/login', '/admin/feedback', '/admin/config'].includes(url) && !url.startsWith('/admin/feedback/')) return false;
    cors(req, res, allowedOrigins);
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return true; }
    const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress || '?';
    if (url === '/config' && req.method === 'GET') { json(res, 200, store.data.config); return true; }
    if (url === '/feedback' && req.method === 'POST') {
      if (!store.data.config.feedbackEnabled) { json(res, 403, { ok: false, error: 'disabled' }); return true; }
      if (limited(ip, 10)) { json(res, 429, { ok: false, error: 'rate' }); return true; }
      const b = await body(req);
      if (!b || b.website) { json(res, 200, { ok: true }); return true; } // honeypot: silent drop
      const category = CATEGORIES.includes(b.category) ? b.category : null;
      const text = String(b.text || '').trim().slice(0, 1000);
      if (!category || (category !== 'like' && text.length < 3)) { json(res, 400, { ok: false, error: 'invalid' }); return true; }
      store.add({ id: randomUUID(), category, text, lang: b.lang === 'en' ? 'en' : 'de', version: String(b.version || '').slice(0, 20), at: new Date(now()).toISOString() });
      json(res, 201, { ok: true }); return true;
    }
    if (url === '/admin/login' && req.method === 'POST') {
      if (!secret) { json(res, 503, { ok: false, error: 'not-configured' }); return true; }
      if (limited(`login:${ip}`, 10)) { json(res, 429, { ok: false, error: 'rate' }); return true; }
      const b = await body(req);
      if (!passwordOk(b?.password, env)) { json(res, 401, { ok: false }); return true; }
      const exp = now() + 12 * 3600_000;
      json(res, 200, { ok: true, token: `${exp}.${sign(exp)}` }); return true;
    }
    if (url.startsWith('/admin/')) {
      if (!authed(req)) { json(res, 401, { ok: false }); return true; }
      if (url === '/admin/feedback' && req.method === 'GET') { json(res, 200, { items: store.data.items }); return true; }
      if (url.startsWith('/admin/feedback/') && req.method === 'DELETE') { json(res, 200, { ok: store.remove(decodeURIComponent(url.slice(16))) }); return true; }
      if (url === '/admin/config' && req.method === 'PUT') { json(res, 200, { ok: true, config: store.setConfig(await body(req) || {}) }); return true; }
    }
    json(res, 404, { ok: false }); return true;
  };
}
