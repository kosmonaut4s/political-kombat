// The book of the credits. Every movement goes from one account to another and is written down for ever, in the same transaction that changes the
// accounts: `p:<profile>` a player, `m:<mission>` what is laid aside for a mission, `fees` what the market takes, `bank` where credits come from and go to.
// The bank alone may be below zero, so that all accounts together are always zero.
import { createHash } from 'node:crypto';
import { START, TAKE_OVER } from './catalog.js';

export const BANK = 'bank', FEES = 'fees';
export const purse = (profile) => `p:${profile}`, aside = (mission) => `m:${mission}`;
const PAGE = 50, KEPT_REQUESTS = 7 * 86_400_000;

/** What the player gets to hear, with the code of HTTP. Everything done so far in the transaction is taken back. */
export class Refused extends Error { constructor(code, error, more) { super(error); Object.assign(this, { code, error, more }); } }

export class Ledger {
  constructor(profiles) {
    this.db = profiles.db;
    this.db.exec(`CREATE TABLE IF NOT EXISTS account (id TEXT PRIMARY KEY, balance INTEGER NOT NULL DEFAULT 0, gift INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0, CHECK (id = '${BANK}' OR (balance >= 0 AND gift >= 0 AND gift <= balance))) STRICT;
      INSERT OR IGNORE INTO account (id) VALUES ('${BANK}'), ('${FEES}');
      CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, src TEXT NOT NULL, dst TEXT NOT NULL, amount INTEGER NOT NULL CHECK (amount > 0), kind TEXT NOT NULL, ref TEXT NOT NULL, xp INTEGER NOT NULL DEFAULT 0, CHECK (src <> dst)) STRICT;
      CREATE INDEX IF NOT EXISTS ledger_src ON ledger(src); CREATE INDEX IF NOT EXISTS ledger_dst ON ledger(dst); CREATE INDEX IF NOT EXISTS ledger_got ON ledger(dst, at); CREATE INDEX IF NOT EXISTS ledger_kind ON ledger(kind, at);
      CREATE TRIGGER IF NOT EXISTS ledger_stays BEFORE UPDATE ON ledger BEGIN SELECT raise(ABORT, 'the ledger is only added to'); END;
      CREATE TRIGGER IF NOT EXISTS ledger_kept BEFORE DELETE ON ledger BEGIN SELECT raise(ABORT, 'the ledger is only added to'); END;
      CREATE TABLE IF NOT EXISTS request (profile TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, key TEXT NOT NULL, hash TEXT NOT NULL, answer TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (profile, key));
      CREATE INDEX IF NOT EXISTS request_at ON request(at);
      CREATE TABLE IF NOT EXISTS once (profile TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, what TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (profile, what));
      CREATE TABLE IF NOT EXISTS deal (a TEXT NOT NULL, b TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS deal_pair ON deal(a, b, at); CREATE INDEX IF NOT EXISTS deal_at ON deal(at);`);
  }

