// Who owns an arena, what it costs and what it brings. A fight itself runs in the browser: the server only takes the entry, whoever wins.
// All methods that change something are called inside of a transaction, see Ledger.request. What an arena has brought is counted from the ledger.
import { BANK, FEES, Refused, purse } from './ledger.js';
import { ARENA, ARENAS, TRADE_LEVEL, dayStart, levelOf } from './catalog.js';

const DAY = 86_400_000;

export class Arenas {
  constructor(ledger) {
    this.ledger = ledger; this.db = ledger.db;
    // without a line an arena is free; it also becomes free when the profile goes
    this.db.exec('CREATE TABLE IF NOT EXISTS arena (id TEXT PRIMARY KEY, owner TEXT NOT NULL UNIQUE REFERENCES profile(id) ON DELETE CASCADE, since INTEGER NOT NULL, until INTEGER NOT NULL) STRICT');
  }
  #known(id) { if (!ARENAS.some((a) => a.id === id)) throw new Refused(404, 'unknown'); return this.db.prepare('SELECT * FROM arena WHERE id = ?').get(id); }
  #pay(profile, id, price, now) { if (price !== ARENA.price) throw new Refused(409, 'price'); this.ledger.move(purse(profile), BANK, ARENA.price, 'lease', now, { ref: id }); }

  /** `price`: what the buyer has seen. For seven days nobody can take it away, after that it stays with the owner until somebody else pays. */
  buy(profile, id, price, now) {
    const a = this.#known(id), mine = this.db.prepare('SELECT * FROM arena WHERE owner = ?').get(profile);
    if (a?.owner === profile) throw new Refused(403, 'own');
    if (levelOf(this.ledger.account(purse(profile)).xp) < TRADE_LEVEL) throw new Refused(403, 'level', { level: TRADE_LEVEL });
    if (a && a.until > now) throw new Refused(409, 'taken');
    if (mine && mine.until > now) throw new Refused(409, 'one-arena');
    this.#pay(profile, id, price, now);
    // one whose week is over is given up for the new one
    this.db.prepare('DELETE FROM arena WHERE id = ? OR owner = ?').run(id, profile);
    this.db.prepare('INSERT INTO arena (id, owner, since, until) VALUES (?, ?, ?, ?)').run(id, profile, now, now + ARENA.days * DAY);
    return { arena: id, until: now + ARENA.days * DAY };
  }
  extend(profile, id, price, now) {
    const a = this.#known(id);
    if (a?.owner !== profile) throw new Refused(403, 'not-yours');
    if (now < a.until - ARENA.early * DAY) throw new Refused(409, 'early');
    this.#pay(profile, id, price, now);
    const until = Math.max(a.until, now) + ARENA.days * DAY;
    this.db.prepare('UPDATE arena SET until = ? WHERE id = ?').run(until, id);
    return { arena: id, until };
  }
  /** Before a fight. `fee`: what the visitor has seen; nobody pays more than that because somebody has bought the arena a moment ago. */
  enter(profile, id, fee, now) {
    const a = this.#known(id);
    if (!a || a.owner === profile) return { moved: 0 };
    if (fee !== ARENA.fee) throw new Refused(409, 'price');
    const me = purse(profile), { balance, gift } = this.ledger.account(me);
    const today = this.db.prepare("SELECT coalesce(sum(amount), 0) AS sum, coalesce(sum(src = ?), 0) AS visits FROM ledger WHERE kind = 'arena' AND at >= ? AND ref = ?").get(me, dayStart(now), id);
    // a gift of the start is not for other players: whoever has nothing else pays too, but the owner gets nothing of it
    const share = balance - gift >= ARENA.fee && today.visits < ARENA.each && today.sum + ARENA.share <= ARENA.cap ? ARENA.share : 0;
    if (share) this.ledger.move(me, purse(a.owner), share, 'arena', now, { ref: id, others: true });
    this.ledger.move(me, FEES, ARENA.fee - share, 'entry', now, { ref: id });
    return { moved: -ARENA.fee };
  }
  /** The admin takes it back, for instance from somebody who misuses the game. Nothing is paid back. */
  free(id) { if (!Number(this.db.prepare('DELETE FROM arena WHERE id = ?').run(id).changes)) throw new Refused(404, 'arena'); }

  /** For everybody. `open`: whoever pays gets it. */
  list(now) {
    const owned = new Map(this.db.prepare('SELECT a.id, a.until, p.nick FROM arena a JOIN profile p ON p.id = a.owner').all().map((a) => [a.id, a]));
    const { price, days, early, fee, share, each, cap } = ARENA;
    return { price, days, early, fee, share, each, cap, level: TRADE_LEVEL, arenas: ARENAS.map(({ id, name }) => { const a = owned.get(id); return { id, name, owner: a?.nick ?? null, until: a?.until ?? null, open: !a || a.until <= now }; }) };
  }
  /** Only for the owner: what it has brought since it was bought. */
  mine(profile, now) {
    const a = this.db.prepare('SELECT * FROM arena WHERE owner = ?').get(profile);
    if (!a) return null;
    const visits = (since) => this.db.prepare("SELECT count(*) AS n FROM ledger WHERE kind = 'entry' AND at >= ? AND ref = ?").get(since, a.id).n, from = Math.max(a.since, dayStart(now));
    return { id: a.id, since: a.since, until: a.until, extend: now >= a.until - ARENA.early * DAY, today: this.ledger.got(profile, 'arena', from).sum, total: this.ledger.got(profile, 'arena', a.since).sum, visitsToday: visits(from), visits: visits(a.since) };
  }
}
