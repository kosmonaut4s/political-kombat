import type { Plan } from '../city/source';

/** The colour of a way, on the maps and on the ground. */
export const ROUTE = '#c8ff4d';
/** Metres within which the end of one street lies on another one, and side of the squares in which streets are looked for. */
const JOINT = 2, CELL = 60, /** where nothing is that near: metres to the street that a path was drawn to but does not reach */ GAP = 8;
/** Metres before and behind a place on the way whose directions are compared, radians from which on that is a turn, and from which on somebody goes back. */
const ARM = 16, TURN = 0.62, BACK = 2.6;
/** Metres to a junction within which a bend is a turn: elsewhere the street only bends. And metres between two hints. */
const NEAR = 14, APART = 22;
/** Metres from the next street from which on a goal lies in the open, and how much longer a metre over open ground counts there. */
const OPEN = 25, GRASS = 4;
/** For whoever drives: how much longer a metre counts where they must not, and what turning round in the middle of a street costs, both so much that any other way comes first, and the turning before the wrong direction; metres that turning round at a junction costs; and metres that a street counts as further away which leads across. */
const BAN = 20_000, SPIN = 30_000, LOOP = 150, ACROSS = 8;

/** Which way to go somewhere: `at` metres after the start, into the street of that name. */
export interface Turn { at: number; way: 'left' | 'right' | 'back'; name: string }
/** `p`: x and z in turn, from the start to the goal. From its point `from` up to `to` it follows streets; before and after that it is a straight line over open ground. `ends`: metres from the start to each point. */
export interface Route { p: number[]; ends: number[]; from: number; to: number; length: number; turns: Turn[] }
interface Foot { a: number; b: number; x: number; z: number; d: number }
/** From one point to the next; `no`: nobody may drive there this way. */
interface Edge { to: number; long: number; name: string; no: boolean }
/** Where on a route somebody is: metres after the start, metres beside it, and the place on it. */
export interface Spot { at: number; off: number; x: number; z: number }

const round = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The nearest place of a line between two points: its share of the way, and how far that is. */
function onto(ax: number, az: number, bx: number, bz: number, x: number, z: number): [u: number, d: number] {
  const dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return [u, Math.hypot(ax + dx * u - x, az + dz * u - z)];
}

/** What promises the least is on top. */
function queue() {
  const heap: number[] = [], rank: number[] = [];
  return {
    push(n: number, r: number) { let i = heap.length; heap.push(n); rank.push(r); while (i) { const p = (i - 1) >> 1; if (rank[p] <= r) break; heap[i] = heap[p]; rank[i] = rank[p]; i = p; } heap[i] = n; rank[i] = r; },
    pop(): number { const top = heap[0], k = heap.pop()!, r = rank.pop()!, n = heap.length; if (n) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && rank[c + 1] < rank[c]) c++; if (rank[c] >= r) break; heap[i] = heap[c]; rank[i] = rank[c]; i = c; } heap[i] = k; rank[i] = r; } return top; },
    get size() { return heap.length; },
  };
}

/**
 * The streets and paths of the plan as a net: every point of their lines, joined where the end of one lies on another one. Lines that cross without an end
 * are bridges. Only what hangs together with most of the city counts. No borders here: a larger plan makes a larger net.
 * `rules` are those of the plan, `still` says where nobody drives.
 */
export class StreetNet {
  private readonly x: number[] = []; private readonly z: number[] = [];
  private readonly next: Edge[][] = [];
  /** two points each, and in which squares they lie */
  private lines: [a: number, b: number, /** somebody may drive there, one way at least */ road: boolean][] = []; private readonly squares = new Map<string, number[]>();

  private readonly job: Generator<void>;
  constructor(streets: Plan['streets'], rules = '', still: (x: number, z: number) => boolean = () => false) { this.job = this.build(streets, rules, still); }
  /** Ties the net for so many milliseconds: a whole city would be felt in one picture. Says whether it is done. */
  work(ms: number): boolean { const end = performance.now() + ms; while (!this.job.next().done) if (performance.now() >= end) return false; return true; }

