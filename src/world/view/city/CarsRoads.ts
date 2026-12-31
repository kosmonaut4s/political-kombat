import { MEMORIAL } from '../../city/format';
import type { Plan } from '../../city/source';

/**
 * Finds out from the plan of the city where cars can fly: lanes on the real surface of the roads, and curves that join them at the crossings. Only
 * calculation, no pictures, so that it can be tested against the data.
 */
export interface Track {
  /** x and z in turn, every `step` metres */
  p: Float32Array; step: number; length: number;
  /** metres per second that are allowed at each of these points */
  v: Float32Array;
  /** where it goes on; none where the area ends */
  next: number[];
  /** the crossing it leads over, -1 for a lane */
  node: number;
  /** curves over the same crossing that come too close to this one, and after how many metres on them a car is out of the way of this one again */
  foes: number[]; past: number[];
  /** direction in which it is entered: 0 along x, 1 along z, as with the traffic lights; and how far it turns, to the right above 0 */
  axis: 0 | 1; turn: number;
  /** 0 is the lane beside the middle of the street */
  rank: number;
  /** wide enough for a bus */
  big: boolean;
  /** begins at the border of the area */
  entry: boolean;
  /** something stands in the way: only for those who have no other */
  shut: boolean;
  /** the lane next to it that trees or lamps push so close that both only have room for one car, or -1, and at which of the points that is so */
  beside: number; tight: Uint8Array;
}
/** `net`: which points of which track lie in every square of 16 metres, as track * 4096 + point */
export interface Roads { tracks: Track[]; entries: number[]; nodes: { x: number; z: number }[]; net: Map<number, number[]> }

/** Metres per cell of the picture of the roads, between two places at which a street is measured, and between two points of a lane. */
const CELL = 1, GAP = 4, STEP = 2;
/** Metres a car keeps from the middle of a road without a strip, and between two lanes. */
const OFF = 1.95, LANE = 3.3;
/** Fastest, slowest, and what a bend may push to the side (m/s²). */
const FAST = 15.5, SLOW = 4.2, PUSH = 3.4, BRAKE = 3;
const NONE = 0, ROAD = 1, WALK = 2, HOUSE = 3;
/** Metres around the memorial in which nobody drives; and the Gate with Pariser Platz, which belong to those who walk. */
export const KEEP = 60;
const GATE = { x0: -102, z0: 215, x1: 60, z1: 370 };
/** What the survey has no line of its own for, x and z in turn: the road past the Chancellery, */
const EXTRA = [[-452, -215, -451, -190, -455, -140, -456, -90, -454, -65],
  // and the mouth of Rahel-Hirsch-Straße, the way along the forecourt of the Hauptbahnhof: in the survey just too long to belong to the crossing, so it is given in two halves
  [-723, -381.9, -713, -391.2], [-713, -391.2, -702.8, -400.5]];
export const toMemorial = (x: number, z: number): number => Math.hypot(Math.max(MEMORIAL.x0 - x, 0, x - MEMORIAL.x1), Math.max(MEMORIAL.z0 - z, 0, z - MEMORIAL.z1));
export const closed = (x: number, z: number) => toMemorial(x, z) < KEEP + 4 || (x > GATE.x0 && x < GATE.x1 && z > GATE.z0 && z < GATE.z1);

/** Side streets whose trees and lamps leave no room for anything that flies. */
const NARROW = /^(Vox|Eichhorn|Joseph-von-Eich|Sigismund|Matth|Varian|Hitzig)/;

/** shortcut: the lanes found here have too few ways out of this roundabout, driven one way it fills up for good. Take it out once `survey` finds all of them. */
const RING = /^Großer Stern/;

