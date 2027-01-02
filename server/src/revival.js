// Berlin comes back to life: what players have done for a district adds up for everybody, see docs/BERLIN_LEBEN.md.
// Every deed has a name and counts once for each profile; what a day can bring is limited. Points never go down on their own.
import { EGGS, dayStart, weekOf } from './catalog.js';
import { Refused } from './ledger.js';

/** As CATS in src/world/city/life.ts: power, houses, nature, people, traffic, places, sound. */
export const CATS = ['strom', 'haus', 'natur', 'leute', 'bahn', 'platz', 'klang'];
/** Points a part needs to be whole again. */
export const FULL = 100;
/** Points on one day for one player: all places of a district and a little more. An idea that was built comes on top of that. */
export const DAY = 60;
/** Metres around a place that needs repair in which the server believes somebody to be there. */
const REACH = 14;
/** What each kind of deed is worth, and how often it counts on one day. */
export const DEEDS = { spot: { points: 4, day: 14 }, egg: { points: 5, day: 24 }, mission: { points: 4, day: 6 }, job: { points: 2, day: 3 }, arena: { points: 2, day: 2 }, vote: { points: 1, day: 3 }, idea: { points: 10, day: 5, free: true } };
/** From how many percent on average a stage begins. */
export const STAGES = [0, 15, 50, 90];
/** As DISTRICTS and SPOTS in src/world/city/life.ts; a test compares them. A spot: its part, x and z. */
export const DISTRICTS = {
  alexanderplatz: { x: 2348, z: -190, r: 235, spots: {
    kasten: ['strom', 2318, -228], laterne: ['strom', 2396, -238], laden: ['haus', 2286, -262], fassade: ['haus', 2434, -214], beet: ['natur', 2378, -166], baum: ['natur', 2402, -284],
    buehne: ['leute', 2338, -252], cafe: ['leute', 2388, -206], schild: ['bahn', 2362, -224], ampel: ['bahn', 2340, -306], brunnen: ['platz', 2371, -244.2], muell: ['platz', 2362, -160], uhrwerk: ['klang', 2348, -183], lautsprecher: ['klang', 2412, -258],
  } },
  // a deed is known by the name of its place alone: none is used in two districts
  potsdamer: { x: -190, z: 1000, r: 255, spots: {
    sparlaterne: ['strom', -162.5, 857.9], aggregat: ['strom', -214.6, 898.6], ausverkauf: ['haus', 26, 1010], zeltdach: ['haus', -392, 998], rasen: ['natur', -95, 1005], schraege: ['natur', -211, 1218],
    imbiss: ['leute', -190.3, 1000.9], wahlsaeule: ['leute', -55.1, 1114], ampelturm: ['bahn', -142.5, 1027], rolltreppe: ['bahn', -195.5, 1016.5], geldbrunnen: ['platz', -43, 1087], sparpaket: ['platz', -32, 1020.5], brummbaer: ['klang', -190, 1082], durchsage: ['klang', -188.5, 1027],
  } },
  regierung: { x: -425, z: -12, r: 280, spots: {
    notleuchte: ['strom', -262, 10], machtwort: ['strom', -572, -118], glaskuppel: ['haus', -272, 40], buero: ['haus', -300, -79], grasnarbe: ['natur', -470, 20], zwangbaum: ['natur', -500, -165], feld7: ['platz', -418, 32],
    kaffee: ['leute', -257, 101], schlange: ['leute', -300, 92], kanzlerbahn: ['bahn', -371.5, -43.5], schranke: ['bahn', -557, -88], teppich: ['platz', -548, -152], mikrofon: ['klang', -362, 28], glocke: ['klang', -275, 113],
  } },
};
const TOP = 5;

