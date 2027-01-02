import { Rng } from '@/utils/random';
import type { Roads, Track } from './CarsRoads';

/**
 * Lets the cars move: everybody keeps a distance, brakes for bends, waits at red lights and lets others cross first. No pictures here, so that hours of
 * traffic can be tested in seconds. All cars of the city are there all the time, whether anybody sees them or not.
 */
export const KIND = { taxi: 0, sedan: 1, racer: 2, van: 3, limo: 4, patrol: 5, bus: 6, retro: 7, sweeper: 8, stage: 9 } as const;
/** Length and height of a body, and metres between the road and its floor: at least, and how much more it can be. `part` is its share of the traffic. */
export const MODELS: readonly { long: number; high: number; low: number; more: number; part: number }[] = [
  { long: 3.8, high: 2.75, low: 3.66, more: 0.1, part: 0.17 },
  { long: 4.8, high: 1.4, low: 3.7, more: 0.4, part: 0.2 },
  { long: 4.5, high: 1.42, low: 3.75, more: 0.65, part: 0.15 },
  { long: 5.4, high: 2.75, low: 3.64, more: 0, part: 0.11 },
  { long: 6.6, high: 1.42, low: 3.7, more: 0.35, part: 0.07 },
  { long: 4.8, high: 1.65, low: 3.66, more: 0.08, part: 0.05 },
  { long: 10.6, high: 4.3, low: 3.64, more: 0, part: 0.08 },
  { long: 3.8, high: 1.75, low: 3.7, more: 0.25, part: 0.08 },
  { long: 5, high: 2.75, low: 3.72, more: 0, part: 0.05 },
  { long: 5.6, high: 2.8, low: 3.68, more: 0, part: 0.04 },
];
/** What `pose` tells about a car. */
export interface Pose { x: number; y: number; z: number; yaw: number; pitch: number; bank: number; /** 0 where the city ends */ there: number; brake: number; /** which way it is going to turn: 1 right, -1 left */ turn: number; /** where its front wheels point, radians to the right, and how far it has rolled */ steer: number; spin: number }

/** Metres per second squared: away from a standstill, and braking when nothing is wrong. Metres between two cars that stand. */
const GO = 2.4, STOP = 3, SPACE = 2.4;
/** Seconds of a round of the traffic lights and the part of it in which one drives: from just before the green light to the amber one. Whoever drives along z is half of it behind. The same as in PropsNear. */
/** Seconds in front of a crossing after which one thinks again about where to go. */
const PATIENCE = 20;
const ROUND = 28, GREEN = [12.4, 25.4];
const green = (axis: number, time: number) => { const t = (time + axis * ROUND / 2) % ROUND; return t > GREEN[0] && t < GREEN[1]; };
const ease = (v: number) => { const u = Math.max(0, Math.min(1, v)); return u * u * (3 - 2 * u); };

export class Traffic {
  readonly kind: Uint8Array; readonly seed: Float32Array; readonly speed: Float32Array;
  /** where each car is: track, metres along it (its middle), and the tracks before and behind it; track -1 is somebody who waits to come back into the city */
  readonly track: Int32Array; readonly at: Float32Array; private readonly go: Int32Array; private readonly from: Int32Array;
  /** the curve that a car has got for itself, and for how long it has waited for one */
  private readonly claim: Int32Array; readonly wait: Float32Array;
  private readonly long: Float32Array; private readonly brake: Float32Array; private readonly seen: Uint32Array;
  private readonly yaw: Float32Array; private readonly bank: Float32Array; private readonly pitch: Float32Array; private readonly nods: Float32Array; private readonly steer: Float32Array; private readonly spin: Float32Array; private readonly high: Float32Array; private readonly push: Float32Array; private readonly shown: Float64Array;
  /** cars on every track, the first one in front */
  readonly on: number[][];
  /** who left a lane last, how many cars have got a curve, metres of a lane that are promised to somebody, and who comes first at a crossing */
  private readonly left: Int32Array; private readonly busy: Uint8Array; private readonly due: Float32Array; private readonly first: Int32Array; private readonly lit: Uint8Array;
  private readonly away: number[] = [];
  private readonly rng: Rng;
  /** all lanes, and the sum of their lengths up to each of them */
  private readonly lanes: number[]; private readonly ends: number[] = [];
  private tick = 0;
  /** seconds since the last step, for a picture between two of them */
  rest = 0;
  /** 1 for those that somebody has taken: they go on in the plan of the traffic, which is the same for everybody, but nobody sees them */
  readonly gone: Uint8Array;
  private now = 0;