/** What lies where, from the outlines of the plan. */
class Picture {
  readonly x0: number; readonly z0: number; readonly w: number; readonly h: number; readonly a: Uint8Array;
  constructor({ x0, z0, x1, z1 }: Plan['area']) { this.x0 = x0 - 40; this.z0 = z0 - 40; this.w = (x1 - x0 + 80) / CELL; this.h = (z1 - z0 + 80) / CELL; this.a = new Uint8Array(this.w * this.h); }
  at(x: number, z: number): number { const i = Math.floor((x - this.x0) / CELL), j = Math.floor((z - this.z0) / CELL); return i < 0 || j < 0 || i >= this.w || j >= this.h ? NONE : this.a[j * this.w + i]; }
  *fill({ a: { pts, rings, shapes } }: Plan, [from, to]: readonly [number, number], value: number): Generator<void, void> {
    const { a, w, h } = this, rows: number[][] = Array.from({ length: h }, () => []);
    for (let s = from; s < to; s++) {
      let top = h, bottom = -1;
      for (let r = s ? shapes[s - 1] : 0; r < shapes[s]; r++) for (let i = r ? rings[r - 1] : 0, end = rings[r], k = end - 1; i < end; k = i++) {
        const ax = (pts[k * 2] / 10 - this.x0) / CELL, az = (pts[k * 2 + 1] / 10 - this.z0) / CELL, bx = (pts[i * 2] / 10 - this.x0) / CELL, bz = (pts[i * 2 + 1] / 10 - this.z0) / CELL;
        const j0 = Math.max(0, Math.ceil(Math.min(az, bz) - 0.5)), j1 = Math.min(h - 1, Math.ceil(Math.max(az, bz) - 0.5) - 1);
        for (let j = j0; j <= j1; j++) rows[j].push(ax + ((j + 0.5 - az) / (bz - az)) * (bx - ax));
        if (j0 <= j1) { top = Math.min(top, j0); bottom = Math.max(bottom, j1); }
      }
      for (let j = top; j <= bottom; j++) {
        const cut = rows[j].sort((p, q) => p - q);
        for (let c = 0; c + 1 < cut.length; c += 2) { const i0 = Math.max(0, Math.ceil(cut[c] - 0.5)), i1 = Math.min(w, Math.ceil(cut[c + 1] - 0.5)); if (i1 > i0) a.fill(value, j * w + i0, j * w + i1); }
        cut.length = 0;
      }
      if (s % 25 === 0) yield;
    }
  }
}

/** A street between two crossings: places every few metres, x and z in turn. An end at the border of the area belongs to no crossing. */
interface Street { /** whether one may drive along the line, and against it */ on: boolean; off: boolean; p: number[]; a: number; b: number; from: boolean; to: boolean }
const size = (p: readonly number[]) => { let l = 0; for (let i = 2; i < p.length; i += 2) l += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return l; };
const back = (p: readonly number[]) => { const o: number[] = []; for (let i = p.length - 2; i >= 0; i -= 2) o.push(p[i], p[i + 1]); return o; };
/** The same line with points at equal distances of about `step`. */
function even(p: readonly number[], step: number): number[] {
  const l = size(p), n = Math.max(1, Math.round(l / step)), o = [p[0], p[1]];
  for (let k = 1, i = 2, at = 0; k < n; k++) {
    const want = (l * k) / n; let d = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]);
    while (at + d < want && i + 2 < p.length) { at += d; i += 2; d = Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); }
    const t = d ? (want - at) / d : 0; o.push(p[i - 2] + (p[i] - p[i - 2]) * t, p[i - 1] + (p[i + 1] - p[i - 1]) * t);
  }
  o.push(p[p.length - 2], p[p.length - 1]);
  return o;
}
/** Rounds the corners of a line and leaves its ends where they are. */
function soften(p: number[], times: number): number[] {
  for (let n = 0; n < times; n++) { let ax = p[0], az = p[1]; for (let i = 2; i < p.length - 2; i += 2) { const x = p[i], z = p[i + 1]; p[i] = (ax + 2 * x + p[i + 2]) / 4; p[i + 1] = (az + 2 * z + p[i + 3]) / 4; ax = x; az = z; } }
  return p;
}
/** Direction of a line at one of its points, from its neighbours `n` points away. */
function heading(p: ArrayLike<number>, i: number, n: number): [number, number] {
  const a = Math.max(0, i - n) * 2, b = Math.min(p.length / 2 - 1, i + n) * 2, x = p[b] - p[a], z = p[b + 1] - p[a + 1], l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
}
const middle = (list: number[]) => list.slice().sort((a, b) => a - b)[list.length >> 1];

