import type { Solid } from '../core/chunk';
import { levelOf, PLATFORM, RAILS, SPINES } from './area';
import { LINES, type StationId } from './net';

/**
 * The trains below the city. There is no state: where every one of them is follows from the time alone, so everybody sees the same ones, and nobody has to send anything.
 * A train goes from the turning tunnel behind one end of its line to that behind the other one and back again; there it changes over to the other track.
 */
/** Seconds between two trains. The day of the game is a whole number of times as long, so nothing jumps when it begins anew. */
export const HEADWAY = 64;
/** Seconds of a day of the game, which is HOUR of the session. */
export const DAY = 56 * HEADWAY;
/** Metres: from the middle of one car to the next, half its length and width outside and inside, from its middle to where it is held by the rails, the height of the room in it, and where its doors are and half their width. */
export const CAR = { cars: 4, pitch: 16.7, long: 8.1, wide: 1.38, inner: 1.27, hold: 5.6, room: 2.2, doors: [-5.1, 0, 5.1], gap: 0.75, /** the wall of the driver in the first and the last car */ cab: 6.35, bench: 0.45 } as const;
/** Metres a second at most, metres a second squared, seconds in a station, and metres behind the last hall at which the middle of a train rests. */
const FAST = 26, PUSH = 1.4, REST = 105; export const STAY = 16;
/** Seconds: after it has come to a stand the doors begin to open, so long before it leaves they are shut, and so long it takes them. */
const OPENS = 0.8; export const SHUT = 1.6, SLIDE = 1.1, /** and so long before that one is warned */ CHIME = 2.2;

/** One car: its middle on the floor of the hall, and the direction in which the first car of its train lies, whichever way that goes. */
export interface Car { x: number; y: number; z: number; yaw: number }
export interface Train { line: string; k: number; /** 1: on its way back, with the last car ahead */ back: 0 | 1; /** metres a second */ v: number; /** the station it stands in */ at: StationId | null; next: StationId | null; to: StationId; /** seconds until it goes on, while it stands */ left: number; /** how far its doors are open, on the side of the platform: 1 is the left of the car */ open: number; side: 1 | -1; cars: Car[] }

/** The way of one direction, on its own rails: places, and metres from its beginning. */
interface Way { x: number[]; z: number[]; s: number[] }
interface Run { from: number; to: number; s: number; long: number; /** where it stops then */ stop: StationId | null }
interface Leg { way: Way; begin: number; runs: Run[] }
interface Plan { line: string; floor: number; legs: [Leg, Leg]; loop: number; count: number }

const smooth = (v: number) => { const t = Math.min(1, Math.max(0, v)); return t * t * t * (t * (t * 6 - 15) + 10); };
const lasts = (d: number) => (d > (FAST * FAST) / PUSH ? d / FAST + FAST / PUSH : 2 * Math.sqrt(d / PUSH));
/** Metres after `t` seconds of a run over `d` metres, and the speed then. */
function gone(d: number, t: number): [number, number] {
  const all = lasts(d), late = t > all / 2, u = late ? all - t : t, up = Math.min(FAST / PUSH, all / 2), m = u < up ? (PUSH * u * u) / 2 : (PUSH * up * up) / 2 + FAST * (u - up);
  return [late ? d - m : m, Math.min(u, up) * PUSH];
}

