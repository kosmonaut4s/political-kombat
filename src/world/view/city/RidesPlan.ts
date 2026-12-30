import { WAYS } from '../../city/ways';

/** Kinds as the shaders of the cars know them, which count on from those. A tram has two halves that meet in its joint. */
export const RIDE = { front: 10, rear: 11, taxi: 12, police: 13 } as const;
/** Metres. A tram stays below every car that floats over the same street, and a boat below every bridge: `draft` of it is under water. */
export const TRAM = { half: 10.5, wide: 2.6, high: 3.1 }, BOAT = { long: 6.8, wide: 2.8, high: 2.97, draft: 0.8 };
/** Seconds after which all of them are where they were: that of the time of the city in WorldSession. */
export const ROUND = 3584;

/** A closed way with a timetable: slower in bends, and with a rest at every stop. Where something is follows from the time alone, so everybody sees it at the same place. */
export class Line {
  readonly length: number; /** seconds for one round, a whole part of ROUND */ readonly period: number;
  private readonly p: Float64Array; private readonly v: Float64Array; private readonly t: Float64Array; private readonly n: number; private readonly h: number; private readonly rate: number;
  /** `fast` in metres a second, `pull` along the way and `lean` across it in metres a second squared; stops as places in the world, `rest` in seconds. */
  constructor(points: readonly (readonly [number, number])[], { fast, pull, lean, stops = [], rest = 0 }: { fast: number; pull: number; lean: number; stops?: readonly (readonly [number, number])[]; rest?: number }) {
    const m = points.length, far = [0]; for (let i = 0; i < m; i++) far.push(far[i] + Math.hypot(points[(i + 1) % m][0] - points[i][0], points[(i + 1) % m][1] - points[i][1]));
    const n = this.n = Math.round(far[m]), h = this.h = far[m] / n; this.length = far[m]; let q = new Float64Array(n * 2);
    for (let i = 0, k = 0; i < n; i++) { while (far[k + 1] <= i * h) k++; const u = (i * h - far[k]) / (far[k + 1] - far[k]), a = points[k], b = points[(k + 1) % m]; q[i * 2] = a[0] + (b[0] - a[0]) * u; q[i * 2 + 1] = a[1] + (b[1] - a[1]) * u; }
    // the corners between the points are taken off
    for (let r = 0; r < 6; r++) { const s = new Float64Array(n * 2); for (let i = 0; i < n * 2; i++) s[i] = (q[(i + n * 2 - 2) % (n * 2)] + 2 * q[i] + q[(i + 2) % (n * 2)]) / 4; q = s; }
    this.p = q; const v = this.v = new Float64Array(n + 1), t = this.t = new Float64Array(n + 1), at = (i: number) => (((i % n) + n) % n) * 2;
    for (let i = 0; i < n; i++) {
      const a = at(i - 4), b = at(i), c = at(i + 4), x0 = q[b] - q[a], z0 = q[b + 1] - q[a + 1], x1 = q[c] - q[b], z1 = q[c + 1] - q[b + 1], bend = Math.abs(Math.atan2(x0 * z1 - z0 * x1, x0 * x1 + z0 * z1)) / (4 * h);
      v[i] = Math.min(fast, Math.sqrt(lean / Math.max(bend, 1e-4)));
    }
    const halts = stops.map(([x, z]) => { let best = 0, least = Infinity; for (let i = 0; i < n; i++) { const d = Math.hypot(q[i * 2] - x, q[i * 2 + 1] - z); if (d < least) { least = d; best = i; } } v[best] = 0; return best; });
    // twice round, so that it also fits where the end meets the beginning
    for (let i = 1; i < 2 * n; i++) v[i % n] = Math.min(v[i % n], Math.sqrt(v[(i - 1) % n] ** 2 + 2 * pull * h));
    for (let i = 2 * n - 1; i >= 0; i--) v[i % n] = Math.min(v[i % n], Math.sqrt(v[(i + 1) % n] ** 2 + 2 * pull * h));
    v[n] = v[0]; for (let i = 0; i < n; i++) t[i + 1] = t[i] + (halts.includes(i) ? rest : 0) + (2 * h) / (v[i] + v[i + 1]);
    this.halts = halts.map((i) => i * h); this.period = ROUND / Math.round(ROUND / t[n]); this.rate = t[n] / this.period;
  }
  /** metres along the way at which it rests */
  readonly halts: readonly number[];
  /** Metres along the way at a time, and how fast it is there. */
  at(time: number): { s: number; speed: number } {
    const { t, v, n, h, rate } = this, u = (((time % this.period) + this.period) % this.period) * rate; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (t[m] <= u) a = m; else b = m; }
    const pull = (v[a + 1] ** 2 - v[a] ** 2) / (2 * h), on = u - t[a + 1] + (2 * h) / (v[a] + v[a + 1]); if (on < -1e-6) return { s: a * h, speed: 0 };
    return { s: Math.max(0, Math.min(h, v[a] * on + (pull * on * on) / 2)) + a * h, speed: Math.max(0, v[a] + pull * on) * rate };
  }
  /** The time in a round at which it is there, by the timetable: `at` the other way round. */
  when(s: number): number {
    const { t, v, n, h, rate } = this, u = (((s / h) % n) + n) % n, a = Math.floor(u) % n, d = (u - Math.floor(u)) * h, pull = (v[a + 1] ** 2 - v[a] ** 2) / (2 * h);
    return (t[a + 1] - (2 * h) / (v[a] + v[a + 1]) + (Math.abs(pull) < 1e-6 ? d / v[a] : (Math.sqrt(Math.max(0, v[a] ** 2 + 2 * pull * d)) - v[a]) / pull)) / rate;
  }
  /** Metres along the way of the place on it that is nearest. */
  near(x: number, z: number): number {
    const { p, n, h } = this; let best = 0, least = Infinity;
    for (let i = 0; i < n; i++) { const d = (p[i * 2] - x) ** 2 + (p[i * 2 + 1] - z) ** 2; if (d < least) { least = d; best = i; } }
    let s = 0; least = Infinity;
    for (const i of [(best + n - 1) % n, best]) {
      const j = (i + 1) % n, dx = p[j * 2] - p[i * 2], dz = p[j * 2 + 1] - p[i * 2 + 1], u = Math.max(0, Math.min(1, ((x - p[i * 2]) * dx + (z - p[i * 2 + 1]) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(p[i * 2] + dx * u - x, p[i * 2 + 1] + dz * u - z);
      if (d < least) { least = d; s = (i + u) * h; }
    }
    return s;
  }
  x(s: number): number { return this.of(s, 0); }
  z(s: number): number { return this.of(s, 1); }
  private of(s: number, k: 0 | 1): number { const { p, n, h } = this, u = (((s / h) % n) + n) % n, i = Math.floor(u) % n, j = (i + 1) % n; return p[i * 2 + k] + (p[j * 2 + k] - p[i * 2 + k]) * (u - Math.floor(u)); }
}

const pairs = (l: readonly number[]) => Array.from({ length: l.length / 2 }, (_, i) => [l[i * 2], l[i * 2 + 1]] as const);
/** Metres that a boat keeps to the right of the middle. */
export const LANE = 3.6;
/** There on the right side and back on the other one, with a turn at both ends. */
function there(way: readonly number[]): [number, number][] {
  const l = pairs(way), n = l.length, out: [number, number][] = [], ahead = (i: number, d: 1 | -1) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(n - 1, i + 1)], w = Math.hypot(b[0] - a[0], b[1] - a[1]); return [((b[0] - a[0]) / w) * d, ((b[1] - a[1]) / w) * d]; };
  for (const d of [1, -1] as const) {
    for (let k = 0; k < n; k++) { const i = d > 0 ? k : n - 1 - k, [dx, dz] = ahead(i, d); out.push([l[i][0] - dz * LANE, l[i][1] + dx * LANE]); }
    const i = d > 0 ? n - 1 : 0, [dx, dz] = ahead(i, d); for (let a = 1; a < 8; a++) { const c = Math.cos((a / 8) * Math.PI) * LANE, s = Math.sin((a / 8) * Math.PI) * LANE * 1.6; out.push([l[i][0] - dz * c + dx * s, l[i][1] + dx * c + dz * s]); }
  }
  return out;
}