/** The pieces of all streets that somebody can drive on, cut off at the border of the area. */
function pieces({ streets, rules, area: { x0, z0, x1, z1 } }: Plan): Street[] {
  let piece = 0; const out: Street[] = [], inside = (x: number, z: number) => x > x0 + 1 && x < x1 - 1 && z > z0 + 1 && z < z1 - 1;
  for (const [name, lines] of [...Object.entries(streets), ['', EXTRA] as const]) for (const line of lines) {
    const told = name ? rules[piece++] ?? 'B' : 'B', rule = told !== 'F' && RING.test(name) ? 'B' : told; if (rule === 'F' || NARROW.test(name)) continue;
    const p = even(line, 1); let run: number[] = [], from = false;
    const done = (to: boolean) => { if (size(run) > 3) out.push({ on: rule !== 'G', off: rule !== 'R', p: run, a: -1, b: -1, from, to }); run = []; };
    for (let i = 0; i < p.length; i += 2) { if (inside(p[i], p[i + 1])) { if (!run.length) from = i > 0; run.push(p[i], p[i + 1]); } else if (run.length) done(true); }
    done(false);
  }
  return out;
}

/** Parts of the road to the right of a line: from and to in metres, one pair for every place; NaN where there is none. */
function measure(map: Picture, p: readonly number[]): { lo: number[]; hi: number[]; strip: boolean[] } {
  const n = p.length / 2, lo: number[] = [], hi: number[] = [], strip: boolean[] = [], REACH = 32;
  for (let i = 0; i < n; i++) {
    const [dx, dz] = heading(p, i, 2), x = p[i * 2], z = p[i * 2 + 1], runs: [number, number][] = [];
    for (let u = -REACH; u <= REACH; u += 0.5) if (map.at(x - dz * u, z + dx * u) === ROAD) { const last = runs.at(-1); if (last && u - last[1] <= 1.3) last[1] = u + 0.25; else runs.push([u - 0.25, u + 0.25]); }
    const wide = runs.filter(([a, b]) => b - a > 2.8), here = wide.find(([a, b]) => a <= 0.5 && b >= -0.5), split = here ? (here[1] < 2.6 ? wide.some(([a]) => a > here[1]) : here[0] > -2.6 && wide.some(([, b]) => b < here[0] && b > here[0] - 14)) : true;
    const best = split ? wide.filter(([a, b]) => a + b > 0 && a < 20).sort((r, s) => Math.min(s[1] - s[0], 12) - s[0] * 0.4 - (Math.min(r[1] - r[0], 12) - r[0] * 0.4))[0] : here;
    // where the line lies too close to one side the middle of the road is the middle
    const from = best && !split ? (Math.min(-best[0], best[1]) < 2.9 ? (best[0] + best[1]) / 2 : 0) : best?.[0];
    lo.push(from ?? NaN); hi.push(best ? best[1] : NaN); strip.push(split);
  }
  return { lo, hi, strip };
}