/** The rails to the right of the middle of a line. In the first tunnel, where a train has come in on those to the left, it changes over. */
function lay(at: readonly (readonly [number, number])[], halls: readonly number[], stops: readonly StationId[]): { way: Way; marks: { s: number; stop: StationId | null }[] } {
  const n = at.length, d = [0], way: Way = { x: [], z: [], s: [] }; for (let i = 1; i < n; i++) d.push(d[i - 1] + Math.hypot(at[i][0] - at[i - 1][0], at[i][1] - at[i - 1][1]));
  const dir = (i: number) => { const j = Math.max(0, Math.min(n - 2, i)), l = d[j + 1] - d[j]; return [(at[j + 1][0] - at[j][0]) / l, (at[j + 1][1] - at[j][1]) / l]; };
  const first = d[halls[0]], end = d[halls[halls.length - 1] + 1], wanted = [{ d: first - REST, stop: null as StationId | null }, ...halls.map((h, i) => ({ d: (d[h] + d[h + 1]) / 2, stop: stops[i] as StationId | null })), { d: end + REST, stop: null }], marks: { s: number; stop: StationId | null }[] = [];
  const all = [...d, ...wanted.map((w) => w.d)]; for (let m = first - 66; m < first - 8; m += 4) all.push(m); all.sort((a, b) => a - b);
  let k = 0;
  for (const m of all.filter((v, i) => !i || v - all[i - 1] > 1e-6)) {
    while (k < n - 2 && d[k + 1] <= m + 1e-6) k++;
    const [ux, uz] = dir(k), u = m - d[k], [wx, wz] = u < 1e-6 ? dir(k - 1) : [ux, uz], half = Math.sqrt((1 + ux * wx + uz * wz) / 2), side = (RAILS * (2 * smooth((m - first + 66) / 56) - 1)) / half, nx = -(uz + wz) / (2 * half), nz = (ux + wx) / (2 * half);
    const x = at[k][0] + ux * u + nx * side, z = at[k][1] + uz * u + nz * side, i = way.x.length; way.s.push(i ? way.s[i - 1] + Math.hypot(x - way.x[i - 1], z - way.z[i - 1]) : 0); way.x.push(x); way.z.push(z);
    const w = wanted.find((e) => Math.abs(e.d - m) < 1e-5); if (w) marks.push({ s: way.s[i], stop: w.stop });
  }
  return { way, marks };
}
function plan({ line, at, halls }: (typeof SPINES)[number]): Plan {
  const stops = LINES.find((l) => l.id === line)!.stops, n = at.length, legs = [lay(at, halls, stops), lay([...at].reverse(), halls.map((h) => n - 2 - h).reverse(), [...stops].reverse())];
  const runs = legs.map(({ marks }) => { let t = 0; return marks.slice(1).map(({ s, stop }, i): Run => { const long = s - marks[i].s, from = t, to = from + lasts(long); t = to + STAY; return { from, to, s: marks[i].s, long, stop }; }); });
  const last = runs.map((r) => r[r.length - 1].to), count = Math.ceil((last[0] + last[1] + 12) / HEADWAY), loop = count * HEADWAY, wait = (loop - last[0] - last[1]) / 2;
  return { line, floor: levelOf(line), loop, count, legs: [{ way: legs[0].way, begin: 0, runs: runs[0] }, { way: legs[1].way, begin: last[0] + wait, runs: runs[1] }] };
}
const PLANS: readonly Plan[] = SPINES.map(plan);
/** How many trains are on a line at the same time. */
export const countOf = (line: string): number => PLANS.find((p) => p.line === line)!.count;

const mod = (a: number, b: number) => ((a % b) + b) % b;
function place({ x, z, s }: Way, at: number): [number, number] {
  let lo = 0, hi = s.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (s[m] <= at) lo = m; else hi = m; }
  const u = (at - s[lo]) / (s[hi] - s[lo]); return [x[lo] + (x[hi] - x[lo]) * u, z[lo] + (z[hi] - z[lo]) * u];
}
/** The run a train is on or has just ended, and how long that has been going on. */
function phase(p: Plan, k: number, day: number): { back: 0 | 1; run: number; t: number } {
  const t = mod(day + k * HEADWAY, p.loop), back = t >= p.legs[1].begin ? 1 : 0, leg = p.legs[back], own = t - leg.begin; let run = leg.runs.length - 1; while (run && own < leg.runs[run].from) run--;
  return { back, run, t: own };
}
function build(p: Plan, k: number, { back, run, t }: ReturnType<typeof phase>): Train {
  const { way, runs } = p.legs[back], r = runs[run], [m, v] = t >= r.to ? [r.long, 0] : gone(r.long, t - r.from), stands = t >= r.to ? r.stop : null, ends = run < runs.length - 1 ? runs[run + 1].from : Infinity, left = stands ? ends - t : 0;
  const open = stands ? Math.min(1, Math.max(0, Math.min((t - r.to - OPENS) / SLIDE, (left - SHUT) / SLIDE))) : 0, dir = back ? -1 : 1, stops = LINES.find((l) => l.id === p.line)!.stops;
  const cars = Array.from({ length: CAR.cars }, (_, i): Car => { const s = r.s + m + ((CAR.cars - 1) / 2 - i) * CAR.pitch * dir, [ax, az] = place(way, s + CAR.hold), [bx, bz] = place(way, s - CAR.hold); return { x: (ax + bx) / 2, y: p.floor, z: (az + bz) / 2, yaw: Math.atan2((ax - bx) * dir, (az - bz) * dir) }; });
  return { line: p.line, k, back, v, at: stands, next: stands ? (runs[run + 1]?.stop ?? null) : r.stop, to: stops[back ? 0 : stops.length - 1], left, open, side: back ? -1 : 1, cars };
}
/** One train by its number, wherever it is. */
export function trainAt(line: string, k: number, day: number): Train { const p = PLANS.find((e) => e.line === line)!; return build(p, k, phase(p, k, day)); }
/** Every train that comes closer than `r` metres to a place. */
export function trainsNear(day: number, x: number, y: number, z: number, r: number): Train[] {
  const out: Train[] = [], reach = r + (CAR.cars * CAR.pitch) / 2;
  for (const p of PLANS) if (Math.abs(p.floor - y) < 8) for (let k = 0; k < p.count; k++) {
    const f = phase(p, k, day), { way, runs } = p.legs[f.back], q = runs[f.run], [px, pz] = place(way, q.s + (f.t >= q.to ? q.long : gone(q.long, f.t - q.from)[0]));
    if (Math.hypot(px - x, pz - z) < reach) out.push(build(p, k, f));
  }
  return out;
}
/** The number a train has once the day has begun anew: it is at the same place then. */
export const renumber = (line: string, k: number, days: number): number => mod(k + (days * DAY) / HEADWAY, countOf(line));
/** Seconds until the next train of a direction comes to a station; `back` as in Train. */
export function arrives(line: string, id: StationId, back: 0 | 1, day: number): number { const { legs } = PLANS.find((p) => p.line === line)!, leg = legs[back]; return mod(leg.begin + leg.runs.find((r) => r.stop === id)!.to - day, HEADWAY); }