  private *build(streets: Plan['streets'], rules: string, still: (x: number, z: number) => boolean): Generator<void> {
    let piece = 0; const all: { name: string; ids: number[]; rule: string }[] = [], add = (x: number, z: number) => { this.next.push([]); this.z.push(z); return this.x.push(x) - 1; };
    for (const [name, lines] of Object.entries(streets)) for (const l of lines) { const rule = rules[piece++] ?? 'B'; if (l.length > 3) { const ids: number[] = []; for (let i = 0; i < l.length; i += 2) ids.push(add(l[i], l[i + 1])); all.push({ name, ids, rule }); } }
    const own: { street: number; i: number }[] = [], cuts = new Map<number, { u: number; id: number }[]>(), cut = (k: number, u: number, id: number) => { const l = cuts.get(k); if (l) l.push({ u, id }); else cuts.set(k, [{ u, id }]); }, spurs: [number, number, string, string][] = [];
    all.forEach(({ ids }, street) => { for (let i = 1; i < ids.length; i++) { own.push({ street, i }); this.lines.push([ids[i - 1], ids[i], true]); } });
    yield* this.index(); let n = 0;
    // an end that lies on another street makes a point there
    for (let street = 0; street < all.length; street++) { if (++n % 64 === 0) yield; const { ids, name, rule } = all[street]; for (const id of [ids[0], ids[ids.length - 1]]) {
      const { x, z } = this; let met = false, least = GAP, k0 = -1, u0 = 0;
      for (const k of this.around(x[id], z[id], GAP)) {
        const [a, b] = this.lines[k]; if (a === id || b === id) continue;
        const [u, d] = onto(x[a], z[a], x[b], z[b], x[id], z[id]);
        if (d < JOINT) { met = true; cut(k, u, id); } else if (d < least && own[k].street !== street) { least = d; k0 = k; u0 = u; }
      }
      // the street itself stays straight there, a short piece leads over to it
      if (!met && k0 >= 0) { const [a, b] = this.lines[k0], id2 = add(x[a] + (x[b] - x[a]) * u0, z[a] + (z[b] - z[a]) * u0); cut(k0, u0, id2); spurs.push([id, id2, name, rule]); }
    } }
    yield; this.lines = [];
    const join = (a: number, b: number, name: string, rule: string) => {
      const { x, z } = this, dx = x[b] - x[a], dz = z[b] - z[a], long = Math.hypot(dx, dz), n = Math.ceil(long / 10); let shut = rule === 'F';
      for (let i = 0; i <= n && !shut; i++) shut = still(x[a] + (dx * i) / (n || 1), z[a] + (dz * i) / (n || 1));
      // what is so short lies within a junction
      this.next[a].push({ to: b, long, name, no: long > JOINT && (shut || rule === 'G') }); this.next[b].push({ to: a, long, name, no: long > JOINT && (shut || rule === 'R') }); this.lines.push([a, b, !shut]);
    };
    for (const [k, { street, i }] of own.entries()) {
      if (k % 32 === 31) yield; const { name, ids, rule } = all[street], stops = [ids[i - 1], ...(cuts.get(k) ?? []).sort((a, b) => a.u - b.u).map((c) => c.id), ids[i]];
      for (let n = 1; n < stops.length; n++) if (stops[n - 1] !== stops[n]) join(stops[n - 1], stops[n], name, rule);
    }
    for (const [a, b, name, rule] of spurs) join(a, b, name, rule);
    yield;
    // a path that hangs together with nothing leads nowhere
    const part = new Int32Array(this.x.length).fill(-1), size: number[] = [];
    for (let s = 0; s < part.length; s++) if (part[s] < 0) { const heap = [s]; let sum = 0; part[s] = size.length; while (heap.length) for (const e of this.next[heap.pop()!]) { sum += e.long; if (part[e.to] < 0) { part[e.to] = size.length; heap.push(e.to); } } size.push(sum); }
    const most = size.indexOf(Math.max(...size)); this.lines = this.lines.filter(([a]) => part[a] === most); yield* this.index();
  }