/** Lanes for one direction of a street, whose places run that way. */
function lanes(map: Picture, p: readonly number[], first: boolean, last: boolean): { p: number[]; rank: number; wide: number }[] {
  const n = p.length / 2, { lo, hi, strip } = measure(map, p), ok = lo.map((_, i) => i).filter((i) => !Number.isNaN(lo[i]) && hi[i] - lo[i] > 2.6), inner = ok.filter((i) => i * GAP > 14 && (n - 1 - i) * GAP > 14), use = inner.length > 3 ? inner : ok;
  if (use.length < Math.max(2, (inner.length > 3 ? n - 7 : n) * 0.45)) return [];
  const wide = use.map((i) => hi[i] - lo[i]).sort((a, b) => a - b), usual = middle(wide), tight = wide[Math.floor(wide.length * 0.1)], from = middle(use.map((i) => lo[i])), apart = use.filter((i) => strip[i]).length > use.length / 2, fits = (n: number) => usual >= (apart ? 3.1 * n : 5 * n - 1.4) && tight >= (apart ? 2.8 * n : 2.8 * n + 0.4), count = fits(3) ? 3 : fits(2) ? 2 : 1;
  // some houses span a street, and in the survey they reach down to the ground
  if (usual < 2.9 || blocked(map, p)) return [];
  // near a crossing the road opens to the sides: the lane ends where it is still as wide as everywhere
  const plain = (i: number) => !Number.isNaN(lo[i]) && Math.abs(lo[i] - from) < 2.5 && hi[i] - lo[i] < usual + 3 && hi[i] - lo[i] > usual * 0.6, most = Math.floor(Math.min(n * 0.4, 44 / GAP));
  let a = 0, b = n - 1;
  if (!first) { a = 1; while (a < most && !(plain(a) && plain(a + 1))) a++; }
  if (!last) { b = n - 2; while (n - 1 - b < most && !(plain(b) && plain(b - 1))) b--; }
  if ((b - a) * GAP < 10) return [];
  const made = Array.from({ length: count }, (_, rank) => {
    const want = lo.map((l, i) => { const w = hi[i] - l; return Number.isNaN(l) || w < 2.6 ? NaN : apart ? l + w / 2 + (rank - (count - 1) / 2) * Math.min(LANE, w / count) : l + Math.max(Math.min(OFF, w / 2), Math.min(OFF + rank * LANE, w - 1.5)); });
    // a measured place counts as much as its neighbours: bays, islands and gaps in the survey must not make anybody swerve
    const calm = want.map((_, i) => { const near: number[] = []; for (let k = Math.max(0, i - 5); k <= Math.min(n - 1, i + 5); k++) if (!Number.isNaN(want[k]) && (k >= a - 1 && k <= b + 1)) near.push(want[k]); return near.length ? middle(near) : NaN; });
    for (let i = 1; i < n; i++) if (Number.isNaN(calm[i])) calm[i] = calm[i - 1];
    for (let i = n - 2; i >= 0; i--) if (Number.isNaN(calm[i])) calm[i] = calm[i + 1];
    for (let k = 0; k < 14; k++) for (let i = 1, was = calm[0]; i < n - 1; i++) { const v = calm[i]; calm[i] = (was + 2 * v + calm[i + 1]) / 4; was = v; }
    const o: number[] = [];
    for (let i = a; i <= b; i++) { const [dx, dz] = heading(p, i, 2); o.push(p[i * 2] - dz * calm[i], p[i * 2 + 1] + dx * calm[i]); }
    return { p: soften(even(o, STEP), 6), rank, wide: usual };
  });
  // on a short street everything that could be measured may lie where the crossings are
  return made.some((l) => Number.isNaN(l.p[0]) || blocked(map, l.p)) ? [] : made;
}
const blocked = (map: Picture, p: readonly number[]) => { const q = even(p, 1); for (let i = 0; i < q.length; i += 2) if (map.at(q[i], q[i + 1]) === HOUSE) return true; return false; };

/** How fast one may go at every point of a line, with time to brake before what comes. */
function pace(p: ArrayLike<number>, step: number, top: number): Float32Array {
  const n = p.length / 2, v = new Float32Array(n), r = Math.max(1, Math.round(3 / step));
  for (let i = 0; i < n; i++) { const [ax, az] = heading(p, Math.max(0, i - r), r), [bx, bz] = heading(p, Math.min(n - 1, i + r), r), bend = Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz)) / (2 * r * step); v[i] = Math.max(SLOW, Math.min(top, Math.sqrt(PUSH / Math.max(bend, 1e-4)))); }
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * BRAKE * step));
  return v;
}