export class Revival {
  /** `onChange`: somebody has moved something, for the line to the city. */
  constructor(ledger, onChange = () => {}) {
    this.ledger = ledger; this.db = ledger.db; this.onChange = onChange;
    this.db.exec(`CREATE TABLE IF NOT EXISTS deed (profile TEXT NOT NULL REFERENCES profile(id) ON DELETE CASCADE, what TEXT NOT NULL, kind TEXT NOT NULL, district TEXT NOT NULL, cat TEXT NOT NULL, points INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (profile, what));
      CREATE INDEX IF NOT EXISTS deed_at ON deed(profile, at); CREATE INDEX IF NOT EXISTS deed_district ON deed(district);
      CREATE TABLE IF NOT EXISTS revival (district TEXT NOT NULL, cat TEXT NOT NULL, points INTEGER NOT NULL CHECK (points BETWEEN 0 AND ${FULL}), PRIMARY KEY (district, cat));
      CREATE TABLE IF NOT EXISTS revival_spot (district TEXT NOT NULL, spot TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (district, spot));
      CREATE TABLE IF NOT EXISTS revival_stage (district TEXT NOT NULL, stage INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (district, stage));
      INSERT OR IGNORE INTO revival_spot SELECT district, substr(what, 6, instr(substr(what, 6), ':') - 1) AS spot, count(*) FROM deed WHERE kind = 'spot' GROUP BY district, spot;`);
  }
  /** The district a place belongs to, or null. */
  static of(x, z) { return Object.keys(DISTRICTS).find((id) => Math.hypot(DISTRICTS[id].x - x, DISTRICTS[id].z - z) <= DISTRICTS[id].r) ?? null; }
  points(district) { const all = Object.fromEntries(this.db.prepare('SELECT cat, points FROM revival WHERE district = ?').all(district).map((r) => [r.cat, r.points])); return CATS.map((c) => all[c] ?? 0); }
  static stage(points) { const mean = points.reduce((a, b) => a + b, 0) / points.length; return STAGES.findLastIndex((least) => mean >= least); }
  /** What everybody may know. */
  state() { return Object.keys(DISTRICTS).map((id) => { const points = this.points(id); return { id, points, stage: Revival.stage(points), lit: this.lit(id) }; }); }
  /** How often each place has been repaired, by whomever: around it the light stays on. */
  lit(district) { return Object.fromEntries(this.db.prepare('SELECT spot, n FROM revival_spot WHERE district = ? ORDER BY spot').all(district).map((r) => [r.spot, r.n])); }
  /** The places one player has ever repaired. */
  own(profile, district) { return this.db.prepare("SELECT DISTINCT substr(what, 6, instr(substr(what, 6), ':') - 1) AS spot FROM deed WHERE profile = ? AND district = ? AND kind = 'spot'").all(profile, district).map((r) => r.spot); }
  /** Whether somebody has repaired everything there: only then there is something for it. */
  whole(profile, district) { return Object.hasOwn(DISTRICTS, district) && this.own(profile, district).length === Object.keys(DISTRICTS[district].spots).length; }
  /** With what one player has done, and who has done most. */
  view(profile, now) {
    const week = weekOf(now).id;
    return this.state().map((d) => ({ ...d,
      own: this.own(profile, d.id),
      mine: this.db.prepare('SELECT coalesce(sum(points), 0) AS n FROM deed WHERE profile = ? AND district = ?').get(profile, d.id).n, today: this.#today(profile, now), day: DAY,
      done: this.db.prepare("SELECT what FROM deed WHERE profile = ? AND district = ? AND what GLOB ?").all(profile, d.id, `spot:*:${week}`).map((r) => r.what.split(':')[1]),
      board: this.db.prepare('SELECT p.nick, d.profile = ?1 AS you, sum(d.points) AS n FROM deed d JOIN profile p ON p.id = d.profile WHERE d.district = ?2 GROUP BY d.profile HAVING n > 0 ORDER BY n DESC, min(d.at) LIMIT ?3').all(profile, d.id, TOP).map((r) => ({ ...r, you: !!r.you })) }));
  }
  #today(profile, now) { return this.db.prepare("SELECT coalesce(sum(points), 0) AS n FROM deed WHERE profile = ? AND at >= ? AND kind <> 'idea'").get(profile, dayStart(now)).n; }
  #tx(fn) { return this.db.isTransaction ? fn() : this.ledger.tx(fn); }
  #set(district, cat, points) { this.db.prepare('INSERT INTO revival (district, cat, points) VALUES (?, ?, ?) ON CONFLICT (district, cat) DO UPDATE SET points = excluded.points').run(district, cat, points); }
  #mark(district, now) { this.db.prepare('INSERT OR IGNORE INTO revival_stage (district, stage, at) VALUES (?, ?, ?)').run(district, Revival.stage(this.points(district)), now); }

