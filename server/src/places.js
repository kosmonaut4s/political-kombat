// What players think of the places in Berlin: one reaction for each place, and up to five ideas of what could be built there.
// Everybody sees how many reactions there are. An idea is only for its author and the admin.
import { randomUUID } from 'node:crypto';
import { TooLong, caller, cors, createLimiter, json, readBody } from './feedback.js';

export const MOODS = ['like', 'dislike', 'love', 'laugh', 'fire', 'wow'];
/** Ideas of one player that are not done yet, and those that are done and still kept for them. */
export const MAX_IDEAS = 5, KEPT_DONE = 10;
const MAX_VOTES_EACH = 2000, MAX_IDEAS_ALL = 20_000, SHOWN_PLACES = 100, FLOATING = 1000, FRESH_MS = 3000;
const STATUSES = ['new', 'doing', 'done'];
/** A famous place, a building by its middle, or a square of the city by its number. */
const KEY_RE = /^(?:[a-z]{3,20}|[bp]:-?\d{1,4}:-?\d{1,4})$/;
const cleanKey = (v) => (typeof v === 'string' && KEY_RE.test(v) ? v : null);
const text = (v, most) => (typeof v === 'string' ? v.replace(/\r/g, '').replace(/[^\P{C}\n]/gu, '').replace(/\n{3,}/g, '\n\n').trim().slice(0, most) : '');
const line = (v, most) => text(v, most).replace(/\s+/g, ' ');
const isSpot = (b) => [b.x, b.z].every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 5000);