  /** Without `full` the cars come one by one with `enter`: all of them at once take longer than a picture may. */
  constructor(readonly roads: Roads, readonly count: number, seed = 7, full = true) {
    const { tracks, nodes } = roads, f = () => new Float32Array(count), i = () => new Int32Array(count).fill(-1);
    this.rng = new Rng(seed); this.gone = new Uint8Array(count); this.kind = new Uint8Array(count); this.seed = f(); this.speed = f(); this.track = i(); this.at = f(); this.go = i(); this.from = i(); this.claim = i(); this.wait = f();
    this.long = f(); this.brake = f(); this.seen = new Uint32Array(count); this.yaw = f(); this.bank = f(); this.pitch = f(); this.nods = f(); this.steer = f(); this.spin = f(); this.high = f(); this.push = f(); this.shown = new Float64Array(count).fill(-9);
    this.on = tracks.map(() => []); this.left = new Int32Array(tracks.length).fill(-1); this.busy = new Uint8Array(tracks.length); this.due = new Float32Array(tracks.length); this.first = new Int32Array(nodes.length).fill(-1); this.lit = new Uint8Array(nodes.length);
    this.lanes = tracks.flatMap((t, k) => (t.node < 0 ? [k] : [])); let sum = 0;
    for (const k of this.lanes) this.ends.push(sum += tracks[k].length * (tracks[k].v[tracks[k].v.length >> 1] > 13 ? 1.5 : 1));
    if (full) for (let c = 0; c < count; c++) this.enter(c);
  }
  /** Gives a car its kind and a place in the city. */
  enter(c: number) {
    const { lanes, ends, roads: { tracks } } = this, sum = ends[ends.length - 1];
    let u = this.rng.next(), k = 0; while (k < MODELS.length - 1 && (u -= MODELS[k].part) > 0) k++;
    this.kind[c] = k; this.seed[c] = this.rng.next(); this.long[c] = MODELS[k].long;
    let placed = false;
    for (let n = 0; n < 12 && !placed; n++) { const want = this.rng.next() * sum, t = lanes[ends.findIndex((e) => e >= want)]; placed = this.fits(c, t) && this.crowd(t) < 1 && this.put(c, t, this.rng.next() * tracks[t].length); }
    if (!placed) this.away.push(c);
  }

  /** There are traffic lights at this place: the crossing next to it obeys them. */
  light(x: number, z: number) {
    let best = 40, k = -1; this.roads.nodes.forEach((n, i) => { const d = Math.hypot(n.x - x, n.z - z); if (d < best) { best = d; k = i; } });
    if (k >= 0) this.lit[k] = 1;
  }

  private fits(c: number, t: number): boolean { const { big, shut } = this.roads.tracks[t]; return !shut && (big || this.kind[c] !== KIND.bus); }
  /** Whether one gets on from here without anything in the way. */
  private free(k: number): boolean { const { shut, next } = this.roads.tracks[k]; return !shut && (!next.length || next.some((n) => !this.roads.tracks[n].shut)); }
  /** Puts a car into a lane if there is room. */
  private put(c: number, t: number, at: number): boolean {
    const l = this.on[t], { v, step } = this.roads.tracks[t]; let i = 0;
    while (i < l.length && this.at[l[i]] > at) i++;
    for (const d of [l[i - 1], l[i]]) if (d !== undefined && Math.abs(this.at[d] - at) < (this.long[d] + this.long[c]) / 2 + 6) return false;
    l.splice(i, 0, c); this.at[c] = at; this.track[c] = t; this.speed[c] = v[Math.floor(at / step)] * 0.7; this.from[c] = -1; this.pick(c);
    return true;
  }
  /** How full a lane is, 1 where nobody else should come in. */
  private crowd(t: number): number { return (this.on[t].length * 42) / this.roads.tracks[t].length; }
  /** Where a car goes at the end of its track: mostly straight on, and rather not into a jam. */
  private pick(c: number) {
    const { tracks } = this.roads, { next } = tracks[this.track[c]], bus = this.kind[c] === KIND.bus;
    let sum = 0, best = next.length ? next[0] : -1;
    for (const free of [true, false]) { if (sum) break; for (const n of next) if ((!bus || tracks[n].big) && (!free || this.free(n))) { const full = this.crowd(tracks[n].next[0] ?? n) * 2, w = (Math.abs(tracks[n].turn) < 0.6 ? 3.5 : 1) / (1 + full * full * full); sum += w; if (this.rng.next() * sum < w) best = n; } }
    this.go[c] = best;
  }

