import type { Solid } from '../core/chunk';
import type { Row } from '../online/creatures';
import { ROUNDS } from './workerRounds';

/** The robots that work in the streets. What each of them does, and how long it stands where it does it. */
export const TRADES = ['sweep', 'lamp', 'vote', 'office', 'demo'] as const;
export type Trade = (typeof TRADES)[number];
/** Metres a second, seconds at every stop, and metres of free ground around its middle that it needs. */
export const TRADE: Readonly<Record<Trade, { pace: number; stay: number; room: number; /** half its width and half its length */ body: readonly [number, number] }>> = { sweep: { pace: 0.85, stay: 0, room: 1.15, body: [0.5, 0.95] }, lamp: { pace: 0.75, stay: 12, room: 0.85, body: [0.5, 0.68] }, vote: { pace: 0.65, stay: 18, room: 0.75, body: [0.42, 0.42] }, office: { pace: 0.6, stay: 20, room: 0.75, body: [0.38, 0.42] }, demo: { pace: 1.05, stay: 14, room: 0.7, body: [0.34, 0.3] } };
/** A round that closes: places in decimetres, x and z in turn. `stops`: which of them it works at, and the place in decimetres that it looks at there. */
export interface Round { id: string; trade: Trade; way: readonly number[]; stops: readonly (readonly [at: number, x: number, z: number])[] }

/** Seconds of a day of the city, see WorldSession: every round fits into it a whole number of times, so that nobody jumps when it begins anew. */
export const DAY = 3584;
/** Seconds in which it gets going and stops, metres in which a corner is taken, metres between the places that are kept. */
const START = 1.3, CORNER = 1.6, STEP = 0.25, TAU = Math.PI * 2;
const near = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), soft = (v: number) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };

/** Where it is on its round. `stop`: the one it stands at or -1, `since`: seconds since it stands there, `left`: until it goes on. */
export interface Spot { x: number; z: number; yaw: number; /** metres a second */ v: number; /** metres from the beginning of the round */ s: number; stop: number; since: number; left: number }
/** A round as a line without corners and a timetable. */
export class Course {
  /** seconds for the whole round, and its metres */
  readonly long: number; readonly all: number;
  private readonly x: number[] = []; private readonly z: number[] = [];
  /** for every leg: metres at its beginning and its end, when it begins and when it is there, and when the next one begins */
  private readonly legs: { from: number; to: number; at: number; there: number; next: number; stop: number; face: number }[] = [];
  private readonly rate: number;
  constructor(readonly round: Round) {
    const { way, stops } = round, { pace, stay } = TRADE[round.trade], n = way.length / 2, p = (i: number): [number, number] => [way[((i + n) % n) * 2] / 10, way[((i + n) % n) * 2 + 1] / 10];
    // every corner becomes a curve that begins a little before it; where it works it has to come to the very place
    const line: [number, number][] = [], marks = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      const a = p(i - 1), b = p(i), c = p(i + 1), la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), stop = stops.findIndex((s) => s[0] === i), k = Math.min(CORNER, la * 0.45, lc * 0.45) * (stop >= 0 ? 0.35 : 1), u = [b[0] + ((a[0] - b[0]) / la) * k, b[1] + ((a[1] - b[1]) / la) * k], v = [b[0] + ((c[0] - b[0]) / lc) * k, b[1] + ((c[1] - b[1]) / lc) * k];
      for (let t = 0; t <= 8; t++) { const q = t / 8, w = 1 - q; if (t === 4 && stop >= 0) marks.set(line.length, stop); line.push([w * w * u[0] + 2 * w * q * b[0] + q * q * v[0], w * w * u[1] + 2 * w * q * b[1] + q * q * v[1]]); }
    }
    line.push(line[0]); const far = [0]; for (let i = 1; i < line.length; i++) far.push(far[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); this.all = far.at(-1)!;
    for (let s = 0, i = 1; s < this.all; s += STEP) { while (far[i] < s) i++; const k = (s - far[i - 1]) / (far[i] - far[i - 1] || 1); this.x.push(line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k); this.z.push(line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k); }
    const halts = [...marks].map(([i, stop]) => ({ s: far[i], stop })).sort((a, b) => a.s - b.s); let t = 0;
    if (!halts.length) { this.legs.push({ from: 0, to: this.all, at: 0, there: this.all / pace, next: this.all / pace, stop: -1, face: 0 }); t = this.all / pace; }
    halts.forEach(({ s, stop }, i) => { const from = i ? halts[i - 1].s : halts.at(-1)!.s - this.all, there = t + (s - from) / pace + START, [, x, z] = stops[stop], k = this.place(s); this.legs.push({ from, to: s, at: t, there, next: there + stay, stop, face: Math.atan2(x / 10 - k.x, z / 10 - k.z) }); t = there + stay; });
    this.rate = (t * Math.max(1, Math.round(DAY / t))) / DAY; this.long = t;
  }
  /** Where the line is after so many metres, and where it goes: nothing before `from` and behind `to` counts for that. */
  place(s: number, from = -Infinity, to = Infinity): { x: number; z: number; yaw: number } {
    const n = this.x.length, read = (v: number) => { const f = (((v % this.all) + this.all) % this.all) / STEP, i = Math.floor(f) % n, j = (i + 1) % n, k = Math.min(1, f - Math.floor(f)); return [this.x[i] + (this.x[j] - this.x[i]) * k, this.z[i] + (this.z[j] - this.z[i]) * k]; }, [x, z] = read(s), a = read(Math.max(s - 0.7, from)), b = read(Math.min(s + 0.7, to));
    return { x, z, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) };
  }
  /** The same for everybody: `time` is that of the city, `late` how many seconds somebody has kept it. */
  at(time: number, late = 0): Spot {
    const { long, rate, legs } = this, t = ((((time - late) * rate) % long) + long) % long, l = legs.find((e) => t < e.next) ?? legs.at(-1)!, pace = TRADE[this.round.trade].pace, d = l.to - l.from, g = t - l.at, all = l.there - l.at;
    if (l.stop < 0) return { ...this.place(g * pace), v: pace * rate, s: g * pace, stop: -1, since: 0, left: 0 };
    if (t >= l.there) { const since = t - l.there, left = l.next - t, p = since < left ? this.place(l.to, l.from, l.to) : this.place(l.to, l.to); return { x: p.x, z: p.z, yaw: p.yaw + near(l.face - p.yaw) * soft(Math.min(since, left) / 2), v: 0, s: l.to, stop: l.stop, since: since / rate, left: left / rate }; }
    const run = d / (all - START), s = g < START ? (run * g * g) / (2 * START) : g < all - START ? run * (g - START / 2) : d - (run * (all - g) ** 2) / (2 * START), v = run * Math.min(1, g / START, (all - g) / START);
    return { ...this.place(l.from + s, l.from, l.to), v: v * rate, s: l.from + s, stop: -1, since: 0, left: 0 };
  }
}