  private *index(): Generator<void> {
    this.squares.clear();
    for (let k = 0; k < this.lines.length; k++) {
      if (k % 512 === 511) yield; const [a, b] = this.lines[k];
      const { x, z } = this, i1 = Math.floor(Math.max(x[a], x[b]) / CELL), j1 = Math.floor(Math.max(z[a], z[b]) / CELL);
      for (let i = Math.floor(Math.min(x[a], x[b]) / CELL); i <= i1; i++) for (let j = Math.floor(Math.min(z[a], z[b]) / CELL); j <= j1; j++) { const l = this.squares.get(`${i},${j}`); if (l) l.push(k); else this.squares.set(`${i},${j}`, [k]); }
    }
  }
  /** Every line that may come so close to a place. */
  private around(x: number, z: number, r: number): Set<number> {
    const out = new Set<number>(), i1 = Math.floor((x + r) / CELL), j1 = Math.floor((z + r) / CELL);
    for (let i = Math.floor((x - r) / CELL); i <= i1; i++) for (let j = Math.floor((z - r) / CELL); j <= j1; j++) for (const k of this.squares.get(`${i},${j}`) ?? []) out.add(k);
    return out;
  }
  /** The place on every one of these lines that is nearest to somewhere. */
  private feet(lines: Iterable<number>, x: number, z: number): Foot[] { return Array.from(lines, (k) => { const [a, b] = this.lines[k], [u, d] = onto(this.x[a], this.z[a], this.x[b], this.z[b], x, z); return { a, b, d, x: this.x[a] + (this.x[b] - this.x[a]) * u, z: this.z[a] + (this.z[b] - this.z[a]) * u }; }); }
  private nearest(x: number, z: number, driven = false, heading?: number): Foot | null {
    const { lines } = this, sx = Math.sin(heading ?? 0), sz = Math.cos(heading ?? 0), cost = (f: Foot) => { if (heading === undefined) return f.d; const dx = this.x[f.b] - this.x[f.a], dz = this.z[f.b] - this.z[f.a]; return f.d + ACROSS * (1 - Math.abs(dx * sx + dz * sz) / (Math.hypot(dx, dz) || 1)); };
    for (const r of [CELL, CELL * 4, Infinity]) { const n = this.feet(this.driven(r < Infinity ? this.around(x, z, r) : lines.keys(), driven), x, z).reduce<Foot | null>((m, f) => (!m || cost(f) < cost(m) ? f : m), null); if (n && n.d <= r) return n; }
    return null;
  }
  private driven(lines: Iterable<number>, only: boolean): Iterable<number> { return only ? [...lines].filter((k) => this.lines[k][2]) : lines; }

  /** The shortest way over the streets. Where that would be longer than the open ground to them it is a straight line. */
  route(x: number, z: number, tx: number, tz: number): Route {
    this.work(Infinity);
    const s = this.nearest(x, z), t = this.nearest(tx, tz), straight = Math.hypot(tx - x, tz - z);
    if (!s || !t || straight <= s.d + t.d) return finish([x, z, tx, tz], [], 0, 0, () => false);
    // in the middle of a park or a square one may leave the streets on any side of it
    const doors = t.d > OPEN ? this.feet(this.around(tx, tz, t.d * 1.6), tx, tz).filter((f) => f.d <= t.d * 1.6) : [t];
    const { next } = this, away = (n: number, f: { x: number; z: number }) => Math.hypot(this.x[n] - f.x, this.z[n] - f.z), far = (n: number) => away(n, { x: tx, z: tz }), best = new Map<number, number>(), from = new Map<number, { n: number; name: string }>(), done = new Set<number>();
    const open = queue();
    for (const n of [s.a, s.b]) { const g = away(n, s); best.set(n, g); open.push(n, g + far(n)); }
    const named = (a: number, b: number) => next[a].find((e) => e.to === b)?.name ?? '';
    // on the same piece of a street there is nothing to look for
    let end = -1, least = Infinity, door = t;
    for (const f of doors) { const c = Math.hypot(s.x - f.x, s.z - f.z) + f.d * GRASS; if (f.a === s.a && f.b === s.b && c < least) { least = c; door = f; } }
    while (open.size) {
      const n = open.pop(); if (done.has(n)) continue; done.add(n);
      const g = best.get(n)!; if (g + far(n) >= least) break;
      for (const f of doors) if (n === f.a || n === f.b) { const c = g + away(n, f) + f.d * GRASS; if (c < least) { least = c; end = n; door = f; } }
      for (const e of next[n]) if (g + e.long < (best.get(e.to) ?? Infinity)) { best.set(e.to, g + e.long); from.set(e.to, { n, name: e.name }); open.push(e.to, g + e.long + far(e.to)); }
    }
    const p = [door.x, door.z], names = [named(door.a, door.b)], crossing = [false];
    for (let n = end; n >= 0;) { p.unshift(this.x[n], this.z[n]); const back = from.get(n); names.unshift(back?.name ?? named(s.a, s.b)); crossing.unshift(new Set(next[n].map((e) => e.to)).size > 2); n = back?.n ?? -1; }
    p.unshift(s.x, s.z); crossing.unshift(false);
    return finish([x, z, ...p, tx, tz], names, 1, p.length / 2, (i) => crossing[i - 1] ?? false);
  }

