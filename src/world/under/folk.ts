import { Rng } from '@/utils/random';
import { tr } from '@/i18n';
import { CAST, type Clip, MOVES } from '../people/cast';
import type { Person } from '../people/crowd';
import { party, type RoofGuest } from '../people/roofGuests';
import { BELOW } from '../people/remarks';
import { BENCH, FALL, FLIGHTS, hallOf, inRoom, levelOf, pillarsOf, PLATFORM, RAILS, type Room, RUN, STAIR } from './area';
import { clubGuests, inClub } from './club';
import { heightOn, middle, RIDE } from './escalator';
import { LINES } from './net';
import { CAR, DAY, fromCar, HEADWAY, journeysOf, trainOf, trainsNear, type Train } from './trains';

/**
 * The people below the city. As with the trains there is no state: everybody who makes a journey comes down the stairs, waits, gets in, rides, gets out and goes up again, and where
 * they are follows from the time alone. So everybody sees the same ones, and nobody has to send anything.
 */
/** Seconds: after a train has come to a stand the first one gets out, between one and the next at the same door, the longest that somebody waits, and how long everybody of a journey may be on their way before and after a stop. */
const OUT = 2, GAP = 0.75, WAIT = 38, EARLY = 125, LATE = 95;
/** At most so many get out and in through one door, and where the latter stand until it is their turn: along the platform from the door, and metres from the middle of it. */
const DOOR = 4, QUEUE = [[-1.05, 3.3], [1.05, 3.3], [-1.7, 3.15], [1.7, 3.2]] as const;
/** Metres from the middle of a platform at which they come and go between the benches and the columns, the space they give the player, and how close to a corner they cut it. */
const COMES = 0.98, GOES = 1.52, SPACE = 0.7, /* two who are nearer than this want the same seat; those back to back are not */ SAME = 0.3, CUT = 0.45;
/** Seconds in which somebody gets going or comes to a stand, turns, passes from one movement into the next, and sits down or gets up. */
const PACE = 0.5, TURN = 0.7, MIX = 0.35, DOWN = 0.95;
const SIT = 0.99, STAND = 0.98;

const WAITS: readonly Clip[] = ['text', 'idle', 'wait', 'look', 'phone', 'text', 'idle'], RIDES: readonly Clip[] = ['idle', 'text', 'idle', 'look', 'text'], SITS: readonly Clip[] = ['sittext', 'sit'];
/** A place: along, across towards the train, and up from the platform. */
type Place = readonly [a: number, e: number, up?: number];
/** Something somebody does. Places are those of a hall, or of their car: along it, and across with the platform on the side below zero. */
interface Act { from: number; to: number; /** null: in the car */ hall: Room | null; way?: Way; at: Place; /** which way they look when they are there, seen from the way along */ face: number; clips: readonly Clip[]; /** they stand on the moving stairs: how far they are from the middle of a step when they get on, and which end of the hall that is */ step?: { by: number; s: number } }
interface Way { points: readonly Place[]; far: number[]; pace: number; /** they are carried: all of it at the same pace */ even?: true }
/** Somebody who makes a journey. */
export interface Rides extends Person { /** a number that says who of CAST it is, however many of those there are */ who: number; car: number; /** 0 to 1: a weak device only shows those with little of it */ luck: number; acts: Act[]; /** the stops at which they get in and out */ a: number; b: number; /** towards the platform when they look across */ side: 1 | -1; sits: boolean }