/** Seconds somebody may keep it, how much faster than usual it gets its time back, metres at which it stops before somebody, and from which on nobody sees how it gets its time back. */
export const KEEP = 110; const HASTE = 1.1, BLOCK = 1.5, SIGHT = 130;
/** Seconds that what it does for somebody can be seen. */
export const SHOWS = 9;
export const WORKER = 4;
export interface Worker extends Spot {
  readonly n: number; readonly round: Round; readonly course: Course; y: number; /** there is ground below it */ there: boolean;
  late: number; /** somebody here talks to it; another player does; it has waited long enough and catches up first */ held: boolean; theirs: number; tired: boolean;
  /** what it was asked to do, from 1 on, and seconds since then; how often that was */ act: number; age: number; count: number; /** it was asked here, not by another player */ mine: boolean; /** the number that is up on its board here, or 0 */ calls: number; /** how much it looks at somebody, and where that is from where it looks */ mood: number; eye: number;
}
/** All of them, for whoever draws them, talks to them or runs into them. Knows nothing of pictures. */
export class Workers {
  readonly all: Worker[] = ROUNDS.map((round, n) => ({ n, round, course: new Course(round), x: 0, y: 0, z: 0, yaw: 0, v: 0, s: 0, stop: -1, since: 0, left: 0, there: false, late: 0, held: false, theirs: 0, tired: false, act: 0, age: 99, count: 0, mine: false, calls: 0, mood: 0, eye: 0 }));
  /** the number somebody here has drawn, 0 for none, and when it comes up, on the clock of the computer */
  readonly line = { n: 0, until: 0 };
  /** the last thing each of the others has asked of each robot */
  private readonly heard = new Map<string, number>();
  nearest(x: number, z: number, r: number): Worker | null { let best: Worker | null = null, least = r; for (const w of this.all) if (w.there) { const d = Math.hypot(w.x - x, w.z - z); if (d < least) { best = w; least = d; } } return best; }
  /** What somebody at x, z could run into: eight corners around each of them. */
  solids(x: number, z: number): Solid[] {
    return this.all.filter((w) => w.there && Math.hypot(w.x - x, w.z - z) < 5).map((w) => { const [wide, long] = TRADE[w.round.trade].body, s = Math.sin(w.yaw), c = Math.cos(w.yaw); return { ring: Array.from({ length: 8 }, (_, i) => { const a = ((i + 0.5) * Math.PI) / 4, u = Math.sin(a) * wide, v = Math.cos(a) * long; return [w.x + u * c + v * s, w.z + v * c - u * s]; }).flat(), base: w.y, top: w.y + 1.3, thin: true }; });
  }
  /** Somebody here draws a number, which comes up at `until`. */
  draw(w: Worker, until: number): number { this.line.n = ticketOf(w); this.line.until = until; return this.line.n; }
  show(w: Worker, n: number) { w.calls = n; }
  /** It stands and listens until `bye`. */
  talk(w: Worker) { w.held = true; }
  bye(w: Worker) { w.held = false; }
  do(w: Worker, act: number) { w.act = act; w.age = 0; w.count = (w.count % 127) + 1; w.mine = true; }
  update(dt: number, time: number, height: (x: number, z: number) => number | null, px: number, pz: number, others: readonly { x: number; z: number }[] = []) {
    for (const w of this.all) {
      w.age += dt; w.theirs -= dt;
      const far = Math.hypot(w.x - px, w.z - pz) > SIGHT; if (w.late > KEEP) { w.held = false; w.tired = true; } else if (w.late < 4) w.tired = false;
      const stands = (w.held || w.theirs > 0) && !w.tired, s = Math.sin(w.yaw), c = Math.cos(w.yaw);
      // whoever stands in its way keeps it as well, a while
      let who = { x: px, z: pz }, least = Infinity; for (const o of [{ x: px, z: pz }, ...others]) { const d = Math.hypot(o.x - w.x, o.z - w.z); if (d < least) { least = d; who = o; } }
      const ahead = least < BLOCK + 0.5 && (who.x - w.x) * s + (who.z - w.z) * c > 0.2 && Math.abs((who.x - w.x) * c - (who.z - w.z) * s) < 0.9, waits = stands || (ahead && w.stop < 0 && !w.tired);
      w.late = far && !stands ? 0 : waits ? w.late + dt : Math.max(0, w.late - dt * HASTE);
      const p = w.course.at(time, w.late), look = near(Math.atan2(who.x - p.x, who.z - p.z) - p.yaw), ease = 1 - Math.exp(-5 * dt);
      w.mood += ((stands || least < 4 ? 1 : 0) - w.mood) * ease; w.eye += ((least < 7 ? Math.max(-1.3, Math.min(1.3, look)) : Math.sin(time * 0.5 + w.n * 2.1) * 0.5) - w.eye) * ease;
      Object.assign(w, p); if (waits) w.v = 0; const y = height(w.x, w.z); w.there = y !== null; if (y !== null) w.y = y;
    }
  }
  /** For the other players: whom somebody here keeps, and what it was just asked to do. */
  tell(): Row[] { return this.all.filter((w) => w.there && (w.held || (w.mine && w.age < SHOWS))).map((w) => ({ kind: WORKER, id: w.n, turn: w.mine ? w.count : 0, busy: w.held, up: false, x: w.x, y: w.y, z: w.z, yaw: ((w.yaw % TAU) + TAU) % TAU, a: Math.floor(w.late) / 60, b: Math.round((w.late % 1) * 99) / 60, c: w.act / 60 })); }
  /** Nothing of it is believed but which robot it is, and that within what a robot can do. */
  hear(from: number, rows: readonly Row[]) {
    for (const r of rows) {
      const w = r.kind === WORKER ? this.all[r.id] : undefined; if (!w || w.held) continue;
      if (r.busy) { w.theirs = 0.8; const late = Math.round(r.a * 60) + Math.round(r.b * 60) / 99; if (late >= 0 && late <= KEEP + 5 && Math.abs(late - w.late) > 0.4) w.late = late; }
      const key = `${from}/${r.id}`, last = this.heard.get(key); this.heard.set(key, r.turn); const act = Math.round(r.c * 60); if (r.turn && last !== r.turn && act > 0) { w.act = act; w.age = 0; w.count = r.turn; w.mine = false; }
    }
  }
}
/** The number that somebody draws, always far behind the one that is called, and a result with more than everybody. */
export const ticketOf = (w: { n: number; count: number }) => 404 + ((w.count * 73 + w.n * 31) % 595);
export const resultOf = (w: { n: number; count: number; act: number }): readonly [yes: number, no: number] => { const v = (w.count * 29 + w.n * 17) % 37; return [71 + v, 104 - (v % 23) + (w.act === 2 ? 9 : 0)]; };
