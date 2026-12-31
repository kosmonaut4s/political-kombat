// What somebody earns and pays, the city jobs, the shop, what they own, the market between players and the weekly event.
// All methods that change something are called inside of a transaction, see Ledger.request.
import { randomUUID } from 'node:crypto';
import { BANK, FEES, Refused, purse } from './ledger.js';
import { CHALLENGES, DAY_CAP, EGGS, EVENT, FIGHTS, ONCE, ITEMS, JOB, JOBS, OFFER, PAIR_DAY, PRICES, TRADE_LEVEL, WORN, dayStart, feeOf, itemOf, levelOf, priceRange, weekOf, xpFor } from './catalog.js';

const FRESH_MS = 3000;
const pick = (table, key) => (typeof key === 'string' && Object.hasOwn(table, key) ? table[key] : null);

export class Economy {
  constructor(ledger) {
    this.ledger = ledger; this.db = ledger.db;
    /** the sums of the last weeks, a few seconds old at most: they are the same for everybody who looks */
    this.weeks = new Map();
    this.db.exec(`CREATE TABLE IF NOT EXISTS job (id TEXT PRIMARY KEY, profile TEXT NOT NULL UNIQUE REFERENCES profile(id) ON DELETE CASCADE, kind TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS own (profile TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, item TEXT NOT NULL, bound INTEGER NOT NULL, worn INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, PRIMARY KEY (profile, item));
      CREATE TABLE IF NOT EXISTS offer (id TEXT PRIMARY KEY, seller TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, item TEXT NOT NULL, kind TEXT NOT NULL, price INTEGER NOT NULL CHECK (price > 0), at INTEGER NOT NULL, until INTEGER NOT NULL, UNIQUE (seller, item));
      CREATE INDEX IF NOT EXISTS offer_until ON offer(until); CREATE INDEX IF NOT EXISTS offer_at ON offer(at);`);
  }

  level(profile) { return levelOf(this.ledger.account(purse(profile))?.xp ?? 0); }
  wallet(profile, now) {
    const { balance, gift, xp } = this.ledger.account(purse(profile)), level = levelOf(xp);
    return { credits: balance, /** not for other players */ gift, xp, level, next: xpFor(level + 1), today: { earned: this.ledger.got(profile, 'win:*', dayStart(now)).sum, cap: DAY_CAP } };
  }

  /** After a fight or a found file. The server has not seen it, see docs/ECONOMY_API.md: hence the limits. Nobody owes anything after a defeat. */
  claim(profile, { kind, won, file }, now) {
    const f = pick(FIGHTS, kind), once = pick(ONCE, kind);
    if (!f || typeof won !== 'boolean' || (once && !(won && once.includes(file)))) throw new Refused(400, 'claim');
    if (!won) {
      const n = Math.min(f.loss, this.ledger.balance(purse(profile)));
      if (n) this.ledger.move(purse(profile), BANK, n, `loss:${kind}`, now);
      return { moved: -n };
    }
    // before everything else, so that whoever has found them without the server can hand them in
    if (kind === 'set') { const missing = Object.keys(EGGS).filter((id) => `satz-${EGGS[id][0]}` === file && !this.db.prepare('SELECT 1 FROM once WHERE profile = ? AND what = ?').get(profile, `file:${id}`)); if (missing.length) throw new Refused(409, 'missing', { missing }); }
    const all = this.ledger.got(profile, 'win:*', dayStart(now)), last = this.ledger.got(profile, 'win:*', now - 60_000).last, wait = last === null ? 0 : last + f.gap * 1000 - now;
    if (wait > 0) throw new Refused(429, 'soon', { wait });
    if (all.sum + f.win > DAY_CAP || this.ledger.got(profile, `win:${kind}`, dayStart(now)).n >= f.day) throw new Refused(429, 'day');
    if (f.each && this.ledger.got(profile, `win:${kind}`, now - f.each * 1000).n) throw new Refused(429, 'soon', { wait: f.each * 1000 });
    if (once && !this.ledger.once(profile, `file:${file}`, now)) throw new Refused(409, 'again');
    this.ledger.move(BANK, purse(profile), f.win, `win:${kind}`, now, { ref: once ? file : '', xp: f.win });
    return { moved: f.win };
  }
  spend(profile, kind, now) {
    const price = pick(PRICES, kind);
    if (!price) throw new Refused(400, 'kind');
    this.ledger.move(purse(profile), BANK, price, `pay:${kind}`, now);
    return { moved: -price };
  }