  private last(t: number): number { const l = this.on[t]; return l.length ? l[l.length - 1] : -1; }
  private room(c: number, curve: number): boolean {
    const { tracks } = this.roads, out = tracks[curve].next[0], tail = this.last(out), free = tail < 0 ? tracks[out].length : this.at[tail] - this.long[tail] / 2;
    return free - this.due[out] >= Math.min(this.long[c] + SPACE, tracks[out].length * 0.9);
  }
  /** Asks for a curve. It is given when nobody crosses it, the light is green and there is room behind it. */
  private ask(c: number, curve: number, rest: number, time: number): boolean {
    const { tracks } = this.roads, { node, foes, past, axis, next, length } = tracks[curve], out = next[0], who = this.first[node];
    // where nobody crosses, the light is only there for those who walk
    if (foes.length && this.lit[node] && !green(axis, time)) { if (who === c && this.wait[c] < PATIENCE) this.first[node] = -1; return false; }
    // a bus needs a short lane for itself: after a while nobody else is let into it any more
    if (!this.room(c, curve)) { if (this.wait[c] > PATIENCE && (who < 0 || this.wait[c] > this.wait[who])) this.first[node] = c; return false; }
    // whoever has waited for long comes first, unless there is no room for it
    if (who >= 0 && who !== c && foes.includes(this.go[who]) && (tracks[this.go[who]].next[0] === out || (this.room(who, this.go[who]) && (!this.lit[node] || green(tracks[this.go[who]].axis, time))))) return false;
    for (let i = 0; i < foes.length; i++) {
      const f = foes[i]; let n = this.busy[f]; if (!n) continue;
      // it has already crossed, or it goes into the same lane far enough in front
      for (const d of this.on[f]) { const g = this.at[d] - this.long[d] / 2; if (g > past[i] || (tracks[f].next[0] === out && rest + length - (tracks[f].length - this.at[d]) > (this.long[c] + this.long[d]) / 2 + 5)) n--; }
      if (n > 0) { if (who < 0 && this.wait[c] > 4) this.first[node] = c; return false; }
    }
    if (who === c) this.first[node] = -1;
    this.release(c);
    this.claim[c] = curve; this.busy[curve]++; this.due[out] += this.long[c] + SPACE;
    return true;
  }
  private release(c: number) {
    const k = this.claim[c]; if (k < 0) return;
    this.claim[c] = -1; this.busy[k]--; this.due[this.roads.tracks[k].next[0]] -= this.long[c] + SPACE;
  }

  /** The next car on another lane that is farther along the street than this one; `k` turns metres of that lane into those of this one. */
  private before(c: number, lane: number, k: number): number {
    const l = this.on[lane], s = this.at[c]; for (let i = l.length - 1; i >= 0; i--) { const a = this.at[l[i]] * k; if (a > s || (a === s && l[i] > c)) return l[i]; }
    return -1;
  }

