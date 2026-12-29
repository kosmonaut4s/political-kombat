// Reporting and hiding. A report is only for the admin; who has hidden whom is known to nobody but themselves.
import { randomUUID } from 'node:crypto';
import { Refused } from './ledger.js';
import { dayStart } from './catalog.js';

export const REASONS = ['insult', 'harassment', 'spam', 'cheating', 'other'], STATUSES = ['new', 'doing', 'done'];
const MAX_HIDDEN = 200, REPORTS_DAY = 10, MAX_REPORTS = 5000;

export class Community {
  constructor(profiles) {
    this.db = profiles.db;
    this.db.exec(`CREATE TABLE IF NOT EXISTS hidden (profile TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, other TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, at INTEGER NOT NULL, PRIMARY KEY (profile, other));
      CREATE INDEX IF NOT EXISTS hidden_other ON hidden(other);
      CREATE TABLE IF NOT EXISTS report (id TEXT PRIMARY KEY, reporter TEXT REFERENCES profile(id) ON DELETE SET NULL, what TEXT NOT NULL, target TEXT NOT NULL, about TEXT NOT NULL, content TEXT NOT NULL, reason TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'new', note TEXT NOT NULL DEFAULT '', UNIQUE (reporter, what, target));`);
  }
  hide(profile, other, now) {
    if (other === profile) throw new Refused(400, 'self');
    if (this.db.prepare('SELECT count(*) AS n FROM hidden WHERE profile = ?').get(profile).n >= MAX_HIDDEN) throw new Refused(409, 'many');
    this.db.prepare('INSERT OR IGNORE INTO hidden (profile, other, at) VALUES (?, ?, ?)').run(profile, other, now);
  }
  unhide(profile, other) { this.db.prepare('DELETE FROM hidden WHERE profile = ? AND other = ?').run(profile, other); }
  hidden(profile) { return this.db.prepare('SELECT p.nick, h.at FROM hidden h JOIN profile p ON p.id = h.other WHERE h.profile = ? ORDER BY h.at DESC').all(profile); }
  hides(profile) { return new Set(this.db.prepare('SELECT other FROM hidden WHERE profile = ?').all(profile).map((h) => h.other)); }

  /** `about`: the nickname it is about, `content`: what it said at that moment, since it may be changed or gone when the admin looks. */
  report(profile, { what, target, about, content, reason, text }, now) {
    if (!REASONS.includes(reason)) throw new Refused(400, 'reason');
    if (this.db.prepare('SELECT 1 FROM report WHERE reporter = ? AND what = ? AND target = ?').get(profile, what, target)) throw new Refused(409, 'again');
    if (this.db.prepare('SELECT count(*) AS n FROM report WHERE reporter = ? AND at >= ?').get(profile, dayStart(now)).n >= REPORTS_DAY) throw new Refused(429, 'day');
    if (this.db.prepare('SELECT count(*) AS n FROM report').get().n >= MAX_REPORTS && !Number(this.db.prepare("DELETE FROM report WHERE id = (SELECT id FROM report WHERE status = 'done' ORDER BY at LIMIT 1)").run().changes)) throw new Refused(503, 'full');
    this.db.prepare('INSERT INTO report (id, reporter, what, target, about, content, reason, text, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)').run(randomUUID(), profile, what, target, about, content, reason, text, now);
  }
  /** The mailbox of the admin; `same`: how many people have reported the same thing. */
  reports() {
    return this.db.prepare(`SELECT r.id, r.what, r.target, r.about, r.content, r.reason, r.text, r.at, r.status, r.note, p.nick AS reporter, (SELECT count(*) FROM report s WHERE s.what = r.what AND s.target = r.target) AS same
      FROM report r LEFT JOIN profile p ON p.id = r.reporter ORDER BY CASE r.status WHEN 'new' THEN 0 WHEN 'doing' THEN 1 ELSE 2 END, r.at DESC LIMIT 500`).all();
  }
  answer(id, { status, note }) { return Number(this.db.prepare('UPDATE report SET status = coalesce(?, status), note = coalesce(?, note) WHERE id = ?').run(status, note, id).changes) > 0; }
}