const wayOf = (points: readonly Place[], pace: number): Way => { const far = [0]; for (let i = 1; i < points.length; i++) far.push(far[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])); return { points, far, pace }; };
const lasts = ({ far, pace, even }: Way) => far[far.length - 1] / pace + (even ? 0 : PACE);
/** Where on their way somebody gets on the moving stairs, and 0 where there are none. */
const boards = (points: readonly Place[]) => points.findIndex((p, i) => i > 0 && (p[2] ?? 0) !== (points[i - 1][2] ?? 0));
/** Seconds that a way takes, with the stairs in it. */
function takes(points: readonly Place[], pace: number): number { const i = boards(points); return i > 0 ? lasts(wayOf(points.slice(0, i), pace)) + RUN / RIDE + takes(points.slice(i), pace) : lasts(wayOf(points, pace)); }
/** Metres somebody has gone after so many seconds. */
function gone({ far, pace, even }: Way, t: number): number { const all = far[far.length - 1]; if (even) return Math.max(0, Math.min(all, t * pace)); const end = all / pace + PACE; return t <= 0 ? 0 : t >= end ? all : t < PACE ? Math.min(all, (pace * t * t) / (2 * PACE)) : t > end - PACE ? Math.max(0, all - (pace * (end - t) ** 2) / (2 * PACE)) : pace * (t - PACE / 2); }
function along({ points, far }: Way, d: number, out: [number, number, number]): void {
  let i = 1; while (i < points.length - 1 && far[i] < d) i++;
  const l = far[i] - far[i - 1], u = l ? Math.max(0, Math.min(1, (d - far[i - 1]) / l)) : 0, p = points[i - 1], q = points[i];
  out[0] = p[0] + (q[0] - p[0]) * u; out[1] = p[1] + (q[1] - p[1]) * u; out[2] = (p[2] ?? 0) + ((q[2] ?? 0) - (p[2] ?? 0)) * u;
}
const A: [number, number, number] = [0, 0, 0], B: [number, number, number] = [0, 0, 0];
const turned = (from: number, to: number, k: number) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * k;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };

/** Where the columns stand, along a platform. */
const COLUMNS = [...new Set(pillarsOf(hallOf(LINES[0].id, LINES[0].stops[0])).map(([a]) => a))];
/** The nearest way between two columns from a place on the platform. */
const between = (a: number) => { const c = COLUMNS.find((p) => Math.abs(p - a) < 0.9); return c === undefined ? a : c + (a < c ? -0.9 : 0.9); };
/** The middle of a car along the platform while it stands there; the first one is always ahead. */
const carAt = (i: number) => ((CAR.cars - 1) / 2 - i) * CAR.pitch;
/** Seats and places to stand in a car: along it, across, which door is next to it, and whether one sits. */
const PLACES = (car: number) => {
  const out: { a: number; e: number; door: number; sits: boolean }[] = [], [D0, D1, D2] = CAR.doors, G = CAR.gap;
  const bench = (from: number, to: number) => { const n = Math.max(2, Math.round((to - from - 0.2) / 0.52)), w = (to - from - 0.2) / n; for (let i = 0; i < n; i += 2) for (const e of [-SIT, SIT]) { const a = from + 0.1 + (i + 0.5) * w; out.push({ a, e, sits: true, door: CAR.doors.reduce<number>((b, d, k) => (Math.abs(d - a) < Math.abs(CAR.doors[b] - a) ? k : b), 0) }); } };
  if (car < CAR.cars - 1) bench(-7.98, D0 - G); bench(D0 + G, D1 - G); bench(D1 + G, D2 - G); if (car) bench(D2 + G, 7.98);
  CAR.doors.forEach((d, door) => { for (const s of [-0.4, 0.4]) out.push({ a: d + s, e: STAND, door, sits: false }); }); return out;
};
const SPOTS = Array.from({ length: CAR.cars }, (_, i) => PLACES(i));

