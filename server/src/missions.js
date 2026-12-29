// Missions that players make for each other, from fixed parts only: a kind, places in Berlin, numbers and a text. The reward is laid aside when a mission
// is published. The server follows where whoever does it is, from the line to the city, and pays by itself; only for a won fight the two sides decide.
import { randomUUID } from 'node:crypto';
import { BANK, Refused, aside, purse } from './ledger.js';
import { PAIR_DAY, TRADE_LEVEL, calm as calmPlaces, dayStart, levelOf } from './catalog.js';
import { publicText } from './validate.js';

const DAY = 86_400_000, MINUTE = 60_000;
/** Which step may follow which: the first five are of the mission, the others of everybody who does it. */
export const NEXT = {
  DRAFT: ['PUBLISHED', 'CANCELLED'], PUBLISHED: ['COMPLETED', 'CANCELLED', 'EXPIRED'],
  ACCEPTED: ['IN_PROGRESS', 'CANCELLED', 'EXPIRED'], IN_PROGRESS: ['COMPLETED', 'CANCELLED', 'EXPIRED'], COMPLETED: ['REWARDED', 'CANCELLED'], REWARDED: [], CANCELLED: [], EXPIRED: [],
};
/** `points`: how many places; `near`: metres; `stay`: seconds without going away; `inOrder`: one after the other; `limit`: seconds from the first place to the last. */
export const TYPES = {
  fight: { points: [1, 1], near: 25, stay: 20 }, search: { points: [1, 1], near: 8 }, collect: { points: [2, 10], near: 10 }, transport: { points: [2, 2], near: 15, inOrder: true },
  explore: { points: [1, 5], near: 15 }, timed: { points: [2, 10], near: 15, inOrder: true, limit: true }, talk: { points: [1, 1], near: 8, stay: 10 }, contest: { points: [2, 10], near: 15, inOrder: true },
};
export const LIMITS = { slots: [1, 20], reward: [5, 200], fightReward: 50, fightSlots: 5, minutes: [2, 60], days: [1, 7], seconds: [20, 900], wins: [1, 5], winners: [1, 3], drafts: 10, open: 5, running: 3, paidDay: 20, all: 5000, page: 20 };
/** Metres a second nobody is faster than, and what a time limit has to leave room for. */
const FASTEST = 50, FAIR = 20;
const APART = 30, ANSWER = DAY, KEPT = 30 * DAY, XP = 40, AREA = 150, GAP = 2000;

const int = (v, [least, most]) => (Number.isInteger(v) && v >= least && v <= most ? v : null);
const way = (points) => points.reduce((n, p, i) => (i ? n + Math.hypot(p.x - points[i - 1].x, p.z - points[i - 1].z) : 0), 0);
const LIVE = "('ACCEPTED', 'IN_PROGRESS')";

export class Missions {
  /** `calm(x, z)`: a memorial, where no mission may lead. */
  constructor(ledger, { calm = calmPlaces, random = Math.random } = {}) {
    Object.assign(this, { ledger, db: ledger.db, calm, random });
    /** who stays at a place, and since when; whoever loses the line begins again */
    this.stays = new Map();
    this.db.exec(`CREATE TABLE IF NOT EXISTS mission (id TEXT PRIMARY KEY, creator TEXT REFERENCES profile(id) ON DELETE SET NULL, type TEXT NOT NULL, title TEXT NOT NULL, text TEXT NOT NULL, goal TEXT NOT NULL, slots INTEGER NOT NULL, reward INTEGER NOT NULL, winners INTEGER NOT NULL, minutes INTEGER NOT NULL, days INTEGER NOT NULL,
        state TEXT NOT NULL DEFAULT 'DRAFT', paid INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, until INTEGER NOT NULL, note TEXT NOT NULL DEFAULT '');
      CREATE INDEX IF NOT EXISTS mission_state ON mission(state, until); CREATE INDEX IF NOT EXISTS mission_creator ON mission(creator);
      CREATE TABLE IF NOT EXISTS part (mission TEXT NOT NULL REFERENCES mission(id) ON DELETE CASCADE, profile TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, state TEXT NOT NULL DEFAULT 'ACCEPTED', at INTEGER NOT NULL, until INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0, began INTEGER, time INTEGER, lx REAL NOT NULL, lz REAL NOT NULL, lt INTEGER NOT NULL, denied INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (mission, profile));
      CREATE INDEX IF NOT EXISTS part_profile ON part(profile, state); CREATE INDEX IF NOT EXISTS part_until ON part(state, until);
      CREATE TABLE IF NOT EXISTS rating (mission TEXT NOT NULL, rater TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, about TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, stars INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (mission, rater));
      CREATE INDEX IF NOT EXISTS rating_about ON rating(about);`);
    this.running = this.db.prepare(`SELECT p.*, m.type, m.goal FROM part p JOIN mission m ON m.id = p.mission WHERE p.profile = ? AND p.state IN ${LIVE} AND p.until > ?`);
  }

