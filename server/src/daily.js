// "Die Lage um Viertel nach Ewig": what everybody has done in the city on one day, for the news on the next one, see src/world/guide/bulletin.ts.
// Only how often something was done is kept, and never who has done it.

/** What is counted, in the order of COUNTED in src/world/guide/bulletin.ts; a test compares them. */
export const DEEDS = ['pig', 'hole', 'yes', 'no', 'half', 'bear', 'files', 'speech', 'deal', 'office', 'hours', 'job', 'repair', 'won', 'lost', 'wave', 'dance', 'laugh', 'muscles', 'bench', 'drive', 'fly', 'eat', 'egg', 'file', 'cut'];
/** Milliseconds until the same person is counted for the same thing again, how often they are counted in a day, and how many days are kept. */
export const AGAIN = 10_000, MOST = 300, KEPT = 7;
const DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' });
/** Days since 1970 as the calendars of Berlin have it. */
export const dayOf = (now) => Date.parse(`${DATE.format(now)}T00:00:00Z`) / 86_400_000;

export class Daily {
  /** `db` may be missing, then a restart forgets the day. */
  constructor(db = null) {
    this.db = db; this.days = new Map(); this.who = new Map(); this.day = 0;
    if (!db) return;
    db.exec('CREATE TABLE IF NOT EXISTS daily (day INTEGER NOT NULL, what TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, what)) STRICT');
    for (const { day, what, n } of db.prepare('SELECT day, what, n FROM daily').all()) if (DEEDS.includes(what)) this.of(day)[what] = n;
  }
  of(day) { let d = this.days.get(day); if (!d) this.days.set(day, d = {}); return d; }
  /** Somebody has done something. False when it does not count: too soon again, or enough for this day. */
  note(who, what, now = Date.now()) {
    const day = dayOf(now); if (day !== this.day) this.turn(day);
    const me = this.who.get(who) ?? { n: 0, last: {} }; if (me.n >= MOST || now - (me.last[what] ?? -Infinity) < AGAIN) return false;
    me.n++; me.last[what] = now; this.who.set(who, me); const d = this.of(day); d[what] = (d[what] ?? 0) + 1;
    this.db?.prepare('INSERT INTO daily (day, what, n) VALUES (?, ?, ?) ON CONFLICT (day, what) DO UPDATE SET n = excluded.n').run(day, what, d[what]);
    return true;
  }
  turn(day) { this.day = day; this.who.clear(); for (const d of this.days.keys()) if (d < day - KEPT) this.days.delete(d); this.db?.prepare('DELETE FROM daily WHERE day < ?').run(day - KEPT); }
  /** What whoever comes in is told: the day before this one. */
  state(now = Date.now()) { const day = dayOf(now) - 1; return { t: 'daily', day, n: { ...this.days.get(day) } }; }
}