/** Everybody who makes one journey, with all they do, in seconds after it has begun. The journeys of a day are numbered, and those of the next day are the same. */
export function journey(line: string, back: 0 | 1, n: number): Rides[] {
  const { stops, begin } = journeysOf(line, back), own = ((n % (DAY / HEADWAY)) + DAY / HEADWAY) % (DAY / HEADWAY), rng = new Rng(9173 + own * 7919 + back * 104729 + LINES.findIndex((l) => l.id === line) * 1299709), side = back ? -1 : 1, last = stops.length - 1, out: Rides[] = [];
  /** how many use a door at a stop, and which seats of a bench are taken */
  const gets = new Map<string, number>(), taken = new Set<string>(), count = (k: string) => gets.get(k) ?? 0, add = (k: string) => { const c = count(k); gets.set(k, c + 1); return c; };
  const plans: { car: number; spot: (typeof SPOTS)[number][number]; a: number; b: number; outs: number }[] = [];
  for (const [car, spots] of SPOTS.entries()) for (const spot of spots) {
    if (rng.next() > (spot.sits ? 0.5 : 0.42)) continue;
    for (let a = rng.int(3); a < last; ) {
      const b = Math.min(last, a + 1 + rng.int(4)), on = `in ${a} ${car} ${spot.door}`, off = `out ${b} ${car} ${spot.door}`;
      if (count(on) < DOOR && count(off) < DOOR) { add(on); plans.push({ car, spot, a, b, outs: add(off) }); }
      a = b + rng.int(2);
    }
  }
  const across = side > 0 ? -Math.PI / 2 : Math.PI / 2, queued = new Map<string, number>();
  for (const { car, spot, a, b, outs } of plans) {
    const pace = rng.range(1.12, 1.42), from = hallOf(line, stops[a].id), to = hallOf(line, stops[b].id), at = carAt(car), door = CAR.doors[spot.door], ta = stops[a].at, tb = stops[b].at, acts: Act[] = [], pick = (list: readonly Clip[]) => { const i = rng.int(list.length); return [...list.slice(i), ...list.slice(0, i)]; };
    /** the stairs somebody takes, on the right-hand side of them: from the top of them to the platform, or the other way round */
    const stairs = (hall: Room, up: boolean): Place[] => {
      const all = FLIGHTS.filter((f) => f.hall === hall), { s } = all.length > 1 && rng.next() < 0.3 ? all[1] : all[0], e = side * (up ? 0.85 : -0.85) * s, foot = STAIR.from, top = foot + RUN, list: Place[] = [[s * (top + 3.4), e, FALL], [s * top, e, FALL], [s * foot, e], [s * (foot - 1.2), e], [s * (foot - 4.6), up ? GOES : COMES]];
      return up ? list.reverse() : list;
    };
    const walk = (points: Place[], start: number, hall: Room | null): number => {
      const i = boards(points); if (i > 0) { const at = walk(points.slice(0, i), start, hall), [p, q] = [points[i - 1], points[i]], up = q[2] === FALL; acts.push({ from: at, to: at + RUN / RIDE, hall, way: { ...wayOf([p, q], RIDE), even: true }, at: q, face: 0, clips: pick(WAITS), step: { by: middle(begin + at, up), s: Math.sign(p[0]) } }); return walk(points.slice(i), at + RUN / RIDE, hall); }
      const way = wayOf(points, pace), end = start + lasts(way); acts.push({ from: start, to: end, hall, way, at: points[points.length - 1], face: 0, clips: ['walk'] }); return end; };
    const stay = (until: number, hall: Room | null, p: Place, face: number, clips: readonly Clip[]) => { const start = acts[acts.length - 1].to; if (until > start) acts.push({ from: start, to: until, hall, at: p, face, clips }); };
    /** gets up: only then do they go anywhere */
    const up = (hall: Room | null, p: Place, face: number) => stay(acts[acts.length - 1].to + DOWN, hall, p, face, ['idle']);
    // to the platform: some sit down until they hear the train
    const key = `${a} ${car} ${spot.door}`, order = queued.get(key) ?? 0; queued.set(key, order + 1); const [qa, qe] = QUEUE[order], wait: Place = [at + door + qa, qe + rng.range(-0.08, 0.08)], gap = between(wait[0]), ways = stairs(from, false), here = ta - rng.range(4, WAIT), seats = BENCH.at.flatMap((m) => [-0.55, 0.55].map((d) => m + d)).filter((m) => Math.abs(m - wait[0]) < 7 && !taken.has(`${a} ${m}`)), rest = rng.next() < 0.45 && here < ta - 12 && seats.length ? rng.pick(seats) : null, turn = ta + 2.3 + GAP * (count(`out ${a} ${car} ${spot.door}`) + order), look = across + rng.range(-0.5, 0.5);
    const enter = (points: Place[]) => { const l = takes(points, pace); walk(points, here - l, from); };
    if (rest !== null) {
      taken.add(`${a} ${rest}`); const seat: Place = [rest, 0.2], front: Place = [rest, BENCH.wide + 0.3], path: Place[] = [front, [gap, COMES], [gap, 2.9], wait];
      enter([...ways, [rest, COMES], front]); stay(Math.min(ta + 0.5, turn - lasts(wayOf(path, pace)) - 0.2 - DOWN), from, seat, across, pick(SITS)); up(from, front, across); walk(path, acts[acts.length - 1].to, from);
    } else enter([...ways, [gap, COMES], [gap, 2.9], wait]);
    stay(turn, from, wait, look, pick(WAITS));
    // through the door and to their place, along the middle of the car
    const { a: sa, e: se } = spot, inside: Place[] = [[wait[0] - at, wait[1] - RAILS], [door, 3.75 - RAILS], [door, -0.75], [door, 0]]; const stand: Place = [sa, spot.sits ? Math.sign(se) * 0.4 : se]; if (spot.sits) inside.push([sa, 0]); inside.push(stand);
    walk(inside, acts[acts.length - 1].to, null);
    // to the door before the train stops: the first one stands right behind it
    const ready = ([[door, -0.62], [door - 0.38, -0.05], [door + 0.38, -0.02], [door, 0.45]] as const)[outs], leave: Place[] = spot.sits ? [stand, [sa, 0], ...(ready[0] === door ? [[door, 0] as const] : []), ready] : [stand, ready], start = Math.max(acts[acts.length - 1].to, tb - rng.range(1, 4) - lasts(wayOf(leave, pace)) - DOWN), face = (se < 0 ? -1 : 1) * -across + (spot.sits ? 0 : rng.range(-0.4, 0.4));
    stay(start, null, [sa, se], face, pick(spot.sits ? SITS : RIDES)); if (spot.sits) up(null, stand, face); walk(leave, acts[acts.length - 1].to, null); const off = tb + OUT + GAP * outs; stay(off, null, ready, -across, ['idle']);
    // and up into the city
    const through = between(at + door); walk([[at + ready[0], RAILS + ready[1]], [at + door, 4.5], [at + door, 3.6], [through, 2.9], [through, GOES], ...stairs(to, true)], Math.max(off, acts[acts.length - 1].to), to);
    out.push({ car, luck: rng.next(), acts, a, b, side, sits: false, who: rng.int(1 << 16), avatar: 0, own: rng.next(), x: 0, y: 0, z: 0, heading: 0, clip: 'idle', at: 0, from: 'idle', fromAt: 0, mix: 0, umbrella: false, there: 0, tilt: 0, speed: 0, guest: -1, guise: -1 });
  }
  return out;
}