/** Lives in the file of the profiles, so that whatever somebody has left here goes with their profile. */
export class PlaceStore {
  constructor(profiles) {
    this.db = profiles.db;
    this.db.exec(`CREATE TABLE IF NOT EXISTS vote (place TEXT NOT NULL, profile TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, mood TEXT NOT NULL, name TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (place, profile));
      CREATE INDEX IF NOT EXISTS vote_profile ON vote(profile);
      CREATE TABLE IF NOT EXISTS idea (id TEXT PRIMARY KEY, profile TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, text TEXT NOT NULL, name TEXT NOT NULL, x REAL NOT NULL, z REAL NOT NULL, heading REAL NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'new', reply TEXT NOT NULL DEFAULT '');
      CREATE INDEX IF NOT EXISTS idea_profile ON idea(profile);`);
  }
  votes(place) { return Object.fromEntries(this.db.prepare('SELECT mood, count(*) AS n FROM vote WHERE place = ? GROUP BY mood').all(place).map((r) => [r.mood, r.n])); }
  mine(place, profile) { return this.db.prepare('SELECT mood FROM vote WHERE place = ? AND profile = ?').get(place, profile)?.mood ?? null; }
  /** False when somebody has already said something about too many places. */
  vote(profile, { place, mood, name, x, z }, now) {
    if (!mood) { this.db.prepare('DELETE FROM vote WHERE place = ? AND profile = ?').run(place, profile); return true; }
    if (!this.mine(place, profile) && this.db.prepare('SELECT count(*) AS n FROM vote WHERE profile = ?').get(profile).n >= MAX_VOTES_EACH) return false;
    this.db.prepare('INSERT INTO vote (place, profile, mood, name, x, z, at) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (place, profile) DO UPDATE SET mood = excluded.mood, at = excluded.at').run(place, profile, mood, name, x, z, now);
    return true;
  }
  /** What floats over the city for everybody: the place where somebody was the first to say something, and how often each reaction was given. */
  floating() {
    const votes = new Map(); for (const { place, mood, n } of this.db.prepare('SELECT place, mood, count(*) AS n FROM vote GROUP BY place, mood').all()) votes.set(place, { ...votes.get(place), [mood]: n });
    return this.db.prepare('SELECT place, x, z, min(at) AS first, count(*) AS n FROM vote GROUP BY place ORDER BY n DESC LIMIT ?').all(FLOATING).map(({ place, x, z }) => ({ place, x, z, votes: votes.get(place) }));
  }
  ideas(profile) { return this.db.prepare('SELECT id, text, name, x, z, heading, at, status, reply FROM idea WHERE profile = ? ORDER BY at DESC, rowid DESC').all(profile); }
  /** An error, or null. */
  add(profile, { text, name, x, z, heading }, now, most = MAX_IDEAS) {
    if (this.db.prepare("SELECT count(*) AS n FROM idea WHERE profile = ? AND status <> 'done'").get(profile).n >= most) return 'five';
    if (this.db.prepare('SELECT count(*) AS n FROM idea').get().n >= MAX_IDEAS_ALL) return 'full';
    this.db.prepare('INSERT INTO idea (id, profile, text, name, x, z, heading, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(randomUUID(), profile, text, name, x, z, heading, now);
    this.db.prepare("DELETE FROM idea WHERE profile = ?1 AND status = 'done' AND id NOT IN (SELECT id FROM idea WHERE profile = ?1 AND status = 'done' ORDER BY at DESC LIMIT ?2)").run(profile, KEPT_DONE);
    return null;
  }
  /** `profile` null: the admin, who may take away any. */
  idea(id) { return this.db.prepare('SELECT profile, x, z, status FROM idea WHERE id = ?').get(id); }
  remove(id, profile = null) { return Number(this.db.prepare('DELETE FROM idea WHERE id = ?1 AND (?2 IS NULL OR profile = ?2)').run(id, profile).changes) > 0; }
  answer(id, { status, reply }) { return Number(this.db.prepare('UPDATE idea SET status = coalesce(?, status), reply = coalesce(?, reply) WHERE id = ?').run(status, reply, id).changes) > 0; }
  /** The mailbox of the admin: what is new first, and the places most people have said something about. */
  all() {
    const ideas = this.db.prepare("SELECT i.id, i.text, i.name, i.x, i.z, i.heading, i.at, i.status, i.reply, p.nick FROM idea i JOIN profile p ON p.id = i.profile ORDER BY CASE i.status WHEN 'new' THEN 0 WHEN 'doing' THEN 1 ELSE 2 END, i.at DESC LIMIT 500").all();
    const places = this.db.prepare('SELECT place, min(name) AS name, avg(x) AS x, avg(z) AS z, count(*) AS n FROM vote GROUP BY place ORDER BY n DESC, max(at) DESC LIMIT ?').all(SHOWN_PLACES).map((p) => ({ ...p, votes: this.votes(p.place) }));
    return { ideas, places };
  }
}

/** `authed(req)`: whether the admin asks. `profiles` null: the disk could not be used. `ideas(profile)`: how many open ones somebody may have. `voted` and `built` hear of what counts for a district, see revival.js. */
export function createPlacesHandler({ profiles, authed, env = process.env, now = () => Date.now(), ideas = () => MAX_IDEAS, voted = () => {}, built = () => {} }) {
  let floating = { at: -Infinity, places: [] };
  const { limited } = createLimiter(now), store = profiles && new PlaceStore(profiles);
  return async function handle(req, res, allowedOrigins) {
    const [url, query] = (req.url || '/').split('?');
    if (url !== '/places' && !url.startsWith('/places/') && url !== '/admin/places' && !url.startsWith('/admin/places/')) return false;
    cors(req, res, allowedOrigins);
    try { await answer(req, res, allowedOrigins, url, new URLSearchParams(query)); } catch (e) {
      if (!(e instanceof TooLong)) console.error('places:', e.message);
      if (res.headersSent) res.end(); else { res.setHeader('connection', 'close'); json(res, e instanceof TooLong ? 413 : 500, { ok: false }); }
    }
    return true;
  };

  async function answer(req, res, allowedOrigins, url, query) {
    const no = (code, error) => json(res, code, { ok: false, error }), at = `${req.method} ${url}`;
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
    if (req.headers.origin && allowedOrigins && !allowedOrigins.includes(req.headers.origin)) { no(403, 'origin'); return; }
    if (!store) { no(503, 'storage'); return; }
    if (url.startsWith('/admin/')) {
      if (!authed(req)) { no(401, 'login'); return; }
      const id = url.slice('/admin/places/'.length);
      if (at === 'GET /admin/places') { json(res, 200, { ok: true, ...store.all() }); return; }
      if (id && req.method === 'DELETE') { json(res, store.remove(id) ? 200 : 404, { ok: true }); return; }
      if (id && req.method === 'PUT') {
        const b = await readBody(req), status = STATUSES.includes(b?.status) ? b.status : null, reply = typeof b?.reply === 'string' ? text(b.reply, 500) : null;
        const was = store.idea(id), done = store.answer(id, { status, reply }); if (was && status === 'done' && was.status !== 'done') built(was.profile, id, was.x, was.z); json(res, done ? 200 : 404, { ok: done }); return;
      }
      no(404, 'unknown'); return;
    }
    if (limited(`all:${caller(req, env)}`, 3000)) { no(429, 'rate'); return; }
    // for everybody, also without a profile; it says nothing about who has voted
    if (at === 'GET /places/all') { if (now() - floating.at > FRESH_MS) floating = { at: now(), places: store.floating() }; json(res, 200, { ok: true, places: floating.places }); return; }
    const token = /^Bearer ([\w-]{20,100})$/.exec(req.headers.authorization || '')?.[1], me = token && profiles.byToken(token);
    if (!me) { no(401, 'token'); return; }
    const say = (place) => json(res, 200, { ok: true, ...(place && { votes: store.votes(place), mine: store.mine(place, me.id) }), ideas: store.ideas(me.id) });

    if (at === 'GET /places') { say(cleanKey(query.get('place'))); return; }
    if (at === 'PUT /places/vote') {
      const b = await readBody(req), place = cleanKey(b?.place), mood = b?.mood ?? null;
      if (!place || !isSpot(b) || (mood !== null && !MOODS.includes(mood))) { no(400, 'vote'); return; }
      if (limited(`vote:${me.id}`, 600) || !store.vote(me.id, { place, mood, name: line(b.name, 80), x: b.x, z: b.z }, now())) { no(429, 'rate'); return; }
      if (mood) voted(me.id, place, b.x, b.z);
      say(place); return;
    }
    if (at === 'POST /places/idea') {
      const b = await readBody(req), idea = text(b?.text, 500);
      if (idea.length < 3 || !isSpot(b)) { no(400, 'idea'); return; }
      if (limited(`idea:${me.id}`, 30)) { no(429, 'rate'); return; }
      const wrong = store.add(me.id, { text: idea, name: line(b.name, 80), x: b.x, z: b.z, heading: Number.isFinite(b.heading) ? b.heading % (2 * Math.PI) : 0 }, now(), ideas(me.id));
      if (wrong) { no(wrong === 'five' ? 409 : 503, wrong); return; }
      say(cleanKey(b.place)); return;
    }
    if (url.startsWith('/places/idea/') && req.method === 'DELETE') { store.remove(url.slice('/places/idea/'.length), me.id); say(null); return; }
    no(404, 'unknown');
  }
}