  /**
   * The same for somebody who drives and looks to `heading`: nowhere against a one-way street, not over paths and places of silence, and turning round only at a
   * junction. What breaks these rules counts so much that it is only done where nothing else leads there. It stops now and then, for the next picture.
   */
  *drive(x: number, z: number, tx: number, tz: number, heading: number): Generator<void, Route> {
    this.work(Infinity);
    const s = this.nearest(x, z, true, heading), t = this.nearest(tx, tz, true), straight = Math.hypot(tx - x, tz - z);
    if (!s || !t || straight <= s.d + t.d) return finish([x, z, tx, tz], [], 0, 0, () => false);
    const doors = t.d > OPEN ? this.feet(this.driven(this.around(tx, tz, t.d * 1.6), true), tx, tz).filter((f) => f.d <= t.d * 1.6) : [t];
    const { next } = this, away = (n: number, f: { x: number; z: number }) => Math.hypot(this.x[n] - f.x, this.z[n] - f.z), long = (d: number, e: Edge) => d * (e.no ? BAN : 1), roads = (n: number) => new Set(next[n].filter((e) => !e.no || next[e.to].some((b) => b.to === n && !b.no)).map((e) => e.to)).size;
    // each step is a piece of a street that has been driven: where one comes from says where one may go on
    const steps: { e: Edge; n: number; g: number; from: number }[] = [], best = new Map<Edge, number>(), done = new Set<Edge>(), open = queue(), step = (e: Edge, n: number, g: number, from: number) => { if (g < (best.get(e) ?? Infinity)) { best.set(e, g); open.push(steps.push({ e, n, g, from }) - 1, g + away(e.to, { x: tx, z: tz })); } };
    const gates = new Map<number, Foot[]>(); for (const f of doors) for (const n of [f.a, f.b]) gates.set(n, [...gates.get(n) ?? [], f]);
    let last = -1, end: Edge | null = null, least = Infinity, door = t;
    for (const [n, to] of [[s.a, s.b], [s.b, s.a]]) {
      const e = next[n].find((q) => q.to === to)!, dx = this.x[to] - this.x[n], dz = this.z[to] - this.z[n], l = Math.hypot(dx, dz) || 1, g = (dx * Math.sin(heading) + dz * Math.cos(heading)) / l < -0.5 ? SPIN : 0;
      for (const f of doors) if ((f.a === n && f.b === to || f.a === to && f.b === n) && (f.x - s.x) * dx + (f.z - s.z) * dz >= 0) { const c = g + long(Math.hypot(f.x - s.x, f.z - s.z), e) + f.d * GRASS; if (c < least) { least = c; end = e; door = f; } }
      step(e, n, g + long(away(to, s), e), -1);
    }
    for (let count = 1; open.size; count++) {
      if (count % 100 === 0) yield;
      const k = open.pop(), { e: was, n: back, g } = steps[k]; if (done.has(was)) continue; done.add(was);
      const n = was.to; if (g + away(n, { x: tx, z: tz }) >= least) break;
      const at = gates.get(n);
      for (const e of next[n]) {
        const c = g + (e.to === back ? (roads(n) > 2 ? LOOP : SPIN) : 0);
        if (at) for (const f of at) if (f.a === e.to || f.b === e.to) { const all = c + long(away(n, f), e) + f.d * GRASS; if (all < least) { least = all; last = k; end = e; door = f; } }
        step(e, n, c + long(e.long, e), k);
      }
    }
    const p = [door.x, door.z], names = [end?.name ?? ''], crossing = [false];
    for (let k = last, to = end?.to; k >= 0; k = steps[k].from) { const { e, n } = steps[k]; p.unshift(this.x[e.to], this.z[e.to]); names.unshift(e.name); crossing.unshift(to === n || new Set(next[e.to].map((q) => q.to)).size > 2); to = e.to; }
    p.unshift(s.x, s.z); crossing.unshift(false);
    return finish([x, z, ...p, tx, tz], names, 1, p.length / 2, (i) => crossing[i - 1] ?? false);
  }
}