const EACH = 11;
/** What somebody does while they stay somewhere: the clip, and how long it has been going on. */
const doing = ({ clips, from }: Act, t: number): [Clip, number] => { const k = Math.floor((t - from) / EACH); return [clips[k % clips.length], t - from - k * EACH]; };

/** Puts somebody where they are `t` seconds after their journey has begun; false when they are not there at all. `kinds`: how many of CAST there are. */
export function pose(p: Rides, t: number, kinds: number, train: Train | null): boolean {
  const { acts } = p, end = acts[acts.length - 1]; if (t < acts[0].from || t >= end.to) return false;
  let i = 0; while (acts[i].to <= t) i++;
  const act = acts[i], old = acts[i - 1] as Act | undefined, sex = CAST[(p.avatar = p.who % kinds)].sex, clipOf = (a: Act, at: number): [Clip, number] => { if (!a.way || a.step) return doing(a, at); const m = MOVES[sex].walk; return ['walk', (gone(a.way, at - a.from) / m.metres) * m.seconds]; };
  if (!act.hall && !train) return false;
  // where, and which way they look: at the corners of their way they turn a little early. Whoever sits down does so from in front of their seat, and gets up to there
  let face: number; const facing = (a: Act, at: number): number => {
    if (!a.way) return a.face; const d = gone(a.way, at - a.from), all = a.way.far[a.way.far.length - 1]; along(a.way, Math.max(0, d - CUT), A); along(a.way, Math.min(all, d + CUT), B); return Math.atan2(-(B[1] - A[1]) * p.side, B[0] - A[0]);
  };
  const { way } = act, slow = !way && !!old && (act.clips[0].startsWith('sit') || old.clips[0].startsWith('sit')), turning = slow ? DOWN : TURN; let a = act.at[0], e = act.at[1], up = act.at[2] ?? 0;
  if (way) { const d = gone(way, t - act.from), r = Math.min(CUT, d, way.far[way.far.length - 1] - d); along(way, d - r, A); along(way, d + r, B); a = (A[0] + B[0]) / 2; e = (A[1] + B[1]) / 2; up = (A[2] + B[2]) / 2; }
  if (act.step) { const { by, s } = act.step, k = smooth(Math.min(t - act.from, act.to - t) / 0.5); a += s * by * k; up = heightOn(Math.abs(a) - STAIR.from, k); }
  face = facing(act, t); if (old && t - act.from < turning) { const k = smooth((t - act.from) / turning); face = turned(facing(old, old.to), face, k); if (slow) { a += (old.at[0] - a) * (1 - k); e += (old.at[1] - e) * (1 - k); } }
  if (act.hall) { const { hall } = act; [p.x, p.z] = inRoom(hall, a, e * p.side); p.y = hall.floor + PLATFORM.high + up; p.heading = Math.atan2(hall.dx, hall.dz) + face; }
  else { const c = train!.cars[p.car]; [p.x, p.z] = fromCar(c, -e * p.side, a); p.y = c.y + PLATFORM.high; p.heading = c.yaw + face; }
  const [clip, at] = clipOf(act, t), into = way ? t - act.from : at, k = way && !act.step ? 0 : Math.floor((t - act.from) / EACH), was: [Clip, number] | null = k ? [act.clips[(k - 1) % act.clips.length], EACH + into] : old ? clipOf(old, old.to) : null, long = (c: Clip) => MOVES[sex][c].seconds;
  // it takes longer to sit down than to look at something else
  const mix = was && (slow && !k ? DOWN : MIX); p.clip = clip; p.at = at % long(clip); p.from = was?.[0] ?? clip; p.fromAt = (was?.[1] ?? at) % long(p.from); p.mix = was ? 1 - smooth(into / mix!) : 0;
  p.sits = act.clips[0].startsWith('sit') || (slow && into < turning); p.speed = way && !act.step ? way.pace : 0; p.there = Math.min(1, (t - acts[0].from) / 0.9, (end.to - t) / 0.9); return true;
}