/** Everything one after the other. It stops now and then, so that whoever calls it can do a little of it in every picture. */
export function* survey(plan: Plan): Generator<void, Roads> {
  const map = new Picture(plan.area);
  yield* map.fill(plan, plan.parts.road, ROAD); yield* map.fill(plan, plan.parts.walk, WALK); yield* map.fill(plan, plan.parts.house, HOUSE);

  // crossings are where pieces meet
  const nodes: { x: number; z: number }[] = [], node = (x: number, z: number) => { let k = nodes.findIndex((n) => Math.hypot(n.x - x, n.z - z) < 2); if (k < 0) k = nodes.push({ x, z }) - 1; return k; };
  let list = pieces(plan).filter(({ p }) => { for (let i = 0; i < p.length; i += 2) if (closed(p[i], p[i + 1])) return false; return true; });
  yield;
  const fit: Street[] = [];
  for (const s of list) { const e = even(s.p, GAP); if (size(s.p) < 26 || (lanes(map, e, s.from, s.to).length && lanes(map, back(e), s.to, s.from).length)) fit.push(s); yield; }
  list = fit;
  for (const s of list) { if (!s.from) s.a = node(s.p[0], s.p[1]); if (!s.to) s.b = node(s.p.at(-2)!, s.p.at(-1)!); }
  yield;
  const at = (k: number) => list.filter((s) => s.a === k || s.b === k), without = (...gone: Street[]) => { list = list.filter((s) => !gone.includes(s)); };
  for (let again = true; again;) {
    again = false;
    for (let k = 0; k < nodes.length; k++) {
      const l = at(k);
      // nobody drives into a dead end
      if (l.length === 1 || (l.length === 2 && l[0] !== l[1] && l.every((s) => s.a === s.b))) { without(l[0]); again = true; continue; }
      if (l.length !== 2 || l.some((s) => s.a === s.b)) continue;
      const [s, t] = l, p = s.b === k ? s.p : back(s.p), q = t.a === k ? t.p : back(t.p), e = heading(p, p.length / 2 - 1, 12), f = heading(q, 0, 12);
      if (e[0] * f[0] + e[1] * f[1] < 0.7) continue;
      without(s, t); const there = s.b === k, on = t.a === k; list.push({ on: (there ? s.on : s.off) && (on ? t.on : t.off), off: (there ? s.off : s.on) && (on ? t.off : t.on), p: [...p, ...q.slice(2)], a: s.b === k ? s.a : s.b, b: t.a === k ? t.b : t.a, from: s.b === k ? s.from : s.to, to: t.a === k ? t.to : t.from }); again = true;
    }
    yield;
  }
  // what lies close together is one crossing
  const same = nodes.map((_, k) => k), root = (k: number): number => (k < 0 || same[k] === k ? k : root(same[k]));
  for (const s of list) if (s.a >= 0 && s.b >= 0 && size(s.p) < 30) same[root(s.a)] = root(s.b);
  list = list.filter((s) => !(s.a >= 0 && root(s.a) === root(s.b) && size(s.p) < 60));

  const tracks: Track[] = [], ends = new Map<number, { into: number[][]; out: number[][] }>(), end = (k: number) => { const r = root(k); let e = ends.get(r); if (!e) ends.set(r, (e = { into: [], out: [] })); return e; }, street: number[] = [];
  const track = (line: number[], more: Pick<Track, 'node' | 'rank' | 'big' | 'entry'>, top: number): number => {
    const p = Float32Array.from(line), n = p.length / 2, [dx, dz] = heading(p, 0, 2), [ex, ez] = heading(p, n - 1, 1), length = size(line), step = length / (n - 1);
    return tracks.push({ p, step, length, v: pace(p, step, top), next: [], foes: [], past: [], axis: Math.abs(dx) > Math.abs(dz) ? 0 : 1, turn: Math.atan2(dx * ez - dz * ex, dx * ex + dz * ez), shut: false, beside: -1, tight: new Uint8Array(p.length / 2), ...more }) - 1;
  };
  for (const [id, s] of list.entries()) {
    const e = soften(even(s.p, GAP), 2);
    for (const [free, p, a, b, from, to] of [[s.on, e, s.a, s.b, s.from, s.to], [s.off, back(e), s.b, s.a, s.to, s.from]] as const) {
      if (!free) continue;
      const made = lanes(map, p, from, to).map((l) => { street.push(id); return track(l.p, { node: -1, rank: l.rank, big: l.wide > 4.4, entry: from }, l.wide > 8 ? FAST : l.wide > 5 ? 12.5 : 10); });
      if (!made.length) continue;
      if (a >= 0) end(a).out.push(made); if (b >= 0) end(b).into.push(made);
    }
    yield;
  }

  // curves over the crossings, from every lane into those that suit it
  const roads: Roads['nodes'] = [];
  for (const [r, { into, out }] of ends) {
    const id = roads.push(nodes[r]) - 1, here: number[] = [];
    for (const lanesIn of into) for (const [i, from] of lanesIn.entries()) {
      const f = tracks[from], n = f.p.length, [dx, dz] = heading(f.p, n / 2 - 1, 2), options: { to: number; line: number[]; turn: number; fit: number }[] = [];
      for (const lanesOut of out) {
        if (street[lanesOut[0]] === street[from]) continue;
        for (const [k, to] of lanesOut.entries()) {
          const t = tracks[to], [ex, ez] = heading(t.p, 0, 2), turn = Math.atan2(dx * ez - dz * ex, dx * ex + dz * ez), l = Math.hypot(t.p[0] - f.p[n - 2], t.p[1] - f.p[n - 1]);
          if (Math.abs(turn) > 2.5 || l > 90) continue;
          const [ax, az, bx, bz] = [f.p[n - 2], f.p[n - 1], t.p[0], t.p[1]], m = Math.max(4, Math.round(l)); let line: number[] = [], off = Infinity;
          // rounder or squarer, whichever stays more on the road
          for (const k of Math.abs(turn) > 0.6 ? [0.34 + 0.06 * Math.abs(turn), 0.55, 0.7] : [0.36]) {
            const h = l * k, o: number[] = []; let bad = 0;
            for (let j = 0; j <= m; j++) { const u = j / m, w = 1 - u, c0 = w * w * w, c1 = 3 * w * w * u, c2 = 3 * w * u * u, c3 = u * u * u, x = c0 * ax + c1 * (ax + dx * h) + c2 * (bx - ex * h) + c3 * bx, z = c0 * az + c1 * (az + dz * h) + c2 * (bz - ez * h) + c3 * bz, on = map.at(x, z); o.push(x, z); bad += on === ROAD ? 0 : on === HOUSE ? 99 : on === WALK ? 1 : 0.3; }
            if (bad < off - 1) { off = bad; line = o; }
          }
          if (off > m * 0.3) continue;
          // straight on one keeps the lane, to the right one goes from the outer one, to the left from the inner one; where the road gets wider there is a choice, and where it gets narrower two share a lane
          const n1 = lanesIn.length - 1, n2 = lanesOut.length - 1, right = turn > 0.6, a = right ? n1 - i : i, b = right ? n2 - k : k, miss = n1 > n2 ? Math.max(0, Math.abs(b - (a * n2) / n1) - 0.55) : a < n1 ? Math.abs(a - b) : Math.max(0, a - b);
          options.push({ to, line, turn, fit: miss + (Math.abs(turn) > 0.6 ? a * 4 : 0) });
        }
      }
      const good = options.filter((o) => o.fit === 0);
      // somebody who could go nowhere from this lane takes what comes next
      const least = Math.min(...options.map((o) => o.fit));
      for (const o of good.length ? good : options.filter((q) => q.fit === least)) {
        const t = tracks[o.to], c = track(even(o.line, 1), { node: id, rank: t.rank, big: f.big && t.big && !(Math.abs(o.turn) > 0.6 && size(o.line) < 13), entry: false }, FAST);
        f.next.push(c); tracks[c].next.push(o.to); here.push(c); street.push(-1);
      }
      yield;
    }
    for (const a of here) { yield; for (const b of here) if (a < b) {
      const s = tracks[a], t = tracks[b], x = s.p[0], z = s.p[1];
      if (Math.hypot(t.p[0] - x, t.p[1] - z) < 0.1) continue; // out of the same lane they follow one another
      let ps = -1, pt = -1;
      for (let i = 0; i < s.p.length; i += 4) for (let k = 0; k < t.p.length; k += 2) if ((s.p[i] - t.p[k]) ** 2 + (s.p[i + 1] - t.p[k + 1]) ** 2 < 2.5 ** 2) { ps = (i / 2 + 1) * s.step; pt = Math.max(pt, (k / 2 + 1) * t.step); }
      if (ps >= 0) { s.foes.push(b); s.past.push(pt); t.foes.push(a); t.past.push(ps); }
    } }
  }
  return trim(tracks, roads, plan.area);
}