  /** One job at a time: a new one takes the place of the last one. */
  startJob(profile, kind, now) {
    if (!JOBS.includes(kind)) throw new Refused(400, 'kind');
    this.jobsLeft(profile, now);
    const id = randomUUID();
    this.db.prepare('INSERT INTO job (id, profile, kind, at) VALUES (?, ?, ?, ?) ON CONFLICT (profile) DO UPDATE SET id = excluded.id, kind = excluded.kind, at = excluded.at').run(id, profile, kind, now);
    return { id, kind, until: now + JOB.most };
  }
  jobsLeft(profile, now) { const left = JOB.day - this.ledger.got(profile, 'job', dayStart(now)).n; if (left <= 0) throw new Refused(429, 'day'); return left; }
  finishJob(profile, id, now) {
    const job = typeof id === 'string' && this.db.prepare('SELECT * FROM job WHERE id = ? AND profile = ?').get(id, profile);
    if (!job) throw new Refused(404, 'job');
    if (now - job.at < JOB.least) throw new Refused(429, 'soon', { wait: job.at + JOB.least - now });
    if (now - job.at > JOB.most) throw new Refused(410, 'late');
    const left = this.jobsLeft(profile, now) - 1;
    this.db.prepare('DELETE FROM job WHERE id = ?').run(id);
    this.ledger.move(BANK, purse(profile), JOB.pay, 'job', now, { ref: job.kind, xp: JOB.pay });
    return { moved: JOB.pay, left };
  }