/** Those of a journey that somebody needs, kept for as long as it lasts. */
const KEEP = 48, /** guests of the club on a strong device */ ALL = 46, NOBODY: readonly RoofGuest[] = [];
/** The people below the city, as far as the player can see them. */
export class Folk {
  private readonly made = new Map<string, Rides[]>(); private readonly list: Rides[] = [];
  /** somebody says something now and then */
  says: { who: Person; text: string; left: number } | null = null; private word = -1;
  /** how many are around the player, from 0 to 1: that is how loud their voices are */
  busy = 0;
  /** `share`: how many of them are shown at all, from 0 to 1. */
  near(day: number, x: number, y: number, z: number, reach: number, kinds: number, share: number): readonly Rides[] {
    const { list } = this, trains = trainsNear(day, x, y, z, reach); let many = 0; list.length = 0;
    for (const { id: line } of LINES) if (Math.abs(levelOf(line) - y) < 8) for (const back of [0, 1] as const) {
      const { begin, stops } = journeysOf(line, back), end = stops[stops.length - 1].at + LATE, halls = stops.map(({ id }) => { const h = hallOf(line, id); return Math.hypot(h.x - x, h.z - z) < reach + h.long; });
      for (let n = Math.ceil((day - begin - end) / HEADWAY); n * HEADWAY < day - begin + EARLY; n++) {
        const t = day - begin - n * HEADWAY, k = trainOf(line, n), train = trains.find((e) => e.line === line && e.k === k && e.back === back) ?? null, stop = stops.map(({ at }, i) => halls[i] && t > at - EARLY && t < at + LATE);
        if (!train && !stop.includes(true)) continue;
        for (const p of this.of(line, back, n)) if (p.luck < share && (train || stop[p.a] || stop[p.b]) && pose(p, t, kinds, train) && Math.hypot(p.x - x, p.z - z) < reach) list.push(p);
      }
    }
    for (const p of list) {
      // whoever is beside the player makes room
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz); many += 1 / (1 + (d / 7) ** 2); if (!p.sits && Math.abs(p.y - y) < 1.2 && d < SPACE) { p.x += ((d > 0.01 ? dx / d : 1) * (SPACE - d)); p.z += ((d > 0.01 ? dz / d : 0) * (SPACE - d)); }
    }
    // and nobody sits down where the player sits: they stand in front of it instead
    for (const p of list) if (p.sits && Math.hypot(p.x - x, p.z - z) < 1.5) {
      const a = p.acts.find((e) => e.hall && e.clips[0].startsWith('sit')); if (!a?.hall || Math.abs(p.y - y) > 1.2) continue; const [sx, sz] = inRoom(a.hall, a.at[0], a.at[1] * p.side);
      if (Math.hypot(sx - x, sz - z) < SAME) { [p.x, p.z] = inRoom(a.hall, a.at[0], (BENCH.wide + 0.3) * p.side); p.at %= MOVES[CAST[p.avatar].sex].idle.seconds; p.clip = 'idle'; p.mix = 0; p.sits = false; }
    }
    this.busy = Math.min(1, many / 14 / share); this.talk(day, x, y, z); return list;
  }
  /** Those who are in the hidden club, and for which device they were chosen. */
  private guests: RoofGuest[] = []; private chosen = '';
  /** The same for the hidden club, for whoever is in there. */
  inside(day: number, x: number, y: number, z: number, kinds: number, share: number): readonly RoofGuest[] {
    if (!inClub(x, y, z)) return NOBODY; const key = `${kinds} ${share}`; if (key !== this.chosen) { this.chosen = key; this.guests = clubGuests(Math.round(ALL * share), kinds); } this.busy = 1; party(this.guests, day, x, y, z); return this.guests;
  }
  /** Whether somebody sits at this place of a bench. */
  sitting(x: number, z: number): boolean { return [...this.list.filter((p) => p.sits), ...this.guests.filter((p) => p.clips[0].startsWith('sit'))].some((p) => Math.hypot(p.x - x, p.z - z) < SAME); }
  private talk(day: number, x: number, y: number, z: number) {
    const EVERY = 14, SAYS = 4.2, k = Math.floor(day / EVERY), left = SAYS - (day - k * EVERY); if (left <= 0) { this.says = null; return; }
    if (k !== this.word) { this.word = k; let best: Rides | null = null, least = 9; for (const p of this.list) { const d = Math.hypot(p.x - x, p.z - z); if (d < least && d > 1.3 && Math.abs(p.y - y) < 1.5) { least = d; best = p; } } this.says = best && { who: best, text: tr(BELOW[(k * 7) % BELOW.length]), left }; }
    if (this.says) { this.says.left = left; if (!this.list.includes(this.says.who as Rides)) this.says = null; }
  }
  private of(line: string, back: 0 | 1, n: number): Rides[] {
    const { made } = this, days = DAY / HEADWAY, key = `${line} ${back} ${((n % days) + days) % days}`; let all = made.get(key);
    if (all) { made.delete(key); made.set(key, all); return all; }
    all = journey(line, back, n); made.set(key, all); if (made.size > KEEP) made.delete(made.keys().next().value!); return all;
  }
}