/** Where the tram stops: near the Alexanderplatz, and at the bend towards the Hackescher Markt. */
export const STOPS: readonly (readonly [number, number])[] = [[1905, -186], [1718, -372]];
const BOATS = { fast: 4.8, pull: 0.3, lean: 0.5 };
export interface Service { line: Line; /** one for each that runs on it, evenly spread over a round */ kinds: readonly ('tram' | 'taxi' | 'police')[] }
let known: Service[] | null = null;
/** All lines; worked out once. Two on the same line never meet: they do the same at different times. */
export const services = (): readonly Service[] => (known ??= [
  { line: new Line(pairs(WAYS.tram), { fast: 8.5, pull: 0.9, lean: 1.1, stops: STOPS, rest: 16 }), kinds: ['tram', 'tram', 'tram'] },
  { line: new Line(there(WAYS.spree), BOATS), kinds: ['taxi', 'taxi', 'police', 'taxi', 'taxi', 'taxi', 'taxi', 'taxi', 'police', 'taxi', 'taxi', 'taxi', 'taxi'] },
  { line: new Line(there(WAYS.insel), BOATS), kinds: ['taxi', 'taxi'] },
  { line: new Line(there(WAYS.fischer), BOATS), kinds: ['taxi', 'police'] },
  { line: new Line(there(WAYS.landwehr), BOATS), kinds: ['taxi', 'police', 'taxi', 'taxi'] },
]);