  get(id) { return (typeof id === 'string' && this.db.prepare('SELECT * FROM mission WHERE id = ?').get(id)) || null; }
  part(mission, profile) { return this.db.prepare('SELECT * FROM part WHERE mission = ? AND profile = ?').get(mission, profile); }
  #own(id, profile) { const m = this.get(id); if (!m || m.creator !== profile) throw new Refused(404, 'mission'); return m; }
  #turn(m, to) {
    if (!NEXT[m.state]?.includes(to) || !Number(this.db.prepare('UPDATE mission SET state = ? WHERE id = ? AND state = ?').run(to, m.id, m.state).changes)) throw new Refused(409, 'state', { state: m.state });
    m.state = to;
  }
  #step(p, to) {
    if (!NEXT[p.state]?.includes(to) || !Number(this.db.prepare('UPDATE part SET state = ? WHERE mission = ? AND profile = ? AND state = ?').run(to, p.mission, p.profile, p.state).changes)) throw new Refused(409, 'state', { state: p.state });
    p.state = to;
  }
  #count(id, states) { return this.db.prepare(`SELECT count(*) AS n FROM part WHERE mission = ? AND state IN ${states}`).get(id).n; }
  taken(m) { return m.paid + this.#count(m.id, "('ACCEPTED', 'IN_PROGRESS', 'COMPLETED')"); }

  /** What somebody has put together, checked piece by piece. */
  #read(b) {
    const no = (field) => { throw new Refused(400, field); }, type = typeof b.type === 'string' && Object.hasOwn(TYPES, b.type) ? b.type : no('type'), T = TYPES[type], fight = type === 'fight', contest = type === 'contest';
    const title = publicText(b.title, 60), text = publicText(b.text ?? '', 400);
    if (!title || title.length < 3) no('title');
    if (text === null) no('text');
    if (!Array.isArray(b.points) || b.points.length < T.points[0] || b.points.length > T.points[1]) no('points');
    const points = b.points.map((p) => (p && [p.x, p.z].every((v) => typeof v === 'number' && Math.abs(v) <= 5000) ? { x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 } : no('points')));
    if (points.some((p, i) => points.some((q, k) => k < i && Math.hypot(p.x - q.x, p.z - q.z) < APART))) no('apart');
    if (points.some((p) => this.calm(p.x, p.z))) no('calm');
    const slots = int(b.slots, contest ? [2, LIMITS.slots[1]] : fight ? [1, LIMITS.fightSlots] : LIMITS.slots) ?? no('slots');
    const reward = int(b.reward, fight ? [LIMITS.reward[0], LIMITS.fightReward] : LIMITS.reward) ?? no('reward');
    const minutes = int(b.minutes, LIMITS.minutes) ?? no('minutes'), days = int(b.days, LIMITS.days) ?? no('days');
    const winners = contest ? int(b.winners, LIMITS.winners) ?? no('winners') : 0;
    if (winners >= slots) no('winners');
    const goal = { points };
    if (T.limit) goal.seconds = int(b.seconds, LIMITS.seconds) ?? no('seconds');
    if (fight) goal.wins = int(b.wins, LIMITS.wins) ?? no('wins');
    if (way(points) / FAIR > Math.min(goal.seconds ?? Infinity, minutes * 60)) no('too-fast');
    // whoever searches is told only roughly where
    if (type === 'search') { const turn = this.random() * 2 * Math.PI, far = this.random() * (AREA - 30); goal.area = { x: Math.round(points[0].x + Math.sin(turn) * far), z: Math.round(points[0].z + Math.cos(turn) * far), r: AREA }; }
    return { type, title, text, goal: JSON.stringify(goal), slots, reward, winners, minutes, days };
  }

  /** A new draft, or with `id` another version of one's own. */
  draft(profile, b, now) {
    const d = this.#read(b);
    if (b.id !== undefined) {
      const m = this.#own(b.id, profile);
      if (m.state !== 'DRAFT') throw new Refused(409, 'state', { state: m.state });
      this.db.prepare('UPDATE mission SET type = ?, title = ?, text = ?, goal = ?, slots = ?, reward = ?, winners = ?, minutes = ?, days = ?, until = ? WHERE id = ?').run(d.type, d.title, d.text, d.goal, d.slots, d.reward, d.winners, d.minutes, d.days, now + KEPT, m.id);
      return this.view(this.get(m.id), profile);
    }
    if (this.db.prepare("SELECT count(*) AS n FROM mission WHERE creator = ? AND state = 'DRAFT'").get(profile).n >= LIMITS.drafts) throw new Refused(409, 'many');
    const id = randomUUID();
    this.db.prepare('INSERT INTO mission (id, creator, type, title, text, goal, slots, reward, winners, minutes, days, at, until) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(id, profile, d.type, d.title, d.text, d.goal, d.slots, d.reward, d.winners, d.minutes, d.days, now, now + KEPT);
    return this.view(this.get(id), profile);
  }
  publish(profile, id, now) {
    const m = this.#own(id, profile);
    if (levelOf(this.ledger.account(purse(profile)).xp) < TRADE_LEVEL) throw new Refused(403, 'level', { level: TRADE_LEVEL });
    if (this.db.prepare("SELECT count(*) AS n FROM mission WHERE creator = ? AND state = 'PUBLISHED'").get(profile).n >= LIMITS.open) throw new Refused(409, 'many');
    if (this.db.prepare("SELECT count(*) AS n FROM mission WHERE state = 'PUBLISHED'").get().n >= LIMITS.all) throw new Refused(503, 'full');
    this.#turn(m, 'PUBLISHED');
    this.db.prepare('UPDATE mission SET at = ?, until = ? WHERE id = ?').run(now, now + m.days * DAY, id);
    this.ledger.move(purse(profile), aside(id), m.reward * (m.winners || m.slots), 'escrow', now, { ref: id, others: true });
    return this.view(this.get(id), profile);
  }
  /** Nobody new can begin. Whoever is on the way may finish and is paid; the rest comes back at once. */
  cancel(profile, id, now) { const m = this.#own(id, profile); this.#turn(m, 'CANCELLED'); this.settle(id, now); return this.view(this.get(id), profile); }

  /** `at`: where the city says somebody is. */
  accept(profile, id, at, now) {
    const m = this.get(id);
    if (!m || m.state !== 'PUBLISHED' || m.until <= now || !m.creator || this.db.prepare('SELECT 1 FROM hidden WHERE (profile = ?1 AND other = ?2) OR (profile = ?2 AND other = ?1)').get(profile, m.creator)) throw new Refused(404, 'mission');
    if (m.creator === profile) throw new Refused(403, 'own');
    if (!at) throw new Refused(409, 'not-in-city');
    const old = this.part(id, profile);
    if (old && (old.denied || !['EXPIRED', 'CANCELLED'].includes(old.state))) throw new Refused(409, 'again');
    if (this.taken(m) >= m.slots) throw new Refused(409, 'full');
    if (this.db.prepare(`SELECT count(*) AS n FROM part WHERE profile = ? AND state IN ${LIVE}`).get(profile).n >= LIMITS.running) throw new Refused(409, 'many');
    // what is still open between the two counts as if it was paid
    const open = this.db.prepare("SELECT count(*) AS n FROM part p JOIN mission m ON m.id = p.mission WHERE p.state IN ('ACCEPTED', 'IN_PROGRESS', 'COMPLETED') AND ((p.profile = ?1 AND m.creator = ?2) OR (p.profile = ?2 AND m.creator = ?1))").get(profile, m.creator).n;
    if (open + this.ledger.deals(profile, m.creator, dayStart(now)) >= PAIR_DAY) throw new Refused(429, 'pair');
    const due = this.db.prepare("SELECT count(*) AS n FROM part WHERE profile = ? AND state IN ('ACCEPTED', 'IN_PROGRESS', 'COMPLETED')").get(profile).n;
    if (due + this.ledger.got(profile, 'mission', dayStart(now)).n >= LIMITS.paidDay) throw new Refused(429, 'day');
    this.db.prepare('INSERT OR REPLACE INTO part (mission, profile, at, until, lx, lz, lt) VALUES (?, ?, ?, ?, ?, ?, ?)').run(id, profile, now, now + m.minutes * MINUTE, at[0], at[1], now);
    return this.view(this.get(id), profile);
  }
  leave(profile, id, now) {
    const p = this.part(String(id), profile);
    if (!p) throw new Refused(404, 'mission');
    if (p.state === 'COMPLETED') throw new Refused(409, 'state', { state: p.state });
    this.#step(p, 'CANCELLED'); this.settle(p.mission, now);
    return { state: p.state };
  }

  /** Where everybody is who has a line: [profile, x, z]. Gives back what somebody has to hear: [profile, message]. */
  tick(where, now) {
    const out = [];
    for (const [profile, x, z] of where) for (const p of this.running.all(profile, now)) if (this.#at(p, x, z, now)) out.push([profile, this.progress(p.mission, profile)]);
    for (const [key, s] of this.stays) if (now - s.last > GAP) this.stays.delete(key);
    return out;
  }
  progress(id, profile) { const m = this.get(id), p = this.part(id, profile); return { t: 'mission', id, state: p.state, seen: this.#marks(m, p), ...(p.began !== null && { began: p.began }), ...(p.time !== null && { time: p.time }) }; }
  #marks(m, p) { return JSON.parse(m.goal).points.map((_, i) => (p.seen >> i) & 1); }
  /** True when something has changed. A place only counts when there was time enough to get there from the last one that counted. */
  #at(p, x, z, now) {
    const T = TYPES[p.type], { points, seconds } = JSON.parse(p.goal), key = `${p.mission} ${p.profile}`;
    let changed = false;
    if (seconds && p.began !== null && now - p.began > seconds * 1000) {
      // too slow: once more from the first place
      this.db.prepare('UPDATE part SET seen = 0, began = NULL WHERE mission = ? AND profile = ?').run(p.mission, p.profile); p.seen = 0; p.began = null; changed = true;
    }
    const open = points.map((_, i) => i).filter((i) => !((p.seen >> i) & 1)), i = (T.inOrder ? open.slice(0, 1) : open).find((k) => Math.hypot(points[k].x - x, points[k].z - z) <= T.near);
    if (i === undefined || now - p.lt < (Math.hypot(p.lx - x, p.lz - z) / FASTEST) * 1000) { this.stays.delete(key); return changed; }
    if (T.stay) {
      const s = this.stays.get(key), since = s && now - s.last <= GAP ? s.since : now;
      this.stays.set(key, { since, last: now });
      if (now - since < T.stay * 1000) { if (p.state !== 'ACCEPTED') return changed; this.#step(p, 'IN_PROGRESS'); return true; }
      this.stays.delete(key);
    }
    this.ledger.tx(() => {
      if (p.state === 'ACCEPTED') this.#step(p, 'IN_PROGRESS');
      p.seen |= 1 << i; p.began ??= now;
      this.db.prepare('UPDATE part SET seen = ?, began = ?, lx = ?, lz = ?, lt = ? WHERE mission = ? AND profile = ?').run(p.seen, p.began, x, z, now, p.mission, p.profile);
      // that somebody was where the fight is does not say who has won it
      if (p.seen !== (1 << points.length) - 1 || p.type === 'fight') return;
      this.#step(p, 'COMPLETED');
      this.db.prepare('UPDATE part SET time = ? WHERE mission = ? AND profile = ?').run(now - p.began, p.mission, p.profile);
      if (p.type !== 'contest') this.#pay(p, now);
      this.settle(p.mission, now);
    });
    return true;
  }

  /** Whoever says they have won the fights; the server only knows that they were there. */
  claim(profile, id, now) {
    const m = this.get(id), p = m && this.part(id, profile);
    if (!p) throw new Refused(404, 'mission');
    if (m.type !== 'fight' || !p.seen) throw new Refused(409, 'goal');
    if (p.until <= now) throw new Refused(410, 'late');
    this.#step(p, 'COMPLETED');
    this.db.prepare('UPDATE part SET until = ? WHERE mission = ? AND profile = ?').run(now + ANSWER, id, profile);
    return { state: p.state, until: now + ANSWER };
  }
  /** The other side says whether it is true. Without an answer it counts as true. */
  decide(profile, id, nick, yes, now) {
    const m = this.#own(id, profile), p = typeof nick === 'string' && this.db.prepare("SELECT p.* FROM part p JOIN profile f ON f.id = p.profile WHERE p.mission = ? AND f.nick = ? AND p.state = 'COMPLETED'").get(id, nick);
    if (typeof yes !== 'boolean') throw new Refused(400, 'ok');
    if (m.type !== 'fight' || !p) throw new Refused(404, 'part');
    if (yes) this.#pay(p, now);
    else { this.#step(p, 'CANCELLED'); this.db.prepare('UPDATE part SET denied = 1 WHERE mission = ? AND profile = ?').run(id, p.profile); }
    this.settle(id, now);
    return this.view(this.get(id), profile);
  }

  #pay(p, now) {
    const m = this.get(p.mission);
    this.#step(p, 'REWARDED');
    this.db.prepare('UPDATE mission SET paid = paid + 1 WHERE id = ?').run(m.id);
    this.ledger.move(aside(m.id), purse(p.profile), m.reward, 'mission', now, { ref: m.id, xp: XP });
    if (m.creator) this.ledger.deal(p.profile, m.creator, now);
  }
  /** After every change: closes what is full, pays a contest that is over, and gives back what nobody can earn any more. */
  settle(id, now) {
    const m = this.get(id), contest = m.type === 'contest', running = this.#count(id, LIVE), waiting = this.#count(id, "('COMPLETED')");
    if (m.state === 'PUBLISHED' && (contest ? !running && waiting >= m.slots : m.paid >= m.slots)) this.#turn(m, 'COMPLETED');
    if (m.state === 'PUBLISHED' || m.state === 'DRAFT' || (contest && running)) return;
    if (contest) for (const p of this.db.prepare("SELECT * FROM part WHERE mission = ? AND state = 'COMPLETED' ORDER BY time, at, profile LIMIT ?").all(id, Math.max(0, m.winners - m.paid))) if (this.ledger.balance(aside(id)) >= m.reward) this.#pay(p, now);
    const rest = this.ledger.balance(aside(id)) - (contest ? 0 : m.reward * (running + waiting));
    if (rest > 0) this.ledger.move(aside(id), m.creator ? purse(m.creator) : BANK, rest, m.note ? 'takedown' : 'refund', now, { ref: id });
  }

  rate(profile, id, stars, now) {
    const m = this.get(id), p = m && this.part(id, profile);
    if (int(stars, [1, 5]) === null) throw new Refused(400, 'stars');
    // also somebody whose fight was not believed, or whoever never pays would have the best name
    if (!p || !m.creator || !(p.state === 'REWARDED' || p.denied || (m.type === 'contest' && p.state === 'COMPLETED' && m.state !== 'PUBLISHED'))) throw new Refused(403, 'part');
    if (!Number(this.db.prepare('INSERT OR IGNORE INTO rating (mission, rater, about, stars, at) VALUES (?, ?, ?, ?, ?)').run(id, profile, m.creator, stars, now).changes)) throw new Refused(409, 'again');
    return { reputation: this.reputation(m.creator) };
  }
  /** Everybody counts once, however often they have rated. */
  reputation(profile) { const { n, stars } = this.db.prepare('SELECT count(*) AS n, avg(s) AS stars FROM (SELECT avg(stars) AS s FROM rating WHERE about = ? GROUP BY rater)').get(profile); return { n, stars: n ? Math.round(stars * 10) / 10 : null }; }

  /** What `profile` may know of a mission. Where the thing to search is only its maker knows. */
  view(m, profile) {
    const { points, area, ...goal } = JSON.parse(m.goal), mine = m.creator === profile, p = this.part(m.id, profile), by = m.creator && this.db.prepare('SELECT nick FROM profile WHERE id = ?').get(m.creator)?.nick;
    return {
      id: m.id, type: m.type, title: m.title, text: m.text, by: by || null, reputation: m.creator ? this.reputation(m.creator) : null, state: m.state, slots: m.slots, left: Math.max(0, m.slots - this.taken(m)), reward: m.reward, minutes: m.minutes, days: m.days, until: m.until, ...goal,
      ...(m.winners && { winners: m.winners }), ...(area && { area }), ...((mine || !area) && { points }), ...(m.note && { note: m.note }), mine,
      ...(p && { part: { state: p.state, until: p.until, seen: this.#marks(m, p), began: p.began, time: p.time, denied: !!p.denied } }),
      ...(mine && { people: this.db.prepare('SELECT f.nick, p.state, p.until, p.time FROM part p JOIN profile f ON f.id = p.profile WHERE p.mission = ? ORDER BY p.at LIMIT 50').all(m.id) }),
    };
  }
  list(profile, { type, page }, now) {
    const rows = this.db.prepare(`SELECT m.* FROM mission m WHERE m.state = 'PUBLISHED' AND m.until > ?1 AND m.creator IS NOT NULL AND m.creator <> ?2 AND (?3 IS NULL OR m.type = ?3) AND m.creator NOT IN (SELECT other FROM hidden WHERE profile = ?2) AND ?2 NOT IN (SELECT other FROM hidden WHERE profile = m.creator)
      AND m.slots > m.paid + (SELECT count(*) FROM part p WHERE p.mission = m.id AND p.state IN ('ACCEPTED', 'IN_PROGRESS', 'COMPLETED')) ORDER BY m.at DESC, m.id LIMIT ?4 OFFSET ?5`).all(now, profile, type, LIMITS.page + 1, page * LIMITS.page);
    return { missions: rows.slice(0, LIMITS.page).map((m) => this.view(m, profile)), next: rows.length > LIMITS.page ? page + 1 : null };
  }
  mine(profile) {
    const all = (sql) => this.db.prepare(sql).all(profile).map((m) => this.view(m, profile));
    return { made: all('SELECT * FROM mission WHERE creator = ? ORDER BY at DESC LIMIT 50'), doing: all('SELECT m.* FROM mission m JOIN part p ON p.mission = m.id WHERE p.profile = ? ORDER BY p.at DESC LIMIT 50') };
  }

  /** The admin: nobody is paid any more, everything goes back. */
  takeDown(id, now) {
    const m = this.get(id);
    if (!m || m.note) throw new Refused(404, 'mission');
    this.db.prepare("UPDATE mission SET note = 'moderation' WHERE id = ?").run(id);
    if (NEXT[m.state].includes('CANCELLED')) this.#turn(m, 'CANCELLED');
    for (const p of this.db.prepare("SELECT * FROM part WHERE mission = ? AND state IN ('ACCEPTED', 'IN_PROGRESS', 'COMPLETED')").all(id)) this.#step(p, 'CANCELLED');
    this.settle(id, now);
  }
  /** Before a profile goes. Whoever is on the way for it is still paid from what was laid aside. */
  farewell(profile, now) {
    for (const p of this.db.prepare("SELECT * FROM part WHERE profile = ? AND state IN ('ACCEPTED', 'IN_PROGRESS', 'COMPLETED')").all(profile)) { this.#step(p, 'CANCELLED'); this.settle(p.mission, now); }
    for (const m of this.db.prepare("SELECT * FROM mission WHERE creator = ? AND state = 'PUBLISHED'").all(profile)) { this.#turn(m, 'CANCELLED'); this.settle(m.id, now); }
    this.db.prepare("DELETE FROM mission WHERE creator = ? AND state = 'DRAFT'").run(profile);
  }
  due(now) { return !!this.db.prepare("SELECT 1 FROM mission WHERE state = 'PUBLISHED' AND until <= ?1 UNION ALL SELECT 1 FROM part WHERE state IN ('ACCEPTED', 'IN_PROGRESS') AND until <= ?1 UNION ALL SELECT 1 FROM part p JOIN mission m ON m.id = p.mission WHERE p.state = 'COMPLETED' AND m.type = 'fight' AND p.until <= ?1 LIMIT 1").get(now); }
  sweep(now) {
    for (const p of this.db.prepare(`SELECT * FROM part WHERE state IN ${LIVE} AND until <= ? LIMIT 200`).all(now)) { this.#step(p, 'EXPIRED'); this.settle(p.mission, now); }
    for (const p of this.db.prepare("SELECT p.* FROM part p JOIN mission m ON m.id = p.mission WHERE p.state = 'COMPLETED' AND m.type = 'fight' AND p.until <= ? LIMIT 200").all(now)) { this.#pay(p, now); this.settle(p.mission, now); }
    for (const m of this.db.prepare("SELECT * FROM mission WHERE state = 'PUBLISHED' AND until <= ? LIMIT 200").all(now)) { this.#turn(m, 'EXPIRED'); this.settle(m.id, now); }
    // what is over and paid is forgotten after a while; the ledger keeps what was moved
    for (const { id } of this.db.prepare("SELECT id FROM mission WHERE state <> 'PUBLISHED' AND until <= ? LIMIT 200").all(now - KEPT)) if (!this.ledger.balance(aside(id))) { this.db.prepare('DELETE FROM mission WHERE id = ?').run(id); this.db.prepare('DELETE FROM account WHERE id = ?').run(aside(id)); }
  }
}