  shop() { return ITEMS.map((i) => ({ ...i, ...(i.trade && { least: priceRange(i)[0], most: priceRange(i)[1] }) })); }
  things(profile) { return this.db.prepare('SELECT item, bound, worn FROM own WHERE profile = ? ORDER BY at, item').all(profile).map((o) => ({ item: o.item, bound: !!o.bound, worn: !!o.worn })); }
  has(profile, item) { return !!this.db.prepare('SELECT 1 FROM own WHERE profile = ? AND item = ?').get(profile, item); }
  /** Everything is there once for each player; what they offer still counts, or it could not come back. */
  #mayGet(profile, item) {
    if (!item) throw new Refused(404, 'item');
    if (this.level(profile) < item.level) throw new Refused(403, 'level', { level: item.level });
    if (this.has(profile, item.id) || this.db.prepare('SELECT 1 FROM offer WHERE seller = ? AND item = ?').get(profile, item.id)) throw new Refused(409, 'owned');
  }
  #give(profile, item, bound, now) { this.db.prepare('INSERT INTO own (profile, item, bound, at) VALUES (?, ?, ?, ?)').run(profile, item, bound ? 1 : 0, now); }
  /** Bought with credits that were a gift, it stays with whoever has bought it. */
  buy(profile, id, now) {
    const item = itemOf(id); this.#mayGet(profile, item);
    const gift = this.ledger.move(purse(profile), BANK, item.price, 'shop', now, { ref: item.id }), bound = !item.trade || gift > 0;
    this.#give(profile, item.id, bound, now);
    return { item: item.id, bound };
  }
  /** `item` null: takes off what is worn of this kind. */
  wear(profile, kind, item) {
    if (!WORN.includes(kind) || (item !== null && itemOf(item)?.kind !== kind)) throw new Refused(400, 'kind');
    if (item !== null && !this.has(profile, item)) throw new Refused(404, 'item');
    for (const i of ITEMS) if (i.kind === kind) this.db.prepare('UPDATE own SET worn = ? WHERE profile = ? AND item = ?').run(i.id === item ? 1 : 0, profile, i.id);
    return { things: this.things(profile) };
  }
  /** How many open ideas somebody may have, see places.js. */
  ideas(profile, most) { return most + ITEMS.reduce((n, i) => n + (i.effect?.ideas && this.has(profile, i.id) ? i.effect.ideas : 0), 0); }

  offer(profile, id, price, now) {
    const item = itemOf(id);
    if (!item) throw new Refused(404, 'item');
    if (this.level(profile) < TRADE_LEVEL) throw new Refused(403, 'level', { level: TRADE_LEVEL });
    const [least, most] = priceRange(item);
    if (!Number.isInteger(price) || price < least || price > most) throw new Refused(400, 'price', { least, most });
    const mine = this.db.prepare('SELECT bound FROM own WHERE profile = ? AND item = ?').get(profile, id);
    if (!mine) throw new Refused(404, 'item');
    if (mine.bound || !item.trade) throw new Refused(403, 'bound');
    const count = (where, ...a) => this.db.prepare(`SELECT count(*) AS n FROM offer ${where}`).get(...a).n;
    if (count('WHERE seller = ?', profile) >= OFFER.each) throw new Refused(409, 'many');
    if (count('') >= OFFER.all) throw new Refused(503, 'full');
    const offer = randomUUID(), until = now + OFFER.days * 86_400_000;
    this.db.prepare('DELETE FROM own WHERE profile = ? AND item = ?').run(profile, id);
    this.db.prepare('INSERT INTO offer (id, seller, item, kind, price, at, until) VALUES (?, ?, ?, ?, ?, ?, ?)').run(offer, profile, id, item.kind, price, now, until);
    return { id: offer, item: id, price, fee: feeOf(price), until };
  }
  /** `price`: what the buyer has seen. */
  trade(profile, id, price, now) {
    const o = typeof id === 'string' && this.db.prepare('SELECT * FROM offer WHERE id = ? AND until > ?').get(id, now);
    if (!o) throw new Refused(404, 'offer');
    if (o.seller === profile) throw new Refused(403, 'own');
    if (price !== o.price) throw new Refused(409, 'price');
    this.#mayGet(profile, itemOf(o.item));
    if (this.ledger.deals(profile, o.seller, dayStart(now)) >= PAIR_DAY) throw new Refused(429, 'pair');
    this.db.prepare('DELETE FROM offer WHERE id = ?').run(id);
    const fee = feeOf(o.price);
    this.ledger.move(purse(profile), purse(o.seller), o.price - fee, 'market', now, { ref: `${o.item} ${id}`, others: true });
    this.ledger.move(purse(profile), FEES, fee, 'fee', now, { ref: `${o.item} ${id}`, others: true });
    this.ledger.deal(profile, o.seller, now); this.#give(profile, o.item, false, now);
    return { item: o.item, price: o.price };
  }
  /** Back to whoever offers it. `profile` null: the time is over, or the admin takes it down. */
  withdraw(profile, id, now) {
    const o = typeof id === 'string' && this.db.prepare('SELECT * FROM offer WHERE id = ?1 AND (?2 IS NULL OR seller = ?2)').get(id, profile);
    if (!o) throw new Refused(404, 'offer');
    this.db.prepare('DELETE FROM offer WHERE id = ?').run(id); this.#give(o.seller, o.item, false, now);
    return { item: o.item };
  }
  offerOf(id) { return this.db.prepare('SELECT o.id, o.seller, o.item, o.price, o.until, p.nick FROM offer o JOIN profile p ON p.id = o.seller WHERE o.id = ?').get(id); }
  mine(profile) { return this.db.prepare('SELECT id, item, price, at, until FROM offer WHERE seller = ? ORDER BY at DESC').all(profile); }
  /** Without what `profile` offers and what comes from somebody they have hidden. */
  market(profile, { kind, item, sort, page }, now) {
    const order = sort === 'price' ? 'o.price, o.at DESC' : 'o.at DESC';
    const rows = this.db.prepare(`SELECT o.id, o.item, o.kind, o.price, o.at, o.until, p.nick AS seller FROM offer o JOIN profile p ON p.id = o.seller WHERE o.until > ?1 AND o.seller <> ?2 AND (?3 IS NULL OR o.kind = ?3) AND (?4 IS NULL OR o.item = ?4)
      AND o.seller NOT IN (SELECT other FROM hidden WHERE profile = ?2) ORDER BY ${order}, o.id LIMIT ?5 OFFSET ?6`).all(now, profile, kind, item, OFFER.page + 1, page * OFFER.page);
    return { offers: rows.slice(0, OFFER.page), next: rows.length > OFFER.page ? page + 1 : null };
  }
  due(now) { return !!this.db.prepare('SELECT 1 FROM offer WHERE until <= ? LIMIT 1').get(now); }
  sweep(now) { for (const { id } of this.db.prepare('SELECT id FROM offer WHERE until <= ? LIMIT 200').all(now)) this.withdraw(null, id, now); }

  /** The event of a week. Everything in it is counted from the ledger, so that nothing can be counted twice. */
  event(profile, now, fresh = false) {
    const week = weekOf(now), c = CHALLENGES[week.n % CHALLENGES.length];
    let known = this.weeks.get(week.id);
    if (fresh || !known || Date.now() - known.at > FRESH_MS) {
      known = { at: Date.now(), rows: this.db.prepare("SELECT dst, sum(kind = 'job') AS jobs, sum(kind = 'mission') AS missions FROM ledger WHERE kind IN ('job', 'mission') AND at >= ? AND at < ? GROUP BY dst").all(week.from, week.until) };
      this.weeks.set(week.id, known); if (this.weeks.size > 3) this.weeks.delete(this.weeks.keys().next().value);
    }
    const { rows } = known;
    const points = (r) => r.jobs * c.job + r.missions * c.mission, me = rows.find((r) => r.dst === purse(profile)), mine = me ? points(me) : 0, done = rows.reduce((n, r) => n + points(r), 0);
    const nick = this.db.prepare('SELECT nick FROM profile WHERE id = ?');
    const board = rows.map((r) => ({ id: r.dst.slice(2), jobs: r.jobs, missions: r.missions, points: r.jobs + r.missions * EVENT.mission })).sort((a, b) => b.points - a.points || (a.id < b.id ? -1 : 1)).slice(0, EVENT.top)
      .map(({ id, ...r }) => ({ nick: nick.get(id)?.nick ?? null, you: id === profile, ...r })).filter((r) => r.nick);
    return { week: week.id, from: week.from, until: week.until, id: c.id, name: c.name, goal: c.goal, done, mine, least: EVENT.least, pay: EVENT.pay, taken: !!this.db.prepare('SELECT 1 FROM once WHERE profile = ? AND what = ?').get(profile, `event:${week.id}`), board };
  }
  /** The event of this week, or until the end of this one that of the last. */
  reward(profile, week, now) {
    const at = [now, now - 7 * 86_400_000].find((t) => weekOf(t).id === week);
    if (at === undefined) throw new Refused(404, 'week');
    const e = this.event(profile, at, true);
    if (e.done < e.goal || e.mine < e.least) throw new Refused(409, 'goal');
    if (!this.ledger.once(profile, `event:${week}`, now)) throw new Refused(409, 'again');
    this.ledger.move(BANK, purse(profile), EVENT.pay, 'event', now, { ref: week, xp: EVENT.pay });
    return { moved: EVENT.pay };
  }
}