/** Something on its way: the middle of a boat or the joint of a tram, whose rear half looks to `back`. `bend` is that of the way, as a turn for each metre. */
export interface Spot { kind: 'tram' | 'taxi' | 'police'; x: number; z: number; yaw: number; back: number; bend: number; speed: number }
export const SPOTS = 24;
/** Puts one of them on its way, so many metres along it. */
export function put(o: Spot, line: Line, s: number, kind: Spot['kind'], speed: number): Spot {
  const reach = kind === 'tram' ? 7.5 : 2.5, x = line.x(s), z = line.z(s), fx = line.x(s + reach), fz = line.z(s + reach), bx = line.x(s - reach), bz = line.z(s - reach);
  o.kind = kind; o.speed = speed;
  if (kind === 'tram') { o.x = x; o.z = z; o.yaw = Math.atan2(fx - x, fz - z); o.back = Math.atan2(x - bx, z - bz); } else { o.x = (fx + bx) / 2; o.z = (fz + bz) / 2; o.yaw = o.back = Math.atan2(fx - bx, fz - bz); }
  const far = Math.atan2(x - line.x(s - 14), z - line.z(s - 14)) - Math.atan2(line.x(s + 1) - line.x(s - 1), line.z(s + 1) - line.z(s - 1)); o.bend = Math.atan2(Math.sin(far), Math.cos(far)) / 7;
  return o;
}
const blank = (): Spot => ({ kind: 'tram', x: 0, z: 0, yaw: 0, back: 0, bend: 0, speed: 0 });
/** Where all of them are, in a fixed order; writes into `out`. `shift`: seconds by which one of the trams, which come first, is ahead of its timetable, or metres along the way where somebody has it. */
export function spots(time: number, out: Spot[], shift?: (tram: number) => { ahead: number } | { s: number }): Spot[] {
  let n = 0;
  for (const { line, kinds } of services()) {
    const trams = shift && kinds[0] === 'tram' ? kinds.map((_, i) => { const by = shift(i); return 's' in by ? { s: by.s, speed: 0, held: true } : { ...line.at(time + by.ahead + phase(i)), held: false }; }) : null;
    if (trams) queue(trams, line.length);
    for (let i = 0; i < kinds.length; i++) { const { s, speed } = trams?.[i] ?? line.at(time + (i * line.period) / kinds.length); put((out[n++] ??= blank()), line, s, kinds[i], speed); }
  }
  return out;
}

/** Seconds that a tram is ahead of the first one. */
export const TRAMS = 3, phase = (i: number): number => (i * services()[0].line.period) / TRAMS;
/** Metres from joint to joint that one tram keeps to the next; seconds after which one that somebody has driven is back in its timetable. */
const APART = 27, PASSED = 150;
export const RETURNS = 300;
/** Seconds that a driver may be ahead of the timetable or behind it: so little that the order of the trams never changes. */
export const SLACK = (): number => (services()[0].line.period / TRAMS) * 0.42;
const wrap = (v: number, round: number) => { const r = ((v % round) + round) % round; return r > round / 2 ? r - round : r; };
/** Seconds by which a tram that is there at that time is ahead of its timetable. */
export const early = (i: number, s: number, time: number): number => { const { line } = services()[0]; return wrap(line.when(s) - time - phase(i), line.period); };
/** Whoever comes too close to the one in front waits behind it. The next number is always the one in front. */
function queue(t: { s: number; speed: number; held: boolean }[], length: number) {
  for (let r = 0; r < 2; r++) for (let i = t.length - 1; i >= 0; i--) {
    const a = t[i], b = t[(i + 1) % t.length], gap = (((b.s - a.s) % length) + length) % length;
    if (!a.held && (gap < APART || gap > length - PASSED)) { a.s = b.s - APART; a.speed = b.speed; }
  }
}

/** Corners of what somebody runs into, x and z in turn. A tram is pointed in front, so that it pushes people aside and not along. */
export function outline({ kind, x, z, yaw, back }: Spot): number[][] {
  const ring = (turn: number, l: readonly (readonly [number, number])[]) => { const s = Math.sin(turn), c = Math.cos(turn); return l.flatMap(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); }, w = TRAM.wide / 2, l = TRAM.half;
  if (kind !== 'tram') { const u = BOAT.wide / 2, v = BOAT.long / 2; return [ring(yaw, [[-u, -v], [u, -v], [u, v * 0.4], [0, v], [-u, v * 0.4]])]; }
  return [ring(yaw, [[-w, 0], [w, 0], [w, l - 1.4], [0, l + 0.4], [-w, l - 1.4]]), ring(back, [[-w, 0], [-w, 1 - l], [0, -l - 0.2], [w, 1 - l], [w, 0]])];
}
