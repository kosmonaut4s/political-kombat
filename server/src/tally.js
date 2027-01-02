// The projection of the districts: whatever somebody does in the city is a vote for the district it happens in. Every full hour the colour of the one with the most votes
// goes on in the whole city, see src/world/guide/quarters.ts. It brings nothing but that colour, and one person can only cast so many votes.

/** The arena of each district, in the order of ARENAS in src/world/city/arenas.ts; a test compares them. A place belongs to the nearest one. */
export const QUARTERS = [[-349, 11], [1398, 205], [-32, 1005], [941, 618], [2302, -291], [2449, 1960], [-658, -564], [2235, -776], [-1940, 474], [-1686, 2009]];
const HOUR = 3_600_000, KEPT = 48;
/** Milliseconds between two votes of the same person, and how many they have in an hour. */
export const GAP = 10_000, MOST = 30;
export const quarterAt = (x, z) => { let best = 0, least = Infinity; QUARTERS.forEach(([a, b], i) => { const d = Math.hypot(a - x, b - z); if (d < least) { least = d; best = i; } }); return best; };
const none = () => QUARTERS.map(() => 0);

export class Tally {
  /** `db` may be missing, then a restart forgets the votes. */
  constructor(db = null) {
    this.db = db; this.hours = new Map(); this.voters = new Map(); this.hour = 0;
    if (!db) return;
    db.exec('CREATE TABLE IF NOT EXISTS tally (hour INTEGER NOT NULL, quarter INTEGER NOT NULL, votes INTEGER NOT NULL, PRIMARY KEY (hour, quarter)) STRICT');
    for (const { hour, quarter, votes } of db.prepare('SELECT hour, quarter, votes FROM tally').all()) if (quarter in QUARTERS) this.of(hour)[quarter] = votes;
  }
  of(hour) { let v = this.hours.get(hour); if (!v) this.hours.set(hour, v = none()); return v; }
  /** Somebody has done something at this place. False when it does not count: too soon again, or enough for this hour. */
  vote(who, x, z, now = Date.now()) {
    const hour = Math.floor(now / HOUR); if (hour !== this.hour) this.turn(hour);
    const me = this.voters.get(who) ?? { n: 0, at: -Infinity }; if (now - me.at < GAP || me.n >= MOST) return false;
    this.voters.set(who, { n: me.n + 1, at: now }); const i = quarterAt(x, z), votes = this.of(hour); votes[i]++;
    this.db?.prepare('INSERT INTO tally (hour, quarter, votes) VALUES (?, ?, ?) ON CONFLICT (hour, quarter) DO UPDATE SET votes = excluded.votes').run(hour, i, votes[i]);
    return true;
  }
  /** A new hour: everybody has all their votes again, and what is old goes. */
  turn(hour) {
    this.hour = hour; this.voters.clear(); for (const h of this.hours.keys()) if (h < hour - KEPT) this.hours.delete(h);
    this.db?.prepare('DELETE FROM tally WHERE hour < ?').run(hour - KEPT);
  }
  /** What everybody in the city is told: the votes of this hour, and those of the one before it, which has decided the colour. */
  state(now = Date.now()) { const hour = Math.floor(now / HOUR); return { t: 'tally', hour, votes: [...(this.hours.get(hour) ?? none())], last: [...(this.hours.get(hour - 1) ?? none())] }; }
}