  /** Moves everybody. `time` is that of the traffic lights. */
  step(dt: number, time: number) {
    const { tracks } = this.roads, { on, at, speed, long, seen } = this, tick = ++this.tick;
    this.now = time;
    for (let id = 0; id < tracks.length; id++) {
      const l = on[id]; if (!l.length) continue;
      const t = tracks[id];
      for (let i = 0; i < l.length; i++) {
        const c = l[i];
        if (seen[c] === tick) continue; // it came from a track that has had its turn
        seen[c] = tick;
        const v = speed[c], rest = t.length - at[c], n = this.go[c];
        let top = t.v[Math.min(t.v.length - 1, Math.floor(at[c] / t.step))], gap = 90, lead = 0, second = false;
        if (i) { const d = l[i - 1]; gap = at[d] - at[c] - (long[d] + long[c]) / 2; lead = speed[d]; }
        if (t.beside >= 0 && t.tight[Math.floor(at[c] / t.step)]) {
          // two lanes with room for one: whoever is behind lets the other one go first, and brakes softly for it
          const k = t.length / tracks[t.beside].length, d = this.before(c, t.beside, k); if (d >= 0) { const g = Math.max(at[d] * k - at[c] - (long[d] + long[c]) / 2, 0.6 * (SPACE + v)); second = g < rest; if (g < gap) { gap = g; lead = speed[d]; } }
        }
        if (!i && n >= 0 && rest < 60) {
          const m = tracks[n], beyond = t.node < 0 ? m.next[0] : -1, k = this.last(n);
          top = Math.min(top, Math.sqrt(m.v[0] * m.v[0] + 2 * STOP * Math.max(0, rest - 1)));
          let d = k, more = rest; if (d < 0 && beyond >= 0) { d = this.last(beyond); more += m.length; }
          if (d >= 0) { const g = more + at[d] - (long[d] + long[c]) / 2; if (g < gap) { gap = g; lead = speed[d]; } }
          // somebody who has just turned off out of the same lane is still in the way with the tail
          const o = this.left[id]; if (o >= 0 && this.from[o] === id && this.track[o] !== n) { const g = rest + at[o] - (long[o] + long[c]) / 2; if (g < gap) { gap = g; lead = speed[o]; } }
          if (t.node < 0 && this.claim[c] !== n && rest < (v * v) / (2 * STOP) + long[c] / 2 + 7 && (second || !this.ask(c, n, rest, time))) { const g = rest - long[c] / 2 + SPACE - 0.5; if (g < gap) { gap = g; lead = 0; } }
        }
        const want = SPACE + Math.max(0, v * 1.05 + (v * (v - lead)) / (2 * Math.sqrt(GO * STOP))), fast = (v / top) * (v / top), close = want / Math.max(0.1, gap), a = Math.max(-8, GO * (1 - fast * fast - close * close)), w = Math.max(0, v + a * dt);
        speed[c] = w; at[c] += w * dt; this.push[c] += (a - this.push[c]) * Math.min(1, dt * 3);
        this.brake[c] += ((a < -0.7 || w < 0.4 ? 1 : 0) - this.brake[c]) * Math.min(1, dt * 7);
        // who lets the car beside it go first must not keep the crossing closed for it
        if (second && w < 0.3 && t.node < 0) this.release(c);
        const was = this.wait[c]; this.wait[c] = w < 0.3 ? was + dt : 0;
        // four that wait for each other in a ring would wait for ever: whoever is in front and gets nowhere looks for another way now and then
        if (!i && t.node < 0 && n >= 0 && this.claim[c] < 0 && Math.floor(this.wait[c] / PATIENCE) > Math.floor(was / PATIENCE)) this.pick(c);
        if (t.node < 0 && this.claim[c] !== n && at[c] > long[c] / 2 + 0.5) this.release(c);
        if (at[c] < t.length) continue;
        l.splice(i--, 1);
        if (n < 0) { this.release(c); this.track[c] = -1; this.away.push(c); continue; }
        if (t.node < 0) { this.left[id] = c; if (this.claim[c] !== n) { this.release(c); this.claim[c] = n; this.busy[n]++; this.due[tracks[n].next[0]] += long[c] + SPACE; } }
        at[c] -= t.length; this.from[c] = id; this.track[c] = n; on[n].push(c); this.pick(c);
      }
    }
    // whoever has left the city comes back somewhere else
    const { away, roads: { entries } } = this;
    if (away.length && entries.length) { const c = away[away.length - 1], e = entries[this.rng.int(entries.length)], k = this.last(e); if (this.fits(c, e) && this.crowd(e) < 0.8 && (k < 0 || at[k] > 16) && this.put(c, e, 0)) away.pop(); }
  }

  /** A place on the way of a car, `d` metres before its middle. */
  private place(c: number, d: number, out: [number, number]) {
    const { tracks } = this.roads; let t: Track = tracks[this.track[c]], s = this.at[c] + this.speed[c] * this.rest + d;
    if (s < 0 && this.from[c] >= 0) { t = tracks[this.from[c]]; s += t.length; } else if (s > t.length && this.go[c] >= 0) { s -= t.length; t = tracks[this.go[c]]; }
    const n = t.p.length / 2 - 1, u = s / t.step, i = Math.max(0, Math.min(n - 1, Math.floor(u))), a = u - i, o = i * 2;
    out[0] = t.p[o] + (t.p[o + 2] - t.p[o]) * a; out[1] = t.p[o + 1] + (t.p[o + 3] - t.p[o + 1]) * a;
  }
  /** About where a car is, for a first look. */
  spot(c: number, out: [number, number]): boolean { if (this.track[c] < 0 || this.gone[c]) return false; this.place(c, 0, out); return true; }