/** Measures a line and finds out where one turns. `names[i]` is the street between its points i + 1 and i + 2. */
function finish(p: number[], names: readonly string[], from: number, to: number, crossing: (i: number) => boolean): Route {
  const ends = [0]; for (let i = 2; i < p.length; i += 2) ends.push(ends[ends.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]));
  const r: Route = { p, ends, from, to, length: ends[ends.length - 1], turns: [] }, first = ends[from], last = ends[to], found: { at: number; by: number }[] = [];
  const junctions = ends.filter((_, i) => crossing(i));
  for (let i = from + 1; i < to; i++) {
    const at = ends[i]; if (!junctions.some((j) => Math.abs(j - at) < NEAR)) continue;
    const [ax, az] = pointAt(r, Math.max(first, at - ARM)), [bx, bz] = pointAt(r, Math.min(last, at + ARM)), x = p[i * 2], z = p[i * 2 + 1];
    if (Math.hypot(x - ax, z - az) < 2 || Math.hypot(bx - x, bz - z) < 2) continue;
    // z grows to the south: whoever looks along +z has +x on the left
    const by = round(Math.atan2(bx - x, bz - z) - Math.atan2(x - ax, z - az)); if (Math.abs(by) > TURN) found.push({ at, by });
  }
  // a wide crossing has several points: the sharpest of them is the turn
  for (const f of found) if (!found.some((o) => o !== f && Math.abs(o.at - f.at) < APART && (Math.abs(o.by) > Math.abs(f.by) + 1e-6 || (Math.abs(o.by) > Math.abs(f.by) - 1e-6 && found.indexOf(o) < found.indexOf(f))))) {
    const i = ends.findIndex((e) => e > f.at + ARM * 0.7); r.turns.push({ at: f.at, way: Math.abs(f.by) > BACK ? 'back' : f.by > 0 ? 'left' : 'right', name: names[Math.min(names.length - 1, (i < 0 ? to : i) - from - 1)] ?? '' });
  }
  return r;
}

/** The place so many metres after the start, and the direction there. */
export function pointAt({ p, ends }: Pick<Route, 'p' | 'ends'>, at: number): [x: number, z: number, heading: number] {
  let i = 1; while (i < ends.length - 1 && ends[i] < at) i++;
  const long = ends[i] - ends[i - 1], u = long ? Math.max(0, Math.min(1, (at - ends[i - 1]) / long)) : 0, k = i * 2, dx = p[k] - p[k - 2], dz = p[k + 1] - p[k - 1];
  return [p[k - 2] + dx * u, p[k - 1] + dz * u, Math.atan2(dx, dz)];
}
/** Where on the route somebody is. A way that comes past the same place twice goes on where they were, at `was`. */
export function spotOn({ p, ends }: Route, x: number, z: number, was: number): Spot {
  let best: Spot = { at: 0, off: Infinity, x, z }, least = Infinity;
  for (let i = 1; i < ends.length; i++) {
    const k = i * 2, [u, off] = onto(p[k - 2], p[k - 1], p[k], p[k + 1], x, z), at = ends[i - 1] + (ends[i] - ends[i - 1]) * u, cost = off + Math.abs(at - was) * 0.1;
    if (cost < least) { least = cost; best = { at, off, x: p[k - 2] + (p[k] - p[k - 2]) * u, z: p[k - 1] + (p[k + 1] - p[k - 1]) * u }; }
  }
  return best;
}

/** Draws a route on a map whose pen counts in metres; `px` is a pixel of the screen. What has been walked is left out, and over open ground it is dashed. */
export function trace(c: CanvasRenderingContext2D, r: Route, px: number, at = 0) {
  const line = (a: number, b: number) => { if (b <= a) return; const [x, z] = pointAt(r, a); c.beginPath(); c.moveTo(x, z); r.ends.forEach((e, i) => { if (e > a && e < b) c.lineTo(r.p[i * 2], r.p[i * 2 + 1]); }); const [u, v] = pointAt(r, b); c.lineTo(u, v); c.stroke(); };
  const first = r.ends[r.from], last = r.ends[r.to];
  c.save(); c.lineJoin = c.lineCap = 'round';
  for (const [wide, style] of [[9, 'rgb(11 7 24 / 0.85)'], [5, ROUTE]] as const) {
    c.lineWidth = wide * px; c.strokeStyle = style; c.setLineDash([]); line(Math.max(at, first), last);
    c.lineWidth = wide * 0.7 * px; c.setLineDash([1 * px, 9 * px]); line(at, Math.min(first, r.length)); line(Math.max(at, last), r.length);
  }
  c.restore();
}