  /** Something that counts, once. Without `cat` it goes to the part that needs it most. Gives back how much it has brought: 0 when it was done already, when the day is full or when nothing is missing. */
  add(profile, kind, name, district, now, cat = null) {
    const { points: worth, day, free } = DEEDS[kind], what = `${kind}:${name}`;
    return this.#tx(() => {
      const points = this.points(district), at = cat ? CATS.indexOf(cat) : points.indexOf(Math.min(...points)), left = FULL - points[at];
      if (left <= 0 || this.db.prepare('SELECT count(*) AS n FROM deed WHERE profile = ? AND kind = ? AND at >= ?').get(profile, kind, dayStart(now)).n >= day) return 0;
      const n = Math.min(worth, left, free ? worth : DAY - this.#today(profile, now));
      if (n <= 0 || !Number(this.db.prepare('INSERT OR IGNORE INTO deed (profile, what, kind, district, cat, points, at) VALUES (?, ?, ?, ?, ?, ?, ?)').run(profile, what, kind, district, CATS[at], n, now).changes)) return 0;
      this.#set(district, CATS[at], points[at] + n); this.#mark(district, now); this.onChange(); return n;
    });
  }
  /** Somebody repairs one of the places. `at`: where the city knows them to be. It is written down for them even when it brings no points any more: their own light depends on it. */
  repair(profile, { district, spot }, at, now) {
    const d = typeof district === 'string' && Object.hasOwn(DISTRICTS, district) ? DISTRICTS[district] : null, s = d && typeof spot === 'string' && Object.hasOwn(d.spots, spot) ? d.spots[spot] : null;
    if (!s) throw new Refused(404, 'spot');
    if (!at || Math.hypot(at[0] - s[1], at[1] - s[2]) > REACH) throw new Refused(409, 'far');
    const name = `${spot}:${weekOf(now).id}`;
    if (this.db.prepare('SELECT 1 FROM deed WHERE profile = ? AND what = ?').get(profile, `spot:${name}`)) throw new Refused(409, 'again');
    const points = this.#tx(() => {
      const n = this.add(profile, 'spot', name, district, now, s[0]); if (!n) this.db.prepare("INSERT INTO deed (profile, what, kind, district, cat, points, at) VALUES (?, ?, 'spot', ?, ?, 0, ?)").run(profile, `spot:${name}`, district, s[0], now);
      this.db.prepare('INSERT INTO revival_spot (district, spot, n) VALUES (?, ?, 1) ON CONFLICT (district, spot) DO UPDATE SET n = n + 1').run(district, spot); this.onChange(); return n;
    });
    return { points, districts: this.view(profile, now) };
  }
  /** After something else was done, wherever somebody is. */
  here(profile, kind, name, at, now) { const district = at && Revival.of(at[0], at[1]); return district ? this.add(profile, kind, name, district, now) : 0; }
  egg(profile, id, now) { const e = Object.hasOwn(EGGS, id) ? EGGS[id] : null; return e ? this.here(profile, 'egg', id, [e[1], e[2]], now) : 0; }
  /** The admin puts it right, up or down; back at nothing, no place has its light any more either. */
  put(district, points, now) {
    if (!Object.hasOwn(DISTRICTS, district ?? '')) throw new Refused(404, 'district');
    if (!Array.isArray(points) || points.length !== CATS.length || !points.every((n) => Number.isInteger(n) && n >= 0 && n <= FULL)) throw new Refused(400, 'points');
    this.#tx(() => { CATS.forEach((c, i) => this.#set(district, c, points[i])); this.#mark(district, now); if (!points.some(Boolean)) this.db.prepare('DELETE FROM revival_spot WHERE district = ?').run(district); });
    this.onChange(); return { districts: this.state() };
  }
}