  /** All or nothing. `fn` must not wait for anything: nobody else gets a turn between looking and writing. */
  tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try { const out = fn(); this.db.exec('COMMIT'); return out; } catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* SQLite has already done it */ } throw e; }
  }
  /** The same request twice (`key`) is done once and answered the same way. What was refused has changed nothing and can be sent again. */
  request(profile, key, what, now, fn) {
    if (typeof key !== 'string' || !/^[\w-]{8,64}$/.test(key)) throw new Refused(400, 'key');
    const hash = createHash('sha256').update(what).digest('hex');
    return this.tx(() => {
      const old = this.db.prepare('SELECT hash, answer FROM request WHERE profile = ? AND key = ?').get(profile, key);
      if (old) { if (old.hash !== hash) throw new Refused(409, 'key'); return { ...JSON.parse(old.answer), again: true }; }
      const out = fn() ?? {};
      this.db.prepare('INSERT INTO request (profile, key, hash, answer, at) VALUES (?, ?, ?, ?, ?)').run(profile, key, hash, JSON.stringify(out), now);
      return out;
    });
  }

  account(id) { return this.db.prepare('SELECT * FROM account WHERE id = ?').get(id); }
  balance(id) { return this.account(id)?.balance ?? 0; }
  /**
   * Only inside of a transaction. `others`: it goes to another player, and what somebody was given at the start does not count for that, or a
   * new profile would be worth credits to somebody else. Gives back how much of the gift was used.
   */
  move(src, dst, amount, kind, now, { ref = '', xp = 0, others = false, gift = 0 } = {}) {
    if (!Number.isSafeInteger(amount) || amount <= 0) throw new Error(`no amount: ${amount}`);
    const from = this.account(src);
    if (src !== BANK) {
      if (!from || from.balance < amount) throw new Refused(402, 'poor');
      if (others && from.balance - from.gift < amount) throw new Refused(402, 'gift');
    }
    const used = src === BANK || others ? 0 : Math.min(from.gift, amount);
    this.db.prepare('UPDATE account SET balance = balance - ?, gift = gift - ? WHERE id = ?').run(amount, used, src);
    this.db.prepare('INSERT INTO account (id, balance, gift, xp) VALUES (?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET balance = balance + excluded.balance, gift = gift + excluded.gift, xp = xp + excluded.xp').run(dst, amount, gift, xp);
    this.db.prepare('INSERT INTO ledger (at, src, dst, amount, kind, ref, xp) VALUES (?, ?, ?, ?, ?, ?, ?)').run(now, src, dst, amount, kind, ref, xp);
    return used;
  }
  /** The first time: what lay in the browser when the game last saved, once. `p`: the row of the profile. */
  open(p, now) {
    if (this.account(purse(p.id))) return;
    const old = JSON.parse(p.save)?.wallet?.credits, known = typeof old === 'number' && Number.isFinite(old), n = known ? Math.floor(Math.min(TAKE_OVER, Math.max(0, old))) : START;
    this.db.prepare('INSERT INTO account (id) VALUES (?)').run(purse(p.id));
    if (n) this.move(BANK, purse(p.id), n, known ? 'takeover' : 'start', now, { gift: n });
  }
  /** False when it was there already. */
  once(profile, what, now) { return Number(this.db.prepare('INSERT OR IGNORE INTO once (profile, what, at) VALUES (?, ?, ?)').run(profile, what, now).changes) > 0; }
  /** How many movements of a kind somebody got since then, and how much. */
  got(profile, kind, since) { return this.db.prepare('SELECT count(*) AS n, coalesce(sum(amount), 0) AS sum, max(at) AS last FROM ledger WHERE dst = ? AND at >= ? AND kind GLOB ?').get(purse(profile), since, kind); }
  deal(a, b, now) { this.db.prepare('INSERT INTO deal (a, b, at) VALUES (?, ?, ?)').run(...[a, b].sort(), now); }
  deals(a, b, since) { return this.db.prepare('SELECT count(*) AS n FROM deal WHERE a = ? AND b = ? AND at >= ?').get(...[a, b].sort(), since).n; }
  history(profile, before = Number.MAX_SAFE_INTEGER) {
    // both halves are cut on their own, so that a long life does not make a long search
    const id = purse(profile), half = (side) => `SELECT * FROM (SELECT * FROM ledger WHERE ${side} = ?1 AND id < ?2 ORDER BY id DESC LIMIT ?3)`;
    const rows = this.db.prepare(`SELECT id, at, amount, kind, ref, xp, src FROM (${half('src')} UNION ALL ${half('dst')}) ORDER BY id DESC LIMIT ?3`).all(id, before, PAGE + 1), more = rows.length > PAGE;
    const list = rows.slice(0, PAGE).map(({ src, amount, xp, ...r }) => ({ ...r, amount: src === id ? -amount : amount, xp: src === id ? 0 : xp }));
    return { list, next: more ? list.at(-1).id : null };
  }
  /** Before a profile goes: its credits go back to the bank. Its number stays in the ledger and leads to nobody any more. */
  close(profile, now) {
    const id = purse(profile), n = this.balance(id);
    if (n) this.move(id, BANK, n, 'closed', now);
    this.db.prepare('DELETE FROM account WHERE id = ?').run(id);
  }
  /** Accounts that are not what the ledger says. Empty when everything is right. shortcut: reads the whole ledger, sum up old years once it has millions of lines. */
  audit() {
    const sums = new Map();
    for (const { id, n, xp } of this.db.prepare('SELECT id, sum(n) AS n, sum(xp) AS xp FROM (SELECT src AS id, -amount AS n, 0 AS xp FROM ledger UNION ALL SELECT dst, amount, xp FROM ledger) GROUP BY id').all()) sums.set(id, { n, xp });
    const wrong = [];
    let all = 0;
    for (const a of this.db.prepare('SELECT * FROM account').all()) { const s = sums.get(a.id) ?? { n: 0, xp: 0 }; all += a.balance; if (s.n !== a.balance || (a.id !== BANK && s.xp !== a.xp)) wrong.push({ id: a.id, balance: a.balance, ledger: s.n }); sums.delete(a.id); }
    for (const [id, { n }] of sums) if (n) wrong.push({ id, balance: null, ledger: n });
    if (all) wrong.push({ id: 'all', balance: all, ledger: 0 });
    return wrong;
  }
  sweep(now) {
    this.db.prepare('DELETE FROM request WHERE at < ?').run(now - KEPT_REQUESTS);
    this.db.prepare('DELETE FROM deal WHERE at < ?').run(now - 2 * 86_400_000);
  }
}