  private readonly a: [number, number] = [0, 0]; private readonly b: [number, number] = [0, 0];
  /** Whether one of them could be at a place within so many seconds: whoever stands may start, and nobody brakes for people. */
  comes(x: number, z: number, seconds: number): boolean {
    const { a, b } = this;
    for (let c = 0; c < this.count; c++) {
      if (!this.spot(c, a)) continue; const dx = x - a[0], dz = z - a[1], far = Math.hypot(dx, dz), run = this.long[c] / 2 + Math.max(8, this.speed[c] * 1.3) * seconds; if (far > run + 6) continue;
      if (far < 9) return true; this.place(c, 3, b); const ux = b[0] - a[0], uz = b[1] - a[1], l = Math.hypot(ux, uz) || 1, ahead = (dx * ux + dz * uz) / l; if (ahead > 0 && Math.abs(dx * uz - dz * ux) / l < 9 + ahead * 0.5) return true;
    }
    return false;
  }
  /** How a car lies in the air. `ground` is the height of the road; `dt` the time since the last picture. */
  pose(c: number, ground: (x: number, z: number) => number, dt: number, o: Pose) {
    const { a, b } = this, l = this.long[c] * 0.33, s = this.seed[c], m = MODELS[this.kind[c]], fresh = this.now - this.shown[c] > 0.5 || this.now < this.shown[c], k = fresh ? 1 : 1 - Math.exp(-dt * 4);
    this.place(c, l, a); this.place(c, -l, b); this.shown[c] = this.now;
    const yaw = Math.atan2(a[0] - b[0], a[1] - b[1]), ha = ground(a[0], a[1]), hb = ground(b[0], b[1]), by = fresh || !dt ? 0 : Math.atan2(Math.sin(yaw - this.yaw[c]), Math.cos(yaw - this.yaw[c])) / dt, t = this.now * (0.8 + s * 0.5) + s * 40, heavy = this.kind[c] === KIND.bus ? 0.35 : 1;
    this.yaw[c] = yaw;
    // into the bend, like somebody on a bicycle
    this.bank[c] += (Math.max(-0.3, Math.min(0.3, by * this.speed[c] * 0.075)) * heavy - this.bank[c]) * (fresh ? 1 : 1 - Math.exp(-dt * 2.5));
    // it hangs in springs: after the brakes it nods once more
    const nose = Math.atan2(ha - hb, 2 * l) + Math.max(-0.07, Math.min(0.05, this.push[c] * 0.017)) * heavy; if (fresh) { this.pitch[c] = nose; this.nods[c] = 0; } else for (let i = 0, n = Math.max(1, Math.ceil(dt / 0.02)), h = dt / n; i < n; i++) { this.nods[c] += (30 * (nose - this.pitch[c]) - 4.2 * this.nods[c]) * h; this.pitch[c] += this.nods[c] * h; }
    this.steer[c] += (Math.max(-0.5, Math.min(0.5, Math.atan2(-by * l * 3, Math.max(1.5, this.speed[c])))) - this.steer[c]) * k; this.spin[c] = (this.spin[c] + (this.speed[c] * dt) / 0.34) % 628.3185; o.steer = this.steer[c]; o.spin = this.spin[c];
    this.high[c] += (Math.max((ha + hb) / 2, ground(o.x = (a[0] + b[0]) / 2, o.z = (a[1] + b[1]) / 2)) - this.high[c]) * k;
    o.yaw = yaw; o.bank = this.bank[c] + Math.sin(t * 0.9) * 0.012 * heavy; o.pitch = this.pitch[c] + Math.sin(t * 1.3 + 2) * 0.007 * heavy;
    o.y = this.high[c] + m.low + ((s * 7.31) % 1) * m.more + (Math.sin(t * 1.7) + 1) * 0.035;
    const id = this.track[c], r = this.roads.tracks[id], n = r.node >= 0 ? id : this.go[c], turn = n >= 0 && (r.node >= 0 || r.length - this.at[c] < 32) ? this.roads.tracks[n].turn : 0;
    o.there = Math.min(r.entry ? ease(this.at[c] / 26) : 1, r.next.length ? 1 : ease((r.length - this.at[c] - 2) / 26)); o.brake = this.brake[c]; o.turn = Math.abs(turn) > 0.6 ? Math.sign(turn) : 0;
  }
}