/** The journeys of one direction: when the one with the number 0 begins, and how long after that it comes to each of its stops. The one with the number n begins n times HEADWAY later. */
export interface Journeys { readonly begin: number; readonly stops: readonly { readonly id: StationId; readonly at: number }[] }
export function journeysOf(line: string, back: 0 | 1): Journeys { const { begin, runs } = PLANS.find((p) => p.line === line)!.legs[back]; return { begin, stops: runs.flatMap((r) => (r.stop ? [{ id: r.stop, at: r.to }] : [])) }; }
/** The number of the train that makes a journey. */
export const trainOf = (line: string, n: number): number => mod(-n, countOf(line));

/** A place in the space of a car: to its left, and ahead. */
export function toCar(c: Car, x: number, z: number): [number, number] { const s = Math.sin(c.yaw), k = Math.cos(c.yaw), dx = x - c.x, dz = z - c.z; return [dx * k - dz * s, dx * s + dz * k]; }
export function fromCar(c: Car, left: number, ahead: number): [number, number] { const s = Math.sin(c.yaw), k = Math.cos(c.yaw); return [c.x + left * k + ahead * s, c.z - left * s + ahead * k]; }
/** The number of the car somebody is in; -1 when they are not in this train. */
export const within = (t: Train, x: number, y: number, z: number): number => t.cars.findIndex((c) => { const [l, a] = toCar(c, x, z), h = y - c.y - PLATFORM.high; return Math.abs(l) < CAR.inner && Math.abs(a) < CAR.long && h > -0.3 && h < CAR.room; });

/** Everything of a car that is in the way of somebody who is in it or beside it. */
export function carSolids(t: Train, i: number): Solid[] {
  const c = t.cars[i], { long: L, wide: W, inner: I, doors, gap, room, cab, bench } = CAR, low = c.y + PLATFORM.high, top = low + room, out: Solid[] = [];
  const box = (l0: number, l1: number, a0: number, a1: number, base: number, high: number) => out.push({ ring: [...fromCar(c, l0, a0), ...fromCar(c, l1, a0), ...fromCar(c, l1, a1), ...fromCar(c, l0, a1)], base, top: high });
  box(-W, W, -L, L, c.y + 0.2, low); box(-W, W, -L, L, top, top + 0.4);
  // the first car has its driver ahead, the last one behind
  const [a0, a1] = [i === CAR.cars - 1 ? -cab : -L + 0.1, i === 0 ? cab : L - 0.1]; box(-W, W, -L, a0, low, top); box(-W, W, a1, L, low, top);
  for (const s of [-1, 1]) {
    const wall = (from: number, to: number) => box(Math.min(s * I, s * W), Math.max(s * I, s * W), from, to, low, top), seat = (from: number, to: number) => { if (to - from > 1) box(Math.min(s * I, s * (I - bench)), Math.max(s * I, s * (I - bench)), from, to, low, low + 0.46); };
    let from: number = a0; for (const d of doors) { wall(from, d - gap); seat(from, d - gap - 0.1); from = d + gap; if (s !== t.side || t.open < 0.6) wall(d - gap, d + gap); }
    wall(from, a1); seat(from + 0.1, a1);
  }
  return out;
}