/** Leaves out every lane from which one can get nowhere, or into which nobody comes, and numbers the rest anew. */
function trim(tracks: Track[], nodes: Roads['nodes'], { x0, z0, x1, z1 }: Plan['area']): Roads {
  // only at the border of the area may a lane simply end
  const border = ({ p }: Track) => { const x = p[p.length - 2], z = p[p.length - 1]; return Math.min(x - x0, x1 - x, z - z0, z1 - z) < 22; };
  const ends = tracks.map((t) => t.node < 0 && !t.next.length && border(t)), reaches = (big: boolean) => {
    const keep = tracks.map((t) => !big || t.big);
    for (let again = true; again;) {
      again = false;
      const come = new Set<number>(); tracks.forEach((t, i) => { if (keep[i]) for (const n of t.next) come.add(n); });
      tracks.forEach((t, i) => { if (keep[i] && ((!ends[i] && !t.next.some((n) => keep[n])) || (!t.entry && !come.has(i)))) { keep[i] = false; again = true; } });
    }
    return keep;
  };
  const keep = reaches(false), big = reaches(true), id = new Int32Array(tracks.length).fill(-1); let n = 0;
  tracks.forEach((_, i) => { if (keep[i]) id[i] = n++; });
  const out = tracks.flatMap((t, i) => (keep[i] ? [{ ...t, big: big[i], next: t.next.filter((k) => keep[k]).map((k) => id[k]), foes: t.foes.filter((k) => keep[k]).map((k) => id[k]), past: t.past.filter((_, k) => keep[t.foes[k]]) }] : []));
  const net: Roads['net'] = new Map();
  out.forEach((t, i) => { for (let k = 0; k < t.p.length; k += 2) { const c = square(t.p[k], t.p[k + 1]), l = net.get(c); if (l) l.push(i * 4096 + k / 2); else net.set(c, [i * 4096 + k / 2]); } });
  return { tracks: out, entries: out.flatMap((t, i) => (t.entry ? [i] : [])), nodes, net };
}
export const NET = 16, square = (x: number, z: number) => Math.floor((x + 2000) / NET) * 1000 + Math.floor((z + 2000) / NET);

/** Numbers for each thing that stands about: x, z, and how far the middle of a car and that of a bus have to keep away. */
export const POST = 4;
/** Metres before and behind a thing within which a lane swings out around it, and the most it does so, in a street and at a crossing. */
const SWING = 17, MOST = 1.75, WIDE = 3;
/** Metres between two lanes below which a bus does not fit beside a car, and points before that at which one gets in line. */
const TIGHT = 2.35, WARN = 12;
/**
 * Bends the lanes around what the plan does not know: trunks, crowns, lamps. Every point only moves at a right angle to its lane, by an amount that depends
 * on where it is, so that lanes and curves stay joined. To be done once for every piece of the city.
 */
export function avoid({ tracks, net }: Roads, posts: ArrayLike<number>): void {
  const near = Math.ceil(SWING / NET), each = (reach: number, fn: (t: Track, id: number, k: number, dx: number, dz: number, r: number) => void) => {
    const n = Math.min(near, Math.ceil(reach / NET));
    for (let o = 0; o < posts.length; o += POST) {
      const x = posts[o], z = posts[o + 1];
      for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { const l = net.get(square(x + a * NET, z + b * NET)); if (l) for (const code of l) {
        const id = code >> 12, k = code & 4095, t = tracks[id], dx = t.p[k * 2] - x, dz = t.p[k * 2 + 1] - z;
        if (dx * dx + dz * dz < reach * reach) fn(t, id, k, dx, dz, posts[o + (t.big ? 3 : 2)]);
      } }
    }
  };
  const moved = new Set<number>();
  // what gets out of the way of one thing may come too close to the next, so this is done twice
  for (let turn = 0; turn < 2; turn++) {
    const moves = new Map<number, Float32Array>();
    each(SWING, (t, id, k, dx, dz, r) => {
      const [hx, hz] = heading(t.p, k, 1), side = dz * hx - dx * hz, need = r - Math.abs(side);
      if (need <= 0) return;
      let m = moves.get(id); if (!m) moves.set(id, (m = new Float32Array(t.p.length)));
      const u = Math.max(0, (Math.abs(dx * hx + dz * hz) - 2.5) / (SWING - 2.5)), push = need * (1 - u * u * (3 - 2 * u)), i = k * 2 + (side < 0 ? 1 : 0);
      if (push > m[i]) m[i] = push;
    });
    for (const [id, m] of moves) {
      moved.add(id);
      const { p, node } = tracks[id], q = p.slice(), most = node < 0 ? MOST : WIDE;
      for (let i = 0; i < q.length; i += 2) { const [hx, hz] = heading(q, i / 2, 1), v = Math.max(-most, Math.min(most, m[i] - m[i + 1])); p[i] -= hz * v; p[i + 1] += hx * v; }
    }
  }
  // leaves on the glass are better than somebody who comes the other way through the glass
  for (const id of moved) {
    const t = tracks[id], l = t.p.length - 2; if (t.node >= 0 || t.rank) continue;
    for (const o of tracks) {
      const e = o.p.length - 2; if (o.node >= 0 || o.rank || Math.hypot(o.p[0] - t.p[l], o.p[1] - t.p[l + 1]) > 9 || Math.hypot(o.p[e] - t.p[0], o.p[e + 1] - t.p[1]) > 9) continue;
      for (let i = 0; i <= l; i += 2) {
        const j = Math.round(((l - i) * e) / l / 2) * 2, [hx, hz] = heading(t.p, i / 2, 1), v = (TIGHT - (o.p[j] - t.p[i]) * hz + (o.p[j + 1] - t.p[i + 1]) * hx) / 2; if (v <= 0) continue;
        t.p[i] -= hz * v; t.p[i + 1] += hx * v; o.p[j] += hz * v; o.p[j + 1] -= hx * v;
      }
    }
  }
  // the points of a curve were moved in other directions than those of the lanes beside it: join them again
  for (const { next, p } of tracks) for (const n of next) if (tracks[n].node >= 0) {
    const c = tracks[n].p, q = tracks[tracks[n].next[0]].p, l = c.length - 2, x0 = p[p.length - 2] - c[0], z0 = p[p.length - 1] - c[1], x1 = q[0] - c[l], z1 = q[1] - c[l + 1];
    if (x0 || z0 || x1 || z1) for (let i = 0; i <= l; i += 2) { c[i] += x0 + ((x1 - x0) * i) / l; c[i + 1] += z0 + ((z1 - z0) * i) / l; }
  }
  for (const id of moved) {
    const t = tracks[id], n = t.p.length / 2 - 1; if (t.node >= 0) continue;
    tracks.forEach((o, k) => {
      const m = o.p.length / 2 - 1; if (o.node >= 0 || Math.abs(o.rank - t.rank) !== 1 || Math.hypot(o.p[0] - t.p[0], o.p[1] - t.p[1]) > 7 || Math.hypot(o.p[m * 2] - t.p[n * 2], o.p[m * 2 + 1] - t.p[n * 2 + 1]) > 9) return;
      for (let i = 0; i <= n; i++) {
        const j = Math.round((i * m) / n), [hx, hz] = heading(t.p, i, 1); if (Math.abs((o.p[j * 2] - t.p[i * 2]) * hz - (o.p[j * 2 + 1] - t.p[i * 2 + 1]) * hx) >= TIGHT) continue;
        t.beside = k; o.beside = id; t.tight.fill(1, Math.max(0, i - WARN), i + 1); o.tight.fill(1, Math.max(0, j - WARN), j + 1);
      }
    });
  }
  each(12, (t, _id, _k, dx, dz, r) => { if (dx * dx + dz * dz < Math.max(0, r - 0.4) ** 2) t.shut = true; });
}
